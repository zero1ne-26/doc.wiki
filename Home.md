# 제로원이그나이트 2026 — 설계 문서

자율 로봇 인터랙션 시스템의 설계·기술 검토 문서 모음입니다. 아래 순서로 읽으면 전체 구조를 빠르게 파악할 수 있습니다.

## 설계 문서 (읽는 순서)

| # | 문서 | 내용 |
|---|---|---|
| 1 | **[시스템 설계](SYSTEM_DESIGN)** | 추상 아키텍처 — 도메인, 컴포넌트, 데이터 모델, 시퀀스, 안전, 캘리브레이션 |
| 2 | **[OSS 통합](OSS_INTEGRATION)** | 추상 설계를 Frigate / Mosquitto / Home Assistant / LangGraph / MCP로 매핑 |
| 3 | **[서비스](SERVICES)** | 서비스별 책임, 의존성, ACL, 폴백 자동화, OpenTelemetry 전파, 코드 스켈레톤 |
| 4 | **[MQTT 스키마](MQTT_SCHEMA)** | 모든 토픽·페이로드·QoS·retain 플래그의 단일 소스 |
| 4-1 | **[SPOT 제어](MQTT_SCHEMA-SPOT)** | SPOT 제어 토픽 스펙 |
| 4-2 | **[반려로봇 제어](MQTT_SCHEMA-COMPANION_ROBOT)** | 반려로봇 제어 토픽 스펙 |
| 4-3 | **[로봇팔](MQTT_SCHEMA-ROBOT_ARM)** | 로봇팔 토픽 스펙 |
| 4-4 | **[오케스트레이션 서버](MQTT_SCHEMA-ORCHESTRATION_SERVER)** | 오케스트레이션 서버 토픽 스펙 |
| 4-5 | **[Future Car](MQTT_SCHEMA-FUTURE_CAR)** | Future Car 토픽 스펙 |
| 4-6 | **[중앙Hub](MQTT_SCHEMA-HUB)** | Hub 토픽 스펙 |
| 4-6-1 | **[AI_Neural_Tree](MQTT_SCHEMA-HUB#ai-neural-tree-구현-명세)** | AI_Neural_Tree 토픽 스펙 |
| 4-6-2 | **[SmartFactory](MQTT_SCHEMA-HUB#smartfactory-구현-명세)** | SmartFactory 토픽 스펙 |
| 4-6-3 | **[DroneCenter](MQTT_SCHEMA-HUB#drone-center-구현-명세)** | DroneCenter 토픽 스펙 |
| 4-6-4 | **[HydrogenCenter](MQTT_SCHEMA-HUB#hydrogen-center-구현-명세)** | HydrogenCenter 토픽 스펙 |
| 4-6-5 | **[Autonomous_Center](MQTT_SCHEMA-HUB#autonomous-center-구현-명세)** | Autonomous_Center 토픽 스펙 |
| 4-6-6 | **[디오라마 화면 연동 (tablet-fe)](MQTT_SCHEMA-HUB-DIORAMA_TABLET)** | Hub status 토픽의 `/diorama` 화면 활용 현황 |
| 4-7 | **[Vision](MQTT_SCHEMA-VISION)** | Vision 토픽 스펙 |
| 5 | **[배포](DEPLOYMENT)** | cloud-build / local-run 모델, ghcr.io 태깅, 시크릿 로테이션, 백업·복구, 하드웨어 사이징 |
| 6 | **[개발](DEVELOPMENT)** | 향후 개발 환경 — mock 어댑터, 페이즈 게이트, 코드 품질 기준 |
| 7 | **[운영](OPERATIONS)** | 비기술 운영자용 일일 런오브쇼 — 폴백 / e-stop 동작 |
| 7 | **[비전 → spot](비전→spot)** | Vision - SPOT |

## 기획

- **[데이터 목록 정의](PLANNING)** — 시스템이 다루는 데이터를 팀별로 명시하는 문서

## 논의 / 검토 자료

> 아래 문서는 **논의용 자료**이며 현재 설계 결정에 반영된 내용이 아닙니다.

- **[Google ADK 검토 (프레임워크·모델 비교)](ADK_REVIEW)**
- **[페르소나 + 상황 카드 모델 (2차 시나리오 구동 방식)](PERSONA_SCENARIO_MODEL)**
- **[Mac Studio 로컬 LLM + Claude Opus 하이브리드 라우팅 전략](LOCAL_LLM_HYBRID_ROUTING)**
- **[개발 일정·할 일 점검표 (단계별 진행 점검)](DEV_PLAN)**
- **[로봇 Adapter 개발 온보딩 (HA·MQTT 계정 등록, 토픽 적용, 테스트 송수신, 상태 확인)](ROBOT_ADAPTER_ONBOARDING)**
- **[LG ThinQ 가전 연동 (HA 통합 · REST 데이터 취득 · 제어)](LG_THINQ_INTEGRATION)**

## 팀

- **[전체 구성도](organization-chart)** — 역할별 팀 구성
