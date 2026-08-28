'use client';

import { useCallback, useMemo, useState } from 'react';
import RoutePlanner, { RoutePlan } from './route-planner';
import {
  Conditions,
  Goal,
  predictEnergy,
  recommendConditions,
  recommendRoute,
} from './model';

const initialConditions: Conditions = {
  speed: 95,
  payload: 400,
  ambient: 5,
  hvac: 3.5,
  grade: 3,
  battery: 35,
  style: 0.75,
  tire: 2.3,
  distance: 120,
};

const ranges = [
  { key: 'speed', label: '평균 주행 속도', unit: 'km/h', min: 20, max: 130, step: 1 },
  { key: 'payload', label: '적재 중량', unit: 'kg', min: 0, max: 500, step: 10 },
  { key: 'ambient', label: '외기 온도', unit: '°C', min: -10, max: 40, step: 1 },
  { key: 'hvac', label: 'HVAC 출력', unit: 'kW', min: 0, max: 5, step: 0.1 },
  { key: 'grade', label: '도로 경사도', unit: '%', min: -5, max: 8, step: 0.1 },
  { key: 'battery', label: '배터리 온도', unit: '°C', min: 15, max: 45, step: 1 },
  { key: 'style', label: '운전 성향 지수', unit: '', min: 0, max: 1, step: 0.05 },
  { key: 'tire', label: '타이어 공기압', unit: 'bar', min: 2, max: 2.8, step: 0.1 },
  { key: 'distance', label: '예상 주행거리', unit: 'km', min: 5, max: 200, step: 1 },
] as const;

