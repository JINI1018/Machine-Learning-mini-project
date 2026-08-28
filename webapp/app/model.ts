import rawModel from './xgb-model.json';

export type Conditions = {
  speed: number;
  payload: number;
  ambient: number;
  hvac: number;
  grade: number;
  battery: number;
  style: number;
  tire: number;
  distance: number;
};

export type Goal = 'eco' | 'balanced' | 'fast';

export type RouteLegInput = {
  distance: number;
  ambient: number;
  grade: number;
  payload: number;
};

type Tree = {
  default_left: number[];
  left_children: number[];
  right_children: number[];
  split_conditions: number[];
  split_indices: number[];
};

type XGBoostModel = {
  learner: {
    learner_model_param: { base_score: string };
    gradient_booster: { model: { trees: Tree[] } };
  };
};

const model = rawModel as XGBoostModel;
const trees = model.learner.gradient_booster.model.trees;
const baseScore = Number(model.learner.learner_model_param.base_score.replace(/[\[\]]/g, ''));

function toFeatureVector(c: Conditions) {
  return [
    c.speed,
    c.payload,
    c.ambient,
    c.hvac,
    c.grade,
    c.battery,
    c.style,
    c.tire,
    c.distance,
  ];
}

export function predictEnergy(c: Conditions) {
  const values = toFeatureVector(c);
  let prediction = baseScore;

  for (const tree of trees) {
    let node = 0;
    while (tree.left_children[node] !== -1) {
      const featureValue = values[tree.split_indices[node]];
      if (Number.isNaN(featureValue)) {
        node = tree.default_left[node] ? tree.left_children[node] : tree.right_children[node];
      } else {
        node = featureValue < tree.split_conditions[node]
          ? tree.left_children[node]
          : tree.right_children[node];
      }
    }
    prediction += tree.split_conditions[node];
  }

  return prediction;
}

function unique(values: number[]) {
  return [...new Set(values.map((value) => Number(value.toFixed(2))))];
}

export function recommendConditions(current: Conditions, goal: Goal) {
  const speedFloor = goal === 'eco' ? 60 : goal === 'balanced' ? 70 : 80;
  const speeds = unique([
    current.speed,
    Math.max(speedFloor, current.speed - 5),
    Math.max(speedFloor, current.speed - 10),
    Math.max(speedFloor, current.speed - 15),
    Math.max(speedFloor, current.speed - 20),
  ]).filter((speed) => speed <= current.speed);

  const comfortFloor = current.ambient <= 5 || current.ambient >= 30 ? 1.5 : 0.5;
  const hvacLevels = unique([
    current.hvac,
    Math.max(comfortFloor, current.hvac - 0.5),
    Math.max(comfortFloor, current.hvac - 1),
  ]);
  const delayWeight = goal === 'eco' ? 0.02 : goal === 'balanced' ? 0.065 : 0.14;

  const candidates: Array<{
    conditions: Conditions;
    rate: number;
    total: number;
    delay: number;
    score: number;
  }> = [];

  for (const speed of speeds) {
    for (const hvac of hvacLevels) {
      const conditions = { ...current, speed, hvac };
      const rate = predictEnergy(conditions);
      const total = (rate * conditions.distance) / 100;
      const delay = Math.max(0, (current.distance / speed - current.distance / current.speed) * 60);
      candidates.push({ conditions, rate, total, delay, score: total + delay * delayWeight });
    }
  }

  return candidates.sort((a, b) => a.score - b.score)[0];
}

export function predictRoute(base: Conditions, legs: RouteLegInput[]) {
  const totalDistance = legs.reduce((sum, leg) => sum + leg.distance, 0);
  const total = legs.reduce((sum, leg) => {
    const rate = predictEnergy({
      ...base,
      payload: leg.payload,
      ambient: leg.ambient,
      grade: leg.grade,
      distance: Math.max(5.1, leg.distance),
    });
    return sum + (rate * leg.distance) / 100;
  }, 0);

  return {
    total,
    rate: totalDistance > 0 ? (total / totalDistance) * 100 : 0,
    totalDistance,
  };
}

export function recommendRoute(base: Conditions, legs: RouteLegInput[], goal: Goal) {
  const current = predictRoute(base, legs);
  const speedFloor = goal === 'eco' ? 60 : goal === 'balanced' ? 70 : 80;
  const speeds = unique([
    base.speed,
    Math.max(speedFloor, base.speed - 5),
    Math.max(speedFloor, base.speed - 10),
    Math.max(speedFloor, base.speed - 15),
    Math.max(speedFloor, base.speed - 20),
  ]).filter((speed) => speed <= base.speed);
  const coldestTemperature = Math.min(...legs.map((leg) => leg.ambient));
  const hottestTemperature = Math.max(...legs.map((leg) => leg.ambient));
  const comfortFloor = coldestTemperature <= 5 || hottestTemperature >= 30 ? 1.5 : 0.5;
  const hvacLevels = unique([
    base.hvac,
    Math.max(comfortFloor, base.hvac - 0.5),
    Math.max(comfortFloor, base.hvac - 1),
  ]);
  const delayWeight = goal === 'eco' ? 0.02 : goal === 'balanced' ? 0.065 : 0.14;

  const candidates = [];
  for (const speed of speeds) {
    for (const hvac of hvacLevels) {
      const conditions = { ...base, speed, hvac };
      const prediction = predictRoute(conditions, legs);
      const delay = Math.max(
        0,
        (prediction.totalDistance / speed - prediction.totalDistance / base.speed) * 60,
      );
      candidates.push({
        conditions,
        rate: prediction.rate,
        total: prediction.total,
        delay,
        score: prediction.total + delay * delayWeight,
      });
    }
  }

  const recommendation = candidates.sort((a, b) => a.score - b.score)[0];
  return { current, recommendation };
}
