# EVORA Web Application

전기차의 주행·환경·차량 조건을 입력받아 예상 에너지 소비량을 계산하고, 효율적인 운행 조건을 추천하는 웹서비스입니다.

## 주요 기능

- 지도 클릭으로 출발지·경유지·도착지 지정
- 실제 도로 경로와 구간별 거리 계산
- 경유지별 하역량을 다음 구간 적재량에 반영
- 경로의 고도 표본을 이용한 평균 경사도 계산
- 구간별 현재 외기 온도 조회
- 구간별 XGBoost 예측값을 합산한 총 에너지 소비량 계산
- 평균 속도와 HVAC 출력 추천
- 배터리 온도와 타이어 공기압 상태 안내

## 입력 변수

| 구분 | 변수 |
|---|---|
| 경로에서 계산 | 주행거리, 도로 경사도 |
| 외부 데이터 조회 | 외기 온도 |
| 사용자 입력 후 유지 | 초기 적재량, 경유지별 하역량, 배터리 온도, 운전 성향, 타이어 공기압 |
| 추천 가능 | 평균 주행 속도, HVAC 출력 |

## 사용 기술

- Vinext / Vite 기반 Next.js 호환 앱
- React / TypeScript
- MapLibre GL + OpenStreetMap
- OSRM Route API
- Open-Meteo Weather API / Elevation API
- 브라우저용 XGBoost JSON 추론기
- OpenAI Sites 배포 설정

## 로컬 실행

```bash
pnpm install
pnpm dev
```

배포용 빌드 확인:

```bash
pnpm lint
pnpm build
```

## 폴더 구조

```text
webapp/
├── .openai/
│   └── hosting.json
├── app/
│   ├── globals.css
│   ├── layout.tsx
│   ├── model.ts
│   ├── page.tsx
│   ├── route-planner.tsx
│   └── xgb-model.json
├── public/
│   ├── favicon.svg
│   └── og.png
├── next.config.ts
├── package.json
├── pnpm-lock.yaml
├── tsconfig.json
└── vite.config.ts
```

## 참고

현재 경로와 지도 데이터는 공개 서비스를 사용하는 프로젝트용 구현입니다. 운영 환경에서는 호출량, 장애 대응, 약관을 고려해 관리형 지도·경로 제공자를 사용하는 것이 적합합니다.