export default function Home() {
  const [conditions, setConditions] = useState(initialConditions);
  const [goal, setGoal] = useState<Goal>('balanced');
  const [routePlan, setRoutePlan] = useState<RoutePlan | null>(null);

  const handleRoutePlan = useCallback((plan: RoutePlan | null) => {
    setRoutePlan(plan);
    if (!plan) return;
    setConditions((current) => ({
      ...current,
      distance: Number(plan.totalDistance.toFixed(1)),
      ambient: Number(plan.averageTemperature.toFixed(1)),
      grade: Number(plan.averageGrade.toFixed(2)),
    }));
  }, []);

  const result = useMemo(() => {
    if (routePlan) {
      const legs = routePlan.legs.map(({ distance, ambient, grade, payload }) => ({
        distance,
        ambient,
        grade,
        payload,
      }));
      const { current, recommendation } = recommendRoute(conditions, legs, goal);
      const saved = current.total - recommendation.total;
      return {
        currentRate: current.rate,
        recommendedRate: recommendation.rate,
        currentTotal: current.total,
        recommendedTotal: recommendation.total,
        saved,
        percent: current.total > 0 ? (saved / current.total) * 100 : 0,
        recommended: recommendation.conditions,
        delay: recommendation.delay,
      };
    }

    const currentRate = predictEnergy(conditions);
    const recommendation = recommendConditions(conditions, goal);
    const recommended = recommendation.conditions;
    const recommendedRate = recommendation.rate;
    const currentTotal = (currentRate * conditions.distance) / 100;
    const recommendedTotal = recommendation.total;
    const saved = currentTotal - recommendedTotal;

    return {
      currentRate,
      recommendedRate,
      currentTotal,
      recommendedTotal,
      saved,
      percent: (saved / currentTotal) * 100,
      recommended,
      delay: recommendation.delay,
    };
  }, [conditions, goal, routePlan]);

  const updateCondition = (key: keyof Conditions, value: number) => {
    setConditions((current) => ({ ...current, [key]: value }));
    if (key === 'payload') setRoutePlan(null);
  };

  const resetConditions = () => {
    setConditions(initialConditions);
    setRoutePlan(null);
  };

  return (
    <main className="site-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="EVORA 홈">
          <span className="brand-mark">E</span>
          <span>EVORA</span>
        </a>
        <nav aria-label="주요 메뉴">
          <a href="#route">경로 계획</a>
          <a href="#simulator">시뮬레이션</a>
          <a href="#recommendation">추천 전략</a>
          <a href="#about">모델 정보</a>
        </nav>
        <span className="model-status"><i /> {routePlan ? `${routePlan.legs.length}개 구간 연결` : 'XGBoost · 500 trees'}</span>
      </header>

      <section className="hero" id="top">
        <div>
          <p className="eyebrow">EV ENERGY COPILOT</p>
          <h1>한 번의 운행,<br />더 적은 에너지로.</h1>
        </div>
        <div className="hero-copy">
          <p>주행·환경·차량 조건을 바탕으로 소비 전력을 예측하고, 실행 가능한 운행 전략을 제안합니다.</p>
          <div className="model-proof">
            <strong>94.6%</strong>
            <span>테스트 데이터 설명력 R²</span>
          </div>
        </div>
      </section>

      <RoutePlanner initialPayload={conditions.payload} onPlan={handleRoutePlan} />

      <section className="workspace" id="simulator">
        <aside className="input-panel">
          <div className="section-heading">
            <div><span>02</span><h2>운행 조건</h2></div>
            <button type="button" onClick={resetConditions}>초기화</button>
          </div>

          <div className="control-list">
            {ranges.map((range) => {
              const value = conditions[range.key];
              const progress = ((value - range.min) / (range.max - range.min)) * 100;
              const routeDerived = routePlan && ['ambient', 'grade', 'distance'].includes(range.key);
              return (
                <label className={`control${routeDerived ? ' route-derived' : ''}`} key={range.key}>
                  <span className="control-label">
                    <span>{range.label}{routeDerived && <em>경로 자동</em>}</span>
                    <strong>{value}<small>{range.unit}</small></strong>
                  </span>
                  <input
                    type="range"
                    min={range.min}
                    max={range.max}
                    step={range.step}
                    value={value}
                    disabled={Boolean(routeDerived)}
                    style={{ '--progress': `${progress}%` } as React.CSSProperties}
                    onChange={(event) => updateCondition(range.key, Number(event.target.value))}
                  />
                </label>
              );
            })}
          </div>
        </aside>

        <div className="results-panel" id="recommendation">
          <div className="result-head">
            <div><span className="section-number">03</span><h2>에너지 분석</h2></div>
            <span className="live-badge">LIVE FORECAST</span>
          </div>

          <div className="metric-grid">
            <article className="metric-card primary-metric">
              <p>예상 소비율</p><strong>{result.currentRate.toFixed(1)}</strong><span>kWh / 100km</span>
              <small>현재 운행 계획 기준</small>
            </article>
            <article className="metric-card">
              <p>예상 총소비량</p><strong>{result.currentTotal.toFixed(1)}</strong><span>kWh</span>
              <small>{routePlan ? `${routePlan.legs.length}개 구간 합산` : `${conditions.distance}km 주행 기준`}</small>
            </article>
            <article className="metric-card accent-metric">
              <p>절감 가능량</p><strong>-{result.saved.toFixed(1)}</strong><span>kWh</span>
              <small>{result.percent.toFixed(1)}% 개선 가능</small>
            </article>
          </div>

          <article className="recommendation-card">
            <div className="recommendation-title">
              <span className="spark">✦</span>
              <div>
                <p>추천 운행 전략</p>
                <h3>{goal === 'eco' ? '최대 절감 플랜' : goal === 'fast' ? '도착 시간 중심 플랜' : '균형 잡힌 에코 플랜'}</h3>
              </div>
              <span className="confidence">신뢰도 높음</span>
            </div>

            <div className="goal-selector" aria-label="추천 목표">
              {([
                ['eco', '절감 우선'],
                ['balanced', '균형'],
                ['fast', '시간 우선'],
              ] as const).map(([value, label]) => (
                <button
                  type="button"
                  key={value}
                  className={goal === value ? 'active' : ''}
                  onClick={() => setGoal(value)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="strategy-grid">
              <div><span>평균 속도</span><strong>{conditions.speed} <i>→</i> {result.recommended.speed}<small> km/h</small></strong></div>
              <div><span>HVAC 출력</span><strong>{conditions.hvac.toFixed(1)} <i>→</i> {result.recommended.hvac.toFixed(1)}<small> kW</small></strong></div>
              <div><span>예상 소비율</span><strong>{result.currentRate.toFixed(1)} <i>→</i> {result.recommendedRate.toFixed(1)}<small> kWh/100km</small></strong></div>
              <div><span>예상 소요 증가</span><strong>+{Math.round(result.delay)}<small> 분</small></strong></div>
            </div>

            <div className="comparison-row">
              <div className="bar-label"><span>현재 계획</span><strong>{result.currentTotal.toFixed(1)} kWh</strong></div>
              <div className="bar-track"><span className="bar-current" style={{ width: '100%' }} /></div>
              <div className="bar-label"><span>추천 계획</span><strong>{result.recommendedTotal.toFixed(1)} kWh</strong></div>
              <div className="bar-track"><span className="bar-recommended" style={{ width: `${Math.max(45, 100 - result.percent)}%` }} /></div>
            </div>

            <p className="recommendation-note">속도와 냉난방 출력을 조정하면 도착은 약 {Math.round(result.delay)}분 늦어지지만, 예상 에너지를 {result.saved.toFixed(1)}kWh 줄일 수 있습니다.</p>
          </article>

          <div className="notice-row">
            <article><span>배터리 상태</span><strong>{conditions.battery >= 42 ? '점검 권장' : '정상 범위'}</strong><p>{conditions.battery}°C · 현재 입력 기준</p></article>
            <article><span>타이어 공기압</span><strong>{conditions.tire < 2.3 || conditions.tire > 2.7 ? '확인 필요' : '적정 범위'}</strong><p>{conditions.tire.toFixed(1)}bar · 안전 기준 우선</p></article>
          </div>
        </div>
      </section>

      <section className="model-section" id="about">
        <div className="model-intro">
          <p className="eyebrow">MODEL TRANSPARENCY</p>
          <h2>예측값의 근거도<br />함께 확인하세요.</h2>
          <p>8,000건의 주행 기록으로 학습한 XGBoost 회귀 모델입니다. 추천은 데이터의 관측 범위와 안전 제약 안에서만 탐색합니다.</p>
        </div>
        <div className="importance-panel">
          <div className="importance-head"><h3>주요 영향 변수</h3><span>상대 중요도</span></div>
          {[
            ['도로 경사도', 24.2],
            ['적재 중량', 23.1],
            ['주행 속도', 19.0],
            ['HVAC 출력', 14.6],
          ].map(([label, value]) => (
            <div className="importance-row" key={label}>
              <span>{label}</span>
              <div><i style={{ width: `${Number(value) * 3.5}%` }} /></div>
              <strong>{value}%</strong>
            </div>
          ))}
        </div>
        <div className="score-panel">
          <div><span>MAE</span><strong>0.703</strong><small>kWh/100km</small></div>
          <div><span>RMSE</span><strong>0.878</strong><small>kWh/100km</small></div>
          <div><span>R²</span><strong>0.946</strong><small>테스트 기준</small></div>
          <p>변수 중요도와 조건별 시뮬레이션은 모델이 학습한 예측 패턴입니다. 실제 절감 효과는 실차 운행 데이터로 검증해야 합니다.</p>
        </div>
      </section>

      <footer>
        <p>모델 기반 예상값은 운행 의사결정을 돕는 참고 정보입니다.</p>
        <span>EVORA · EV Energy Intelligence</span>
      </footer>
    </main>
  );
}
