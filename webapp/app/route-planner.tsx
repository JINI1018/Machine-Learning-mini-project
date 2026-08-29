'use client';

import { useEffect, useRef, useState } from 'react';
import type { GeoJSONSource, Map as MapLibreMap, Marker as MapLibreMarker } from 'maplibre-gl';
import type { RouteLegInput } from './model';

type Point = { lng: number; lat: number };
type Stop = { id: number; point: Point; unload: number };
type PointMode = 'start' | 'stop' | 'end';

type OsrmStep = { geometry: { coordinates: [number, number][] } };
type OsrmLeg = { distance: number; duration: number; steps: OsrmStep[] };
type OsrmRoute = {
  distance: number;
  duration: number;
  geometry: { coordinates: [number, number][] };
  legs: OsrmLeg[];
};

export type RouteLeg = RouteLegInput & {
  id: number;
  from: string;
  to: string;
  durationMinutes: number;
  elevationStart: number | null;
  elevationEnd: number | null;
};

export type RoutePlan = {
  legs: RouteLeg[];
  geometry: [number, number][];
  totalDistance: number;
  totalDurationMinutes: number;
  averageTemperature: number;
  averageGrade: number;
};

type Props = {
  initialPayload: number;
  onPlan: (plan: RoutePlan | null) => void;
};

const initialStart = { lng: 126.978, lat: 37.5665 };
const initialEnd = { lng: 127.108, lat: 37.401 };
const initialStops: Stop[] = [
  { id: 1, point: { lng: 127.0276, lat: 37.4979 }, unload: 120 },
];

function haversineKm(a: [number, number], b: [number, number]) {
  const radius = 6371;
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const deltaLatitude = toRadians(b[1] - a[1]);
  const deltaLongitude = toRadians(b[0] - a[0]);
  const latitude1 = toRadians(a[1]);
  const latitude2 = toRadians(b[1]);
  const h =
    Math.sin(deltaLatitude / 2) ** 2 +
    Math.cos(latitude1) * Math.cos(latitude2) * Math.sin(deltaLongitude / 2) ** 2;
  return 2 * radius * Math.asin(Math.sqrt(h));
}

function sampleCoordinates(coordinates: [number, number][], count = 20) {
  if (coordinates.length <= count) return coordinates;
  return Array.from({ length: count }, (_, index) => {
    const position = Math.round((index * (coordinates.length - 1)) / (count - 1));
    return coordinates[position];
  });
}

async function fetchElevation(coordinates: [number, number][]) {
  const sampled = sampleCoordinates(coordinates);
  const latitude = sampled.map((point) => point[1].toFixed(5)).join(',');
  const longitude = sampled.map((point) => point[0].toFixed(5)).join(',');
  const response = await fetch(
    `https://api.open-meteo.com/v1/elevation?latitude=${latitude}&longitude=${longitude}`,
  );
  if (!response.ok) throw new Error('고도 데이터를 가져오지 못했습니다.');
  const data = (await response.json()) as { elevation: number[] };
  return { sampled, elevation: data.elevation };
}

function calculateAverageGrade(coordinates: [number, number][], elevation: number[]) {
  let weightedGrade = 0;
  let totalDistance = 0;
  for (let index = 1; index < coordinates.length; index += 1) {
    const distanceMeters = haversineKm(coordinates[index - 1], coordinates[index]) * 1000;
    if (distanceMeters < 1) continue;
    const rawGrade = ((elevation[index] - elevation[index - 1]) / distanceMeters) * 100;
    const boundedGrade = Math.max(-5, Math.min(8, rawGrade));
    weightedGrade += boundedGrade * distanceMeters;
    totalDistance += distanceMeters;
  }
  return totalDistance ? weightedGrade / totalDistance : 0;
}

