---
marp: true
theme: default
paginate: true
size: 16:9
header: '2026-zerone — Physical AI Exhibition'
footer: '엔지니어 대상 시스템 설계 리뷰 · 2026-05'
style: |
  section { font-size: 22px; padding: 40px 60px; }
  h1 { color: #1a365d; }
  h2 { color: #2c5282; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px; }
  h3 { color: #2b6cb0; }
  code { font-size: 0.85em; }
  pre { font-size: 16px; line-height: 1.35; }
  table { font-size: 18px; }
  th { background: #edf2f7; }
  blockquote { border-left: 4px solid #3182ce; color: #2d3748; }
  .small { font-size: 18px; }
  .tiny { font-size: 16px; }
  section.lead { text-align: center; }
  section.lead h1 { font-size: 56px; }
  .term { color: #2b6cb0; font-weight: bold; }
---

<!-- _class: lead -->

# Physical AI Exhibition
## 2026-zerone — 시스템 구조 / 데이터 흐름

엔지니어 대상 · 컴포넌트 책임과 메시지 경로 중심

작성: 2026-05 · 기반 문서: `SYSTEM_DESIGN.md` 외 6종

---

## Agenda (발표 순서)

1. **시스템 구조** — 5개 기능 영역, 오픈소스 매핑, 자체 개발 범위, 상위 아키텍처
2. **이벤트 버스 (MQTT)** — 모든 컴포넌트가 통신하는 방식, 토픽 카탈로그, 봉투, QoS
3. **비전 도메인** — CCTV → 사람 추적 → "어느 zone에 있는지" 이벤트
4. **세션 페어링** — 체험자 식별·태블릿 바인딩
5. **로봇 도메인** — 이종 로봇을 하나의 명령으로 추상화
6. **인지 도메인** — Orchestrator + MCP 도구 호출
7. **핵심 시나리오** — 입장 → 자동 인터랙션 / 명령 경로 (주 + 폴백)

---

## 자주 등장하는 용어 정리

| 약어 / 용어 | 풀이 |
|---|---|
| **MQTT** (Message Queuing Telemetry Transport) | 가벼운 발행·구독(pub/sub) 메시지 프로토콜 |
| **MCP** (Model Context Protocol) | LLM이 외부 도구를 호출하는 표준 프로토콜 |
| **HA** (Home Assistant) | 오픈소스 홈 자동화 플랫폼. 본 시스템에선 **상태 저장소 + 운영 대시보드** |
| **Frigate** | 오픈소스 CCTV NVR. 객체 탐지·MQTT 이벤트 발행 내장 |
| **LangGraph** | LLM 호출을 그래프 노드로 구성하는 Python 라이브러리 |
| **LLM** (Large Language Model) | 대규모 언어 모델. 본 시스템에선 Claude(Anthropic) |
| **재식별 (Re-ID)** | 다른 카메라에서 같은 사람을 외형으로 매칭하는 기술 |
| **ULID** (Universally Unique Lexicographically Sortable ID) | 시간 정렬 가능한 고유 ID |

---

## 1. 시스템을 5개 기능 영역으로 분리

| 영역 | 책임 | 담당 컴포넌트 |
|---|---|---|
| **Perception** (인지) | CCTV 영상 → 사람·동선·zone 이벤트 | Frigate + bridge |
| **Interaction** (상호작용) | 태블릿 UI, 사용자 상태 입력 | tablet-app + tablet-gateway |
| **Cognition** (의사결정) | LLM이 컨텍스트 보고 어떤 행동을 할지 결정 | orchestrator (LangGraph + Claude) |
| **Actuation** (실행) | 결정된 명령을 실제 로봇에게 보내고 상태 수집 | mcp-robot-adapter |
| **State** (상태 저장) | 위 4 영역의 **유일한 데이터 원본** | **Home Assistant** |

> 별도 컨텍스트 서버(Redis 등)를 두지 않습니다 — Home Assistant가 모든 상태를 보유.

---

## 1.1 추상 설계 → 채택 오픈소스 매핑

설계 문서의 추상 책임을 어떤 오픈소스(또는 자체 구현)로 채울지의 결정 결과:

| 추상 책임 | 채택 오픈소스 / 자체 구현 |
|---|---|
| 중앙 컨텍스트 서버 | **Home Assistant** (Entity 상태 + 내장 SQLite Recorder) |
| CCTV 영상 → 사람 추적 | **Frigate** + 자체 `bridge` 서비스 (재식별 보강) |
| 로봇 SDK 추상화 | **자체 구현** `mcp-robot-adapter` (SPOT SDK 래핑) |
| LLM 의사결정 엔진 | **LangGraph + Claude Agent SDK** (도구 호출은 MCP) |
| 태블릿 앱 | **자체 React Native 앱** + `mcp-tablet-gateway` |
| 운영자 대시보드 | **Home Assistant Lovelace** + Grafana(메트릭) |
| 메시지 버스 | **Mosquitto** (오픈소스 MQTT 브로커) |

---

## 1.2 상위 아키텍처 한눈에 보기

![bg right:55% 90%](architecture-diagram.svg)

- **메시지 버스 1개** — Mosquitto (MQTT 브로커)
- **상태 저장소 1개** — Home Assistant
- **자체 구현 4개 서비스** — bridge / orchestrator / mcp-robot-adapter / mcp-tablet-gateway
- **외부 시스템** — CCTV(RTSP) / SPOT(SDK) / 태블릿(WebSocket) / Anthropic API

> 모든 자체 서비스는 **MQTT를 통해서만** 서로 통신합니다 (예외 4가지는 뒤 슬라이드에서)

---

## 1.3 자체 개발 범위 (좁아진 범위)

오픈소스 채택으로 자체 개발이 필요한 부분이 5개로 줄어듭니다:

| 모듈 | 추정 코드 줄 수 | 핵심 책임 |
|---|---|---|
| `services/bridge` | ~200 | Frigate 이벤트 → 도메인 토픽, 페어링 시 OSNet 임베딩 캡처 + `session/start` 발행 |
| `services/mcp-robot-adapter` | ~1,500 | 로봇 SDK 래핑, 안전 검증, MCP 도구 노출 |
| `services/mcp-tablet-gateway` | ~500 | 태블릿 WebSocket 서버, 페어링 토큰 발급, 옵션 푸시 |
| `services/orchestrator` | ~800 | LangGraph 그래프, Claude 호출, zone 시나리오 |
| `apps/tablet` | ~3,000 | React Native UI |

> **인프라(메시지 버스 · 상태 저장 · 대시보드 · NVR · 객체 탐지)는 모두 오픈소스가 제공합니다.**

---

## 2. 이벤트 버스 — Mosquitto (MQTT)

**MQTT란?** 가벼운 발행·구독(pub/sub) 메시지 프로토콜. IoT 표준.

```
   Frigate ──┐                          ┌── orchestrator (LangGraph + Claude)
             │                          │
   bridge ───┤                          ├── home-assistant (상태 + 대시보드)
             │   ┌──────────────────┐   │
   tablet ───┼──►│   Mosquitto      │◄──┤
   gateway   │   │   MQTT 브로커     │   ├── mcp-robot-adapter
             │   └──────────────────┘   │
   robot ────┘                          └── 모니터링 (Prometheus/Grafana)
   adapter
```

**원칙**:
- 모든 도메인 이벤트는 **이 브로커 하나만 통과**합니다
- 서비스끼리 직접 HTTP/gRPC를 호출하지 않습니다 (예외: 다음 슬라이드)
- 메시지는 **휘발성** — 영속 저장이나 재처리는 본 단계에서 제공하지 않음

---

## 2.1 MQTT가 아닌 직접 통신이 허용되는 4 경우

| 출발 → 도착 | 프로토콜 | 이유 |
|---|---|---|
| orchestrator → Home Assistant | REST / WebSocket | 현재 상태 조회, 엔티티 변경 구독 |
| orchestrator → MCP 서버들 | MCP (HTTP+SSE) | LLM이 호출하는 도구의 표준 채널 |
| 태블릿 ↔ tablet-gateway | WebSocket(WSS) | 양방향 푸시·입력 (TLS 적용) |
| CCTV → Frigate | RTSP | 카메라 표준 스트리밍 프로토콜 |

> **gRPC는 SPOT SDK 내부에서만 사용**하며 우리 코드 경계에서는 노출되지 않습니다.

---

## 2.2 토픽 카탈로그 (요약)

| 도메인 | 토픽 패턴 | 주요 발행자 |
|---|---|---|
| Vision | `vision/zone/{enter,exit}`, `vision/position/update` | bridge |
| Session | `session/start` | **bridge** (페어링 카메라가 person+QR 인식 후) |
| Session | `session/end` | HA(운영자 종료) / orchestrator(timeout) |
| Robot | `robot/{id}/{state,command,ack,fault}` | mcp-robot-adapter (`command`만 HA 폴백) |
| Tablet | `tablet/{id}/{intent,show_options,show_message,ack}` | gateway / orchestrator |
| Context | `context/user/{id}/update`, `context/environmental/update` | orchestrator / HA |
| Safety | `safety/estop`, `safety/proximity` | 하드웨어 / mcp-robot-adapter |
| System | `system/heartbeat/{service}` | 모든 서비스 (10초 주기) |

> **단일 정의 위치**: `packages/topics/`. TypeScript ↔ Python 양쪽 코드를 자동 생성해서 사용합니다.

---

## 2.3 모든 메시지에 통일된 봉투 (CloudEvents 1.0)

**왜?** 발행자·시각·추적 ID 같은 메타데이터를 메시지마다 같은 형식으로 붙이기 위해.

```json
{
  "specversion": "1.0",
  "type": "vision.zone.enter",
  "source": "/services/bridge",
  "id": "01HW9XJ1A2B3...",
  "time": "2026-05-04T10:00:00.123Z",
  "subject": "session/01HW9X...",
  "traceparent": "00-0af7651916cd43dd...80319c-b7ad6b7169203331-01",
  "data": { "session_id": "...", "zone_id": "cafe", "confidence": 0.97 }
}
```

- **`id`** — ULID(시간 정렬 가능한 고유 ID). **같은 id 재수신 시 무시 → 중복 처리 방지**
- **`traceparent`** — 분산 추적 표준(W3C TraceContext). 한 사용자 액션이 여러 서비스를 거치는 흐름 추적용
- **예외**: Frigate 자체 토픽(`frigate/+`)은 봉투 없음 — bridge가 변환하면서 부착

---

## 2.4 메시지 전송 옵션 — 신뢰성과 보존

**QoS** (전송 보장 수준): 0 = 최선 노력 / 1 = 최소 1회 / 2 = 정확히 1회 (비용 큼)
**retain** = true: 브로커가 마지막 메시지를 저장 → 새로 접속한 구독자가 즉시 최신 상태 수신

| 토픽 | QoS | retain | 이유 |
|---|:-:|:-:|---|
| `vision/zone/+` | 1 | false | 누락되면 인터랙션이 시작되지 않음 |
| `robot/+/state` | 0 | **true** | 빈도 높음(1Hz), 새 구독자가 즉시 최신 위치를 알아야 함 |
| `robot/+/command` | 1 | false | 안전 명령은 최소 1회 보장 |
| `robot/+/fault` | 1 | **true** | 알림 누락 금지 + 신규 구독자도 인지 |
| `context/user/+/update` (4-segment) | 1 | **true** | 마지막 사용자 컨텍스트가 진실 |
| `context/environmental/update` (3-segment) | 1 | **true** | 와일드카드 패턴이 다르므로 별도 구독 필요 |
| `safety/estop` | **2** | **true** | 절대 누락 금지 |

> **retain=true 발행자는 비정상 종료 시 자동 발행 메시지(LWT)를 등록**해 묵은 상태가 영구 잔존하지 않게 합니다.

---

## 3. 비전 도메인 — CCTV에서 zone 이벤트까지

```
RTSP ──► Frigate ──► frigate/events ──► bridge ──► vision/zone/{enter,exit}
                                                   vision/position/update
```

**Frigate가 하는 일** (오픈소스):
- RTSP 입력 디코딩 (GPU 가속)
- YOLOv8 사람 탐지 → ByteTrack로 같은 카메라 내 추적
- zone 점유 ON/OFF 신호 발행

**우리가 만드는 bridge가 하는 일** (~200 줄):
- Frigate 이벤트 → 도메인 토픽으로 변환
- **카메라 간 같은 사람 매칭** — 외형 임베딩(OSNet) 기반 재식별
- **연속 트리거 방지** — 진입 800ms 이상 지속 시에만 발행, 이탈은 3초 유예
- **`session/end` 수신 시 SCRUB** — 세션의 임베딩 즉시 메모리에서 폐기

> Frigate의 카메라 간 재식별 기능은 약함 → bridge에서 임베딩 매칭으로 보강

---

## 4. 세션 페어링 — 체험자 식별이 시작되는 순간

**전제**: 전시장 입구에 **페어링 카메라 1대**가 항상 켜져 있고, Frigate가 person 추적 중

```
체험자가 태블릿 받기 → 태블릿이 QR 표시 → 운영자가 페어링 카메라 앞으로 안내
                            ▼
   ┌────────────────────────────────────────────────────────────────┐
   │  [Frigate]  person 감지 + QR 디코드 (zone=pairing_zone)         │
   │       ▼                                                        │
   │  [bridge]   • person bbox 영역에서 OSNet 외형 임베딩 추출         │
   │             • QR payload에서 session_id 추출                    │
   │             • registry.bind(session_id, embedding)            │
   │             • mqtt publish: session/start                      │
   │       ▼                                                        │
   │  [orchestrator]  환영 시나리오 실행 (Claude show_message)        │
   │       ▼                                                        │
   │  [tablet]   WSS 업그레이드 + Bearer 토큰 인증 → "환영합니다" 표시 │
   └────────────────────────────────────────────────────────────────┘
```

> **핵심**: `session/start`의 발행자는 **`bridge`** — 임베딩과 session_id를 가진 단 하나의 서비스이기 때문

---

## 4.1 페어링 — 단계별 책임

| 단계 | 담당 | 동작 |
|---|---|---|
| 1 | `mcp-tablet-gateway` | `POST /pair` → `session_id`(ULID) + `pairing_token`(32B) + QR 이미지 발급, 토큰 TTL 4시간 |
| 2 | 태블릿 | QR 풀스크린 + 음성 안내 "카메라를 봐주세요", 5초 카운트다운 |
| 3 | Frigate (페어링 카메라) | person 감지 + QR 디코드 → attribute로 `frigate/events` 발행 |
| 4 | `bridge` | person bbox에서 OSNet 임베딩 추출 → `session_id`에 바인딩 → `session/start` MQTT 발행 |
| 5 | `orchestrator` | `session/start` 수신 → 환영 시나리오 (Claude `show_message`) |
| 6 | 태블릿 | 토큰으로 WSS 연결 → 메시지 수신 시작 |

**실패 모드**: QR 인식 실패 60초 → 태블릿 재시작 / WSS 토큰 만료 → 401 → 재페어링

---

## 5. 로봇 도메인 — 능력 모델로 추상화

**아이디어**: 로봇마다 SDK가 다르지만, 공통적으로 "할 수 있는 능력"은 한정되어 있다 → 능력을 표준화

```yaml
capabilities:
  - locomotion: { goto, follow, stop, sit, stand }      # 이동 계열
  - expression: { gesture, look_at, sound }              # 표현 계열
  - perception: { detect_person, read_qr }               # 인식 계열
```

**어댑터 구현**:
- **SpotAdapter** — Boston Dynamics SDK(`bosdyn-client` Python). 비상정지는 SDK의 `EstopClient` 사용
- **GenericAdapter** — ROS2 Humble 기반(미정 로봇 결정 후 구현). 표준 토픽 `/cmd_vel`과 액션 서버 `move_to` 사용

**상태 보고**: 1Hz로 `robot/{robot_id}/state` 발행 (배터리, 위치, 현재 동작, 결함)

---

## 6. 인지 도메인 — Orchestrator 동작

**LangGraph 노드 체인** (각 단계가 그래프의 노드):

```
MQTT 트리거 (vision/zone/+, tablet/+/intent, context/+/+/update)
        ▼
[1. 컨텍스트 수집]   ◄── HA REST로 mood, weather, robot_pose 조회
        ▼
[2. Claude 호출]    ◄── Anthropic API + MCP 도구 노출
        ▼
[3. 안전 검증]      ◄── 가드레일 통과한 도구 호출만 디스패치
        ▼
[4. 디스패치]      ──► MCP 도구 호출 (또는 MQTT publish)
```

> **프롬프트 캐싱**: 시스템 프롬프트와 zone 시나리오는 거의 변하지 않음 → Anthropic의 prompt cache 기능으로 비용·지연 절감

---

## 6.1 MCP — LLM 도구 호출 표준

**MCP** (Model Context Protocol): LLM이 외부 함수를 호출할 때 사용하는 표준 프로토콜. 도구를 LangGraph 코드에 박지 않고 **별도 서버로 분리**하면 재사용·테스트·권한 분리가 쉬워집니다.

| MCP 서버 | 언어 | 노출 도구 |
|---|---|---|
| `mcp-robot-adapter` | Python | `robot_command(robot_id, capability, params)` |
| `mcp-tablet-gateway` | Node.js | `show_options(...)`, `show_message(...)` |
| `mcp-home-assistant` | (커뮤니티 구현) | `ha.get_state(...)`, `ha.call_service(...)` |

**전송 방식**: HTTP + SSE(Server-Sent Events, 단방향 스트리밍). 각 서버는 `:8000/mcp` 엔드포인트 노출. 인증은 토큰(bearer) 방식.

```python
response = client.messages.create(
    model="claude-opus-4-7",
    system=ZONE_PLAYBOOK_SYSTEM_PROMPT,    # prompt cache
    tools=[{"type": "mcp", "server": s} for s in
           ["robot-adapter", "tablet-gateway", "home-assistant"]],
    messages=[{"role": "user", "content": context_message}],
)
```

---

## 7. 시나리오 1 — 입장 → 자동 인터랙션

```
1. CCTV(cafe_cam_01) → Frigate
2. Frigate 발행:    frigate/events  { type:"new", camera, label:"person" }
3. bridge 변환:     vision/zone/enter { session_id:"sess_A", zone_id:"cafe" }
4. ┌─ HA: sensor.session_a_zone 갱신 (자동화)
   └─ orchestrator: 구독 콜백 시작
5. orchestrator [1. 컨텍스트 수집]: HA REST로 mood / weather / robot_pose 조회
6. orchestrator [2. Claude 호출]: Anthropic API + MCP 도구 3종 노출
7. Claude 도구 호출 결과:
     • robot_command(spot-01, "look_at", target=sess_A)
     • show_options(tablet_A, ["커피 추천", "음악 듣기"])
8. [3. 안전 검증] 통과 → [4. MCP 도구 호출] → 실제 실행
9. 1Hz robot/spot-01/state → 운영자 대시보드 + 태블릿 진행도
```

**목표**: 처음부터 끝까지 **1.5초 이내**

---

## 7.1 시나리오 2 — 명령 경로 (주 + 폴백)

```
주 경로 (LLM 정상):
  orchestrator ─► MCP 도구 호출 ─► mcp-robot-adapter (내부 entry)
                                            │
                                            ▼
                                  [우선순위 큐 + 안전 검증]
                                            │
                                            ▼
                                  SPOT SDK / ROS2 SDK

폴백 경로 (LLM 단절):
  HA 자동화 ─► mqtt:robot/+/command ─► mcp-robot-adapter (MQTT 구독자)
                                              │
                                              └──► 동일 큐로 수렴
```

> orchestrator는 `robot/+/command`를 **발행하지 않습니다** — 권한 정책(ACL)에서 쓰기 권한도 부여하지 않음. 이 토픽은 **폴백 전용**.

---

<!-- _class: lead -->

# Q & A

**참조 문서** (저장소 루트)

`SYSTEM_DESIGN.md` · `OSS_INTEGRATION.md` · `SERVICES.md` · `MQTT_SCHEMA.md`
`DEPLOYMENT.md` · `DEVELOPMENT.md` · `OPERATIONS.md`

설계 원칙 · 토픽 · 스키마 · 캘리브레이션 절차의 단일 진실 공급원
