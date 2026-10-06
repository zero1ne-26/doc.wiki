### 설계 문서
1. [시스템 아키텍처](ARCHITECTURE)
2. [시스템 설계](SYSTEM_DESIGN)
3. [OSS 통합](OSS_INTEGRATION)
4. [서비스](SERVICES)
5. [MQTT 스키마](MQTT_SCHEMA)
   - [SPOT 제어](MQTT_SCHEMA-SPOT)
   - [반려로봇 제어](MQTT_SCHEMA-COMPANION_ROBOT)
   - [로봇팔](MQTT_SCHEMA-ROBOT_ARM)
   - [오케스트레이션 서버](MQTT_SCHEMA-ORCHESTRATION_SERVER)
   - [Future Car](MQTT_SCHEMA-FUTURE_CAR)
     - [↳ OC 구현 스펙](FUTURE_CAR-SPEC-OC)
     - [↳ tablet-fe 구현 스펙](FUTURE_CAR-SPEC-TABLET)
   - [중앙 Hub 디오라마](MQTT_SCHEMA-HUB)
     - [AI_Neural_Tree](MQTT_SCHEMA-HUB#ai-neural-tree-구현-명세)
     - [SmartFactory](MQTT_SCHEMA-HUB#Smart-Factory-구현-명세)
     - [DroneCenter](MQTT_SCHEMA-HUB#drone-center-구현-명세)
     - [HydrogenCenter](MQTT_SCHEMA-HUB#hydrogen-center-구현-명세)
     - [Autonomous_Center](MQTT_SCHEMA-HUB#autonomous-center-구현-명세)
     - [디오라마 화면 연동 (tablet-fe)](MQTT_SCHEMA-HUB-DIORAMA_TABLET)
   - [Vision](MQTT_SCHEMA-VISION)
6. [배포](DEPLOYMENT)
   - [오케스트레이션 서버 k8s 배포](ORCHESTRATION_K8S_DEPLOYMENT)
   - [expire-sessions 배치 잡](EXPIRE_SESSIONS_JOB)
7. [개발](DEVELOPMENT)
8. [운영](OPERATIONS)

### 기획
- [데이터 목록 정의](PLANNING)
- [테스트 케이스 — 태스크 관리 (실데이터 기준)](TEST_CASES-TASK_MANAGEMENT)

### 논의 자료
- [Google ADK 검토 (프레임워크·모델 비교)](ADK_REVIEW)
- [페르소나 + 상황 카드 모델 (2차 시나리오 구동 방식)](PERSONA_SCENARIO_MODEL)
- [Mac Studio 로컬 LLM + Claude Opus 하이브리드 라우팅 전략](LOCAL_LLM_HYBRID_ROUTING)
- [개발 일정·할 일 점검표 (단계별 진행 점검)](DEV_PLAN)
- [로봇 Adapter 개발 온보딩 (HA·MQTT 계정 등록, 토픽 적용, 테스트 송수신, 상태 확인)](ROBOT_ADAPTER_ONBOARDING)
- [LG ThinQ 가전 연동 (HA 통합 · REST 데이터 취득 · 제어)](LG_THINQ_INTEGRATION)
- [장소 도착 자동화 (태스크/이벤트/장소 규칙 → SPOT·로봇팔·반려로봇·Hub 자동 명령)](LOCATION_AUTOMATION_DESIGN)
- [엔딩 화면 데이터 출처 점검 (차량 3필드 · 세션 종료 엔딩 5화면)](ENDING_SCREEN-DATA_SOURCES)

### 시퀀스 다이어그램
- [SPOT · 로봇팔 연동 흐름](sequence)

### 시나리오
- [시나리오](대표-시나리오-플로우)

### 팀
- [전체 구성도](organization-chart)