async function fetchTemperature(coordinate: [number, number]) {
  const response = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${coordinate[1]}&longitude=${coordinate[0]}&current=temperature_2m&timezone=auto`,
  );
  if (!response.ok) throw new Error('날씨 데이터를 가져오지 못했습니다.');
  const data = (await response.json()) as { current: { temperature_2m: number } };
  return data.current.temperature_2m;
}

export default function RoutePlanner({ initialPayload, onPlan }: Props) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const libraryRef = useRef<typeof import('maplibre-gl') | null>(null);
  const markersRef = useRef<MapLibreMarker[]>([]);
  const modeRef = useRef<PointMode>('start');
  const nextStopId = useRef(2);
  const [mapReady, setMapReady] = useState(false);
  const [mode, setMode] = useState<PointMode>('start');
  const [start, setStart] = useState<Point | null>(initialStart);
  const [end, setEnd] = useState<Point | null>(initialEnd);
  const [stops, setStops] = useState<Stop[]>(initialStops);
  const [plan, setPlan] = useState<RoutePlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    let cancelled = false;
    void import('maplibre-gl').then((maplibregl) => {
      if (cancelled || !mapContainerRef.current) return;
      libraryRef.current = maplibregl;
      const map = new maplibregl.Map({
        container: mapContainerRef.current,
        center: [127.035, 37.49],
        zoom: 10.3,
        style: {
          version: 8,
          sources: {
            osm: {
              type: 'raster',
              tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
              tileSize: 256,
              attribution: '© OpenStreetMap contributors',
            },
          },
          layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
        },
      });
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      map.on('load', () => setMapReady(true));
      map.on('click', (event) => {
        const point = { lng: event.lngLat.lng, lat: event.lngLat.lat };
        setPlan(null);
        onPlan(null);
        if (modeRef.current === 'start') setStart(point);
        if (modeRef.current === 'end') setEnd(point);
        if (modeRef.current === 'stop') {
          setStops((current) => [
            ...current,
            { id: nextStopId.current++, point, unload: 0 },
          ]);
        }
      });
      mapRef.current = map;
    });

    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [onPlan]);

  useEffect(() => {
    const map = mapRef.current;
    const maplibregl = libraryRef.current;
    if (!map || !maplibregl || !mapReady) return;
    markersRef.current.forEach((marker) => marker.remove());

    const entries = [
      ...(start ? [{ point: start, label: 'S', type: 'start' }] : []),
      ...stops.map((stop, index) => ({ point: stop.point, label: String(index + 1), type: 'stop' })),
      ...(end ? [{ point: end, label: 'E', type: 'end' }] : []),
    ];
    markersRef.current = entries.map((entry) => {
      const element = document.createElement('button');
      element.className = `route-marker ${entry.type}`;
      element.textContent = entry.label;
      element.setAttribute('aria-label', entry.type);
      return new maplibregl.Marker({ element })
        .setLngLat([entry.point.lng, entry.point.lat])
        .addTo(map);
    });
  }, [start, end, stops, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    const maplibregl = libraryRef.current;
    if (!map || !maplibregl || !mapReady) return;
    const source = map.getSource('evora-route') as GeoJSONSource | undefined;
    if (!plan) {
      if (map.getLayer('evora-route-line')) map.removeLayer('evora-route-line');
      if (source) map.removeSource('evora-route');
      return;
    }
    const data = {
      type: 'Feature' as const,
      properties: {},
      geometry: { type: 'LineString' as const, coordinates: plan.geometry },
    };
    if (source) {
      source.setData(data);
    } else {
      map.addSource('evora-route', { type: 'geojson', data });
      map.addLayer({
        id: 'evora-route-line',
        type: 'line',
        source: 'evora-route',
        paint: { 'line-color': '#0f746d', 'line-width': 6, 'line-opacity': 0.9 },
      });
    }

    const bounds = new maplibregl.LngLatBounds(plan.geometry[0], plan.geometry[0]);
    plan.geometry.forEach((coordinate) => bounds.extend(coordinate));
    map.fitBounds(bounds, { padding: 55, duration: 700 });
  }, [plan, mapReady]);

  const invalidatePlan = () => {
    setPlan(null);
    onPlan(null);
  };

  const updateUnload = (id: number, unload: number) => {
    setStops((current) => current.map((stop) => (stop.id === id ? { ...stop, unload } : stop)));
    invalidatePlan();
  };

  const removeStop = (id: number) => {
    setStops((current) => current.filter((stop) => stop.id !== id));
    invalidatePlan();
  };

  const resetPoints = () => {
    setStart(null);
    setEnd(null);
    setStops([]);
    setPlan(null);
    setError('');
    onPlan(null);
  };

  const calculateRoute = async () => {
    if (!start || !end) {
      setError('출발지와 도착지를 먼저 지정해 주세요.');
      return;
    }
    setLoading(true);
    setError('');

    try {
      const points = [start, ...stops.map((stop) => stop.point), end];
      const coordinateText = points.map((point) => `${point.lng},${point.lat}`).join(';');
      const routeResponse = await fetch(
        `https://router.project-osrm.org/route/v1/driving/${coordinateText}?overview=full&geometries=geojson&steps=true`,
      );
      if (!routeResponse.ok) throw new Error('경로를 계산하지 못했습니다.');
      const routeData = (await routeResponse.json()) as { code: string; routes: OsrmRoute[] };
      if (routeData.code !== 'Ok' || !routeData.routes[0]) throw new Error('선택한 지점 사이의 차량 경로가 없습니다.');
      const route = routeData.routes[0];

      const enriched = await Promise.all(route.legs.map(async (leg, index) => {
        const legCoordinates = leg.steps.flatMap((step) => step.geometry.coordinates);
        const safeCoordinates = legCoordinates.length >= 2
          ? legCoordinates
          : [[points[index].lng, points[index].lat], [points[index + 1].lng, points[index + 1].lat]] as [number, number][];
        const { sampled, elevation } = await fetchElevation(safeCoordinates);
        const midpoint = sampled[Math.floor(sampled.length / 2)];
        const temperature = await fetchTemperature(midpoint);
        return {
          distance: leg.distance / 1000,
          durationMinutes: leg.duration / 60,
          ambient: temperature,
          grade: calculateAverageGrade(sampled, elevation),
          elevationStart: elevation[0] ?? null,
          elevationEnd: elevation.at(-1) ?? null,
        };
      }));

      let payload = initialPayload;
      const legs: RouteLeg[] = enriched.map((leg, index) => {
        const item: RouteLeg = {
          id: index,
          from: index === 0 ? '출발지' : `경유지 ${index}`,
          to: index === enriched.length - 1 ? '도착지' : `경유지 ${index + 1}`,
          ...leg,
          payload,
        };
        if (index < stops.length) payload = Math.max(0, payload - stops[index].unload);
        return item;
      });
      const totalDistance = legs.reduce((sum, leg) => sum + leg.distance, 0);
      const weightedAverage = (key: 'ambient' | 'grade') =>
        legs.reduce((sum, leg) => sum + leg[key] * leg.distance, 0) / totalDistance;
      const nextPlan: RoutePlan = {
        legs,
        geometry: route.geometry.coordinates,
        totalDistance,
        totalDurationMinutes: route.duration / 60,
        averageTemperature: weightedAverage('ambient'),
        averageGrade: weightedAverage('grade'),
      };
      setPlan(nextPlan);
      onPlan(nextPlan);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '경로 데이터를 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="route-planner" id="route" aria-labelledby="route-title">
      <div className="route-heading">
        <div>
          <span className="section-number">01</span>
          <h2 id="route-title">경로 계획</h2>
          <p>지정할 항목을 선택한 뒤 지도를 클릭하세요.</p>
        </div>
        <button type="button" className="text-button" onClick={resetPoints}>경로 초기화</button>
      </div>

      <div className="route-layout">
        <div className="map-column">
          <div className="map-toolbar" aria-label="지도 지점 지정 방식">
            {([
              ['start', '출발지 지정'],
              ['stop', '경유지 추가'],
              ['end', '도착지 지정'],
            ] as const).map(([value, label]) => (
              <button
                type="button"
                key={value}
                className={mode === value ? 'active' : ''}
                onClick={() => setMode(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <div ref={mapContainerRef} className="map-canvas" aria-label="경로 지정 지도" />
          <p className="map-attribution">지도 © OpenStreetMap · 경로 OSRM · 날씨/고도 Open-Meteo 및 Copernicus</p>
        </div>

        <div className="route-sidebar">
          <div className="point-list">
            <div className="point-item"><i className="point-dot start" /><div><strong>출발지</strong><span>{start ? `${start.lat.toFixed(4)}, ${start.lng.toFixed(4)}` : '지도에서 지정'}</span></div></div>
            {stops.map((stop, index) => (
              <div className="point-item stop-item" key={stop.id}>
                <i className="point-dot stop" />
                <div>
                  <strong>경유지 {index + 1}</strong>
                  <span>{stop.point.lat.toFixed(4)}, {stop.point.lng.toFixed(4)}</span>
                  <label>
                    하역량
                    <input
                      type="number"
                      min="0"
                      max={initialPayload}
                      step="10"
                      value={stop.unload}
                      onChange={(event) => updateUnload(stop.id, Number(event.target.value))}
                    /> kg
                  </label>
                </div>
                <button type="button" aria-label={`경유지 ${index + 1} 삭제`} onClick={() => removeStop(stop.id)}>×</button>
              </div>
            ))}
            <div className="point-item"><i className="point-dot end" /><div><strong>도착지</strong><span>{end ? `${end.lat.toFixed(4)}, ${end.lng.toFixed(4)}` : '지도에서 지정'}</span></div></div>
          </div>

          <button type="button" className="route-submit" disabled={loading} onClick={calculateRoute}>
            {loading ? '경로·날씨·고도 계산 중…' : '경로 분석하기'}
          </button>
          {error && <p className="route-error" role="alert">{error}</p>}

          {plan && (
            <div className="route-summary">
              <div><span>총 거리</span><strong>{plan.totalDistance.toFixed(1)} km</strong></div>
              <div><span>예상 시간</span><strong>{Math.round(plan.totalDurationMinutes)}분</strong></div>
              <div><span>평균 외기</span><strong>{plan.averageTemperature.toFixed(1)}°C</strong></div>
              <div><span>평균 경사</span><strong>{plan.averageGrade.toFixed(2)}%</strong></div>
            </div>
          )}
        </div>
      </div>

      {plan && (
        <div className="leg-table-wrap">
          <div className="leg-table-head"><h3>구간별 예측 입력</h3><span>하역 후 다음 구간의 적재량이 자동으로 변경됩니다.</span></div>
          <div className="leg-table">
            {plan.legs.map((leg) => (
              <article key={leg.id}>
                <div><span>구간 {leg.id + 1}</span><strong>{leg.from} → {leg.to}</strong></div>
                <dl>
                  <div><dt>거리</dt><dd>{leg.distance.toFixed(1)}km</dd></div>
                  <div><dt>적재량</dt><dd>{leg.payload.toFixed(0)}kg</dd></div>
                  <div><dt>외기</dt><dd>{leg.ambient.toFixed(1)}°C</dd></div>
                  <div><dt>경사</dt><dd>{leg.grade.toFixed(2)}%</dd></div>
                </dl>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
