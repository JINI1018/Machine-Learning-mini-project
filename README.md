# EV Energy Consumption Prediction

전기차 운행 조건에 따른 에너지 소비율을 예측하고, 효율적인 운행 전략을 제안하는 머신러닝 미니 프로젝트입니다.

## 서비스

- 배포 사이트: [EVORA · EV Energy Copilot](https://evora-energy-copilot.esp543406.chatgpt.site/)
- 예측 대상: `energy_consumption_kwhper100km`
- 최종 모델: XGBoost 회귀 모델
- 웹서비스 기능: 경로 지정, 경유지별 하역량 반영, 날씨·고도 조회, 구간별 에너지 예측, 속도·HVAC 추천

## 프로젝트 구성

```text
.
├── data/
│   └── ev_energy_consumption.csv  # 분석 데이터 8,000건
├── models/
│   └── xgb_energy_consumption_pipeline.joblib  # 학습 완료 XGBoost 파이프라인
├── webapp/                        # EVORA 웹서비스
│   ├── .openai/hosting.json       # Sites 배포 설정
│   ├── app/                       # 화면, 경로 계획, 브라우저 추론 로직
│   ├── public/                    # 파비콘과 공유 이미지
│   ├── package.json
│   └── pnpm-lock.yaml
├── ev_energy_efficiency_service_planning.ipynb # 머신러닝 모델링 노트북
├── pyproject.toml                 # Python 프로젝트 및 의존성
└── uv.lock
```

## 머신러닝 분석 실행

Python 3.12와 `uv`를 기준으로 구성했습니다.

```bash
uv sync
uv run jupyter lab
```

노트북에서 데이터 탐색, 전처리, 교차검증, 하이퍼파라미터 탐색, 최종 평가, 변수 중요도와 잔차 분석 과정을 확인할 수 있습니다.

## 웹서비스 실행

Node.js 22.13 이상과 `pnpm`이 필요합니다.

```bash
cd webapp
pnpm install
pnpm dev
```

브라우저에서 `http://localhost:3000`으로 접속합니다. 자세한 구성은 [`webapp/README.md`](webapp/README.md)를 참고하세요.

## 데이터 및 모델 사용 시 유의사항

- 웹 예측기는 학습된 XGBoost 모델을 JSON으로 변환해 브라우저에서 추론합니다.
- 추천값은 모델의 학습 범위 안에서 평균 속도와 HVAC 출력을 탐색한 결과입니다.
- 외부 지도·경로·날씨 서비스의 응답과 실제 차량 상태에 따라 결과가 달라질 수 있습니다.
- 본 결과는 운행 의사결정을 보조하는 참고 정보이며 실차 검증이 필요합니다.
