# Hub MQTT 스키마

> 이 문서는 Hub 팀이 작성합니다. 비어있는 항목을 채워주세요.

---

## 목차

- [개요](#개요)
- [REQUEST](#request)
- [RESPONSE](#response)
- [NEURAL_TREE 구현 명세](#neural_tree-ai-neural-tree-arduino--2026-09-19-구현-명세)
- [QoS / 기타 설정](#qos--기타-설정)
- [비고](#비고)

---

## 개요

| 항목 | 내용 | 
|------|------|
| 제공값 | `session_id` (오케스트레이션 서버에서 발급) |
| 작성 주체 | Hub 팀 (신승훈 책임) |
| 최종 수정일 | 2026-07-19 |

### 토픽 목록

| 구분 | Topic | 방향 | 설명 |
|------|-------|------|------|
| REQUEST | `diorama/{device}/request` | 서버 → Hub | Hub 제어 명령 전송 |
| RESPONSE | `diorama/{device}/response` | Hub → 서버 | Hub 상태 및 처리 결과 수신 |
| STATUS | `diorama/{device}/status` | Hub → 서버 | Hub 실시간 상태 (retained) |
| RESPONSE | `diorama/{device}/event` | Hub → 서버 | 시나리오 완료 및 이벤트 알림 |

> **토픽 prefix (2026-09-19):** `physicalai/hub/*` → `diorama/{device}/*` 로 통일. `{device}` 는 요청 `target` 에서 서버가 정한다:
> `NEURAL_TREE`→`ainueraltree`, `DRONE`→`dronestation`, `FACTORY`→`smartfactory`, `HYDROGEN`→`hydrogen`, `CAR1~4`→`autonomouscar/car1~4`,
> 그 외는 소문자 영숫자. 서버는 `diorama/#` 를 구독해 `…/response` 만 처리한다. 브로커 ACL: `oc`·`hub` 계정 `diorama/#` 읽기/쓰기.
---

## REQUEST

### Topic: diorama/{device}/request

#### Payload

```json
{
  "session_id": "SESSION-20260719-0001",
  "scenario_id": "SCN-001",
  "command": "START_SCENARIO",
  "target": "DRONE",
  "payload": {
    "from": "P1",
    "to": "P2"
  },
  "timestamp": "2026-07-19T15:30:00+09:00"
}
```

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `session_id` | string | Y | 오케스트레이션 서버 세션 ID |
| `scenario_id` | string | Y | 실행할 시나리오 ID |
| `command` | string | Y | Hub 제어 명령 |
| `target` | string | Y | 제어 대상 |
| `payload` | Object | N | 대상별 추가 데이터 |
| `timestamp` | string | Y | 명령 생성 시간 |
| | | | |

#### REQUEST 

### Topic: diorama/{device}/request
```json
{
  "session_id":"SESSION001",
  "scenario_id":"SCN001",
  "command":"MOVE",
  "target":"DRONE",
  "payload":{
      "from":"P1",
      "to":"P2"
  }
}
```

### Topic: diorama/{device}/request
```json
{
  "session_id":"SESSION001",
  "scenario_id":"SCN007",
  "command":"START_FACTORY",
  "target":"FACTORY"
}
```

### Topic: diorama/{device}/request
```json
{
  "session_id":"SESSION001",
  "scenario_id":"SCN003",
  "command":"LED_ON",
  "target":"NEURAL_TREE",
  "payload":{
      "color":"BLUE"
  }
}
```
---

## RESPONSE

### Topic: diorama/{device}/response

#### Payload

```json
{
  "session_id":"SESSION001",
  "scenario_id":"SCN001",
  "command":"MOVE",
  "target":"DRONE",
  "result":"SUCCESS",
  "message":"Drone dispatched",
  "timestamp":"2026-07-19T15:30:05+09:00"
}
```

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `session_id` | string | Y | 세션 ID |
| `scenario_id` | string | Y | 시나리오 ID |
| `command` | string | Y | 수행 명령 |
| `target` | string | Y | 대상 장치 |
| `result` | string | Y | SUCCESS/FAIL |
| `message` | String | N | 결과 메시지 |
| `timestamp` | string | Y | 처리 완료 시간 |
| | | | |

#### 예시

```json
{
  "session_id":"SESSION001",
  "scenario_id":"SCN007",
  "command":"START_FACTORY",
  "target":"FACTORY",
  "result":"SUCCESS",
  "message":"Factory production started"
}
```

---
## NEURAL_TREE (AI NEURAL TREE, Arduino) — 2026-09-19 구현 명세

> 구현: [zero1ne-26/hub](https://github.com/zero1ne-26/hub) (Python, Arduino 시리얼 ↔ MQTT 브리지). 위 REQUEST/RESPONSE 포맷을 그대로 쓰며
> `target: "NEURAL_TREE"` 인 요청만 처리한다(다른 target 은 무시). 브로커 계정 `hub` (`diorama/#` 읽기/쓰기), 서버(`oc`)도 `diorama/#` 허용.

### 명령 (`command`)

| `command` (별칭 허용) | Arduino 시리얼 | 설명 | 응답 대기 |
|---|---|---|---|
| `TREE_ON` (`ON`, `LED_ON`, `1`) | `ON` | 트리 켜기 | 2초 |
| `TREE_OFF` (`OFF`, `LED_OFF`, `0`) | `OFF` | 트리 끄기 | 2초 |
| `TREE_STATUS` (`STATUS`, `S`) | `STATUS` | 상태 조회 | 2초 |
| `TREE_TEST` (`TEST`, `T`) | `TEST` | 테스트 패턴 실행 | 15초 |

대소문자 무시. 모르는 command 는 `result: "FAIL"`, `message: "unknown command …"`. `payload` 는 현재 사용하지 않는다(무시).

### REQUEST 예시 — `diorama/ainueraltree/request`

```json
{
  "session_id": "01a0b7a9-001c-...",
  "scenario_id": "SCN-TREE",
  "command": "TREE_ON",
  "target": "NEURAL_TREE",
  "timestamp": "2026-09-19T15:30:00+09:00"
}
```

오케스트레이션 서버는 백오피스 자동화의 **Hub 액션**(command/target/scenario_id)을 이 형식으로 발행하고, 응답의
`(session_id, scenario_id, command)` 로 매칭해 단계를 종결한다 — 그러므로 **응답은 요청의 세 값을 그대로 돌려준다**.

### RESPONSE 예시 — `diorama/ainueraltree/response`

```json
{
  "session_id": "01a0b7a9-001c-...",
  "scenario_id": "SCN-TREE",
  "command": "TREE_ON",
  "target": "NEURAL_TREE",
  "result": "SUCCESS",
  "message": "TREE ON",
  "payload": { "tree": "on", "arduino": ["TREE ON"], "elapsed_ms": 312, "sent": "ON" },
  "timestamp": "2026-09-19T15:30:00+09:00"
}
```

| 필드 | 설명 |
|---|---|
| `result` | `SUCCESS` = 시리얼 전송·응답 수신 완료 / `FAIL` = 시리얼 미연결·I/O 오류·알 수 없는 command |
| `message` | Arduino 응답 줄을 ` \| ` 로 이어 붙인 것, 실패면 오류 사유 |
| `payload.tree` | 브리지가 추정한 트리 상태 `on` \| `off` \| `unknown` |
| `payload.arduino` | Arduino 원문 응답 줄 배열 |
| `payload.elapsed_ms` / `payload.sent` | 처리 시간 / 실제 보낸 시리얼 명령 |

### STATUS — `diorama/ainueraltree/status` (retained, 10초 하트비트 + 명령 처리 직후)

```json
{ "target": "NEURAL_TREE", "connection": "online", "serial": "connected", "port": "/dev/ttyACM1",
  "simulate": false, "tree": "on", "last_error": "", "timestamp": "2026-09-19T15:30:10+09:00" }
```

- `connection`: `online` / `offline` — 브리지 프로세스가 죽으면 브로커 **LWT** 가 `offline` 을 대신 발행
- `serial`: `connected` / `disconnected` — Arduino 가 빠지면 disconnected 로 바뀌고 다음 명령에서 자동 재연결 시도

---

## QoS / 기타 설정

| 항목 | 내용 |
|------|------|
| QoS | 1 (At least Once) |
| Retain | False |
| Keep Alive | 60초 |
| Payload | UTF-8 JSON |
| Maximum messgae size | 256KB 이하 |
| 재전송 | QOS1 기본 재전송 사용 |


---

## 비고

<!-- 추가 사항이 있으면 작성해주세요 -->

## SMART_FACTORY (Smart Factory, Raspberry Pi + Arduino) — 2026-09-24 구현 명세

<!-- Smart Factory MQTT Hub 구현 명세 -->

> 구현: Raspberry Pi 기반 Smart Factory Hub  
> Python 기반 MQTT 통신 및 Arduino Serial 제어를 수행한다.
>
> 오케스트레이션 서버에서 MQTT REQUEST를 수신하여 Smart Factory 이벤트를 제어하고,
> 처리 결과를 RESPONSE로 반환한다.
>
> 현재 구현 범위는 **Smart Factory 이벤트 LED ON/OFF/STATUS 제어 및 Smart Factory 운영 데이터 MQTT 전송**이다.
>
> ACEBOTT ESP32 기반 Conveyor 및 Robot Arm 제어는 후속 단계에서 추가한다.

---

## 시스템 구성

<!-- system-architecture -->

```text
Orchestration Server
        │
        │ MQTT
        ▼
   MQTT Broker
 jscouple.site:1883
        │
        ▼
Smart Factory Raspberry Pi
   smartfactory.py
        │
        ├── MQTT RESPONSE
        ├── MQTT STATUS
        ├── MQTT TELEMETRY
        │
        └── USB Serial
                │
                ▼
             Arduino
                │
        ┌───────┴───────┐
        │               │
     D6 RED           D7 GREEN
     READY            OPERATING
```

---

## MQTT Topic

<!-- mqtt-topic -->

| 구분 | Topic | 방향 | QoS | Retain |
|---|---|---|---:|---|
| REQUEST | `diorama/smartfactory/request` | Orchestration → Hub | 1 | False |
| RESPONSE | `diorama/smartfactory/response` | Hub → Orchestration | 1 | False |
| STATUS | `diorama/smartfactory/status` | Hub → Orchestration | 1 | True |
| TELEMETRY | `diorama/smartfactory/telemetry` | Hub → Orchestration | 1 | False |

---

## Command

<!-- command -->

| Command | 별칭 | Arduino Serial | 기능 |
|---|---|---|---|
| `FACTORY_ON` | `ON`, `LED_ON`, `1` | `LED_ON` | Smart Factory 이벤트 시작 |
| `FACTORY_OFF` | `OFF`, `LED_OFF`, `0` | `LED_OFF` | Smart Factory 이벤트 종료 |
| `FACTORY_STATUS` | `STATUS`, `S` | `STATUS` | Smart Factory 상태 조회 |

명령은 대소문자를 구분하지 않는다.

---

## REQUEST

<!-- request -->

### Topic

`diorama/smartfactory/request`

### FACTORY_ON

```json
{
  "session_id": "SESSION-001",
  "scenario_id": "SCN-SMART-FACTORY",
  "command": "FACTORY_ON",
  "target": "SMART_FACTORY",
  "timestamp": "2026-09-24T18:00:00+09:00"
}
```

### FACTORY_OFF

```json
{
  "session_id": "SESSION-002",
  "scenario_id": "SCN-SMART-FACTORY",
  "command": "FACTORY_OFF",
  "target": "SMART_FACTORY",
  "timestamp": "2026-09-24T18:01:00+09:00"
}
```

### FACTORY_STATUS

```json
{
  "session_id": "SESSION-003",
  "scenario_id": "SCN-SMART-FACTORY",
  "command": "FACTORY_STATUS",
  "target": "SMART_FACTORY",
  "timestamp": "2026-09-24T18:02:00+09:00"
}
```

---

## RESPONSE

<!-- response -->

### Topic

`diorama/smartfactory/response`

### FACTORY_ON 성공

```json
{
  "session_id": "SESSION-001",
  "scenario_id": "SCN-SMART-FACTORY",
  "command": "FACTORY_ON",
  "target": "SMART_FACTORY",
  "result": "SUCCESS",
  "message": "FACTORY ON",
  "payload": {
    "factory": "on",
    "led": "green",
    "arduino": [
      "OK:LED_ON"
    ],
    "elapsed_ms": 285,
    "sent": "LED_ON"
  },
  "timestamp": "2026-09-24T18:00:01+09:00"
}
```

### FACTORY_OFF 성공

```json
{
  "session_id": "SESSION-002",
  "scenario_id": "SCN-SMART-FACTORY",
  "command": "FACTORY_OFF",
  "target": "SMART_FACTORY",
  "result": "SUCCESS",
  "message": "FACTORY OFF",
  "payload": {
    "factory": "off",
    "led": "red",
    "arduino": [
      "OK:LED_OFF"
    ],
    "elapsed_ms": 291,
    "sent": "LED_OFF"
  },
  "timestamp": "2026-09-24T18:01:01+09:00"
}
```

---

## STATUS

<!-- status -->

### Topic

`diorama/smartfactory/status`

STATUS는 **10초 주기 Heartbeat**로 발행하며 Retain한다.

명령 처리 직후에도 STATUS를 즉시 갱신한다.

```json
{
  "target": "SMART_FACTORY",
  "connection": "online",
  "serial": "connected",
  "port": "/dev/ttyACM0",
  "simulate": false,
  "factory": "on",
  "led": "green",
  "last_error": "",
  "timestamp": "2026-09-24T18:00:10+09:00"
}
```

---

## TELEMETRY

<!-- telemetry -->

### Topic

`diorama/smartfactory/telemetry`

Smart Factory Hub는 공장 운영 정보를 **3초 주기**로 발행한다.

TELEMETRY는 Retain하지 않는다.

```json
{
  "target": "SMART_FACTORY",
  "factory_status": "OPERATING",
  "conveyor": {
    "status": "RUNNING",
    "speed_mps": 0.52
  },
  "robot_arm": {
    "status": "ASSEMBLING",
    "operation_count": 324
  },
  "production": {
    "model": "IONIQ 5",
    "progress": 68,
    "target": 100,
    "completed": 82
  },
  "quality": {
    "inspection": "PASS",
    "score": 98.7
  },
  "environment": {
    "temperature": 24.6,
    "humidity": 47.3
  },
  "energy": {
    "power_kw": 11.8,
    "carbon_kg": 3.21
  },
  "timestamp": "2026-09-24T18:00:03+09:00"
}
```

---

## LED 상태

<!-- led-status -->

| Smart Factory 상태 | D6 RED | D7 GREEN | 의미 |
|---|---|---|---|
| `READY` | ON | OFF | 이벤트 대기 / 정지 |
| `OPERATING` | OFF | ON | 이벤트 실행 중 |

### FACTORY_ON

```text
FACTORY_ON
    ↓
Raspberry Pi
    ↓
Arduino : LED_ON
    ↓
D6 RED   OFF
D7 GREEN ON
    ↓
factory = on
```

### FACTORY_OFF

```text
FACTORY_OFF
    ↓
Raspberry Pi
    ↓
Arduino : LED_OFF
    ↓
D6 RED   ON
D7 GREEN OFF
    ↓
factory = off
```

---

## Arduino Serial Protocol

<!-- arduino-serial -->

| Raspberry Pi → Arduino | Arduino → Raspberry Pi | 의미 |
|---|---|---|
| `LED_ON` | `OK:LED_ON` | GREEN ON / RED OFF |
| `LED_OFF` | `OK:LED_OFF` | GREEN OFF / RED ON |
| `STATUS` | `STATUS:ON` | 이벤트 실행 중 |
| `STATUS` | `STATUS:OFF` | 이벤트 정지 |

Serial 설정:

| 항목 | 값 |
|---|---|
| Port | `/dev/ttyACM0` |
| Baud Rate | `9600` |
| Serial Timeout | `0.2초` |
| Response Timeout | `2초` |

---

## 전체 제어 흐름

<!-- control-flow -->

```text
Orchestration Server
        │
        │ FACTORY_ON
        ▼
diorama/smartfactory/request
        │
        ▼
Smart Factory Raspberry Pi
        │
        │ LED_ON
        ▼
Arduino
        │
        ├── RED OFF
        └── GREEN ON
        │
        │ OK:LED_ON
        ▼
Smart Factory Raspberry Pi
        │
        ├── RESPONSE
        │     └─ diorama/smartfactory/response
        │
        ├── STATUS
        │     └─ diorama/smartfactory/status
        │
        └── TELEMETRY
              └─ diorama/smartfactory/telemetry
```

---

## MQTT 설정

<!-- mqtt-setting -->

| 항목 | 값 |
|---|---|
| Broker | `jscouple.site` |
| Port | `1883` |
| Account | `oc` |
| REQUEST QoS | `1` |
| RESPONSE QoS | `1` |
| STATUS QoS | `1` |
| TELEMETRY QoS | `1` |
| REQUEST Retain | `False` |
| RESPONSE Retain | `False` |
| STATUS Retain | `True` |
| TELEMETRY Retain | `False` |
| Keep Alive | `60초` |
| STATUS Heartbeat | `10초` |
| TELEMETRY Interval | `3초` |
| Payload | UTF-8 JSON |

---

## MQTT LWT

<!-- mqtt-lwt -->

Smart Factory Hub가 정상 동작하는 경우:

```text
connection = online
```

Hub 프로세스가 비정상 종료되거나 MQTT 연결이 끊기면 LWT를 통해:

```text
connection = offline
```

상태를 `diorama/smartfactory/status`에 Retain한다.

---

## 현재 구현 범위

<!-- current-scope -->

- MQTT REQUEST 수신
- `target: SMART_FACTORY` 필터링
- `FACTORY_ON`
- `FACTORY_OFF`
- `FACTORY_STATUS`
- Arduino USB Serial 연결
- Arduino Serial 자동 재연결
- D6 RED / D7 GREEN LED 제어
- Arduino 응답 확인
- MQTT RESPONSE 발행
- MQTT STATUS 발행
- STATUS 10초 Heartbeat
- MQTT LWT
- Smart Factory 운영 데이터 생성
- TELEMETRY 3초 주기 발행
- Raspberry Pi Terminal 로그

---

## 후속 구현

<!-- next-step -->

후속 단계에서는 ACEBOTT ESP32를 Smart Factory Raspberry Pi Hub에 추가한다.

```text
Smart Factory Raspberry Pi
        │
        ├── Arduino
        │      └── Event LED
        │
        └── ACEBOTT ESP32
               ├── Conveyor
               └── Robot Arm
```

최종 Smart Factory 시나리오는 다음과 같이 확장한다.

```text
FACTORY_ON
    ↓
GREEN LED ON
    ↓
Conveyor START
    ↓
Robot Arm PICK
    ↓
Robot Arm PLACE
    ↓
Conveyor MOVE
    ↓
Quality Inspection
    ↓
Production Complete
    ↓
Conveyor STOP
    ↓
FACTORY_OFF
    ↓
GREEN LED OFF
    ↓
RED LED ON
    ↓
RESPONSE SUCCESS
```
