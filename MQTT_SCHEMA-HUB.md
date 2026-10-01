# Hub MQTT 스키마

> 이 문서는 Hub 팀이 작성합니다. 비어있는 항목을 채워주세요.

---

## 목차

- [개요](#개요)
- [AI_Neural_TREE 구현 명세](#ai-neural-tree-구현-명세)
- [Smartfactory 구현 명세](#Smart Factory 구현 명세) 
- [DroneCenter 구현 명세](#drone-center-구현-명세) 
- [HydogenCenter 구현명세](#hydrogen-center-구현-명세)
- [AutonomousCenter 구현명세](#autonomous-center-구현-명세) 
- [QoS / 기타 설정](#qos--기타-설정)
- [비고](#비고)

---

## 개요

| 항목 | 내용 | 
|------|------|
| 제공값 | `session_id` (오케스트레이션 서버에서 발급) |
| 작성 주체 | Hub 팀 (신승훈 책임) |
| 최종 수정일 | 2026-09-29 |

# AI Neural TREE 구현 명세

## 1. 개요

AI Neural TREE는 Physical AI Diorama의 중앙 HUB 역할을 수행한다.

Orchestration Server로부터 MQTT 이벤트 명령을 수신하면 Raspberry Pi가 명령을 처리하고 Arduino에 Serial 명령을 전달한다.

Arduino는 AI Neural TREE의 전원 Relay와 이벤트 상태 LED를 제어한다.

### 시스템 구성

```text
Orchestration Server
        |
        | MQTT
        v
   Raspberry Pi
        |
        | USB Serial
        v
      Arduino
        |
        +-- Neural TREE Relay
        +-- RED LED
        +-- GREEN LED
```

### 이벤트 상태

| 상태 | LED | 설명 |
|---|---|---|
| `IDLE` | RED | 이벤트 대기 |
| `OPERATING` | GREEN | 이벤트 실행 중 |
| `COMPLETE` | RED | 이벤트 완료 |
| `ERROR` | RED | 오류 발생 |

---

## 2. 이벤트 명령(Command)

| Command | 설명 |
|---|---|
| `START_SCENARIO` | AI Neural TREE 이벤트 시작 |
| `STOP_SCENARIO` | AI Neural TREE 이벤트 종료 |
| `LED_ON` | AI Neural TREE 전원 ON |
| `LED_OFF` | AI Neural TREE 전원 OFF |
| `STATUS_REQUEST` | 현재 상태 요청 |

---

## 3. 토픽 목록

| Topic | 방향 | 설명 |
|---|---|---|
| `diorama/ainueraltree/request` | Orchestration → AI Neural HUB | 이벤트/제어 명령 |
| `diorama/ainueraltree/response` | AI Neural HUB → Orchestration | 명령 처리 결과 |
| `diorama/ainueraltree/status` | AI Neural HUB → Orchestration | 실시간 상태 정보 |

### 전체 Subscribe

```text
diorama/ainueraltree/#
```

> `ainueraltree` Topic 명칭은 현재 구현 시스템과의 호환성을 위해 그대로 사용한다.

---

## 4. REQUEST

### Topic

```text
diorama/ainueraltree/request
```

### Payload 예시

```json
{
  "session_id": "SESSION-20260929-0001",
  "scenario_id": "SCN-HUB-001",
  "command": "START_SCENARIO",
  "target": "AI_NEURAL_TREE",
  "payload": {},
  "timestamp": "2026-09-29T08:00:00+09:00"
}
```

### REQUEST 필드 정의

| 필드 | 타입 | 필수 | 설명 | 예시 |
|---|---|---|---|---|
| `session_id` | string | Y | Orchestration 실행 세션 고유 ID | `SESSION-20260929-0001` |
| `scenario_id` | string | Y | 실행 시나리오 고유 ID | `SCN-HUB-001` |
| `command` | string | Y | 실행 요청 명령 | `START_SCENARIO` |
| `target` | string | Y | 명령 수행 대상 | `AI_NEURAL_TREE` |
| `payload` | object | Y | 명령 수행에 필요한 추가 데이터 | `{}` |
| `timestamp` | string | Y | 명령 생성 시간(ISO 8601) | `2026-09-29T08:00:00+09:00` |

### AI Neural TREE Payload 정의

AI Neural TREE의 기본 이벤트는 추가 Parameter가 필요하지 않으므로 빈 Object를 사용한다.

```json
{
  "payload": {}
}
```

---

## 5. RESPONSE

### Topic

```text
diorama/ainueraltree/response
```

### Payload 예시

```json
{
  "session_id": "SESSION-20260929-0001",
  "scenario_id": "SCN-HUB-001",
  "command": "START_SCENARIO",
  "target": "AI_NEURAL_TREE",
  "result": "SUCCESS",
  "message": "AI Neural Tree activated",
  "payload": {
    "tree_power": "ON",
    "event_led": "GREEN"
  },
  "timestamp": "2026-09-29T08:00:01+09:00"
}
```

### RESPONSE 필드 정의

| 필드 | 타입 | 필수 | 설명 |
|---|---|---|---|
| `session_id` | string | Y | REQUEST와 동일한 Session ID |
| `scenario_id` | string | Y | REQUEST와 동일한 Scenario ID |
| `command` | string | Y | 처리한 Command |
| `target` | string | Y | 명령을 수행한 Device |
| `result` | string | Y | 명령 처리 결과 |
| `message` | string | Y | 명령 처리 결과 설명 |
| `payload` | object | N | AI Neural TREE 처리 결과 |
| `timestamp` | string | Y | RESPONSE 생성 시간 |

### RESPONSE Payload 정의

| 필드 | 타입 | 설명 |
|---|---|---|
| `tree_power` | string | Neural TREE 전원 상태 `ON/OFF` |
| `event_led` | string | 이벤트 LED 상태 `RED/GREEN` |

### Result 정의

| Result | 설명 |
|---|---|
| `SUCCESS` | 정상 처리 |
| `FAILED` | 처리 실패 |
| `BUSY` | 다른 이벤트 수행 중 |
| `INVALID_COMMAND` | 지원하지 않는 Command |
| `DEVICE_ERROR` | Arduino 또는 Relay 제어 오류 |

---

## 6. 오케스트레이션 송신 정보

### Topic

```text
diorama/ainueraltree/status
```

| 필드 | 타입 | 데이터 출처 | 설명 |
|---|---|---|---|
| `device` | string | System | `AI_NEURAL_TREE` |
| `status` | string | System | `IDLE`, `OPERATING`, `COMPLETE`, `ERROR` |
| `tree_power` | string | Arduino | Neural TREE 전원 상태 |
| `relay_status` | string | Arduino | Relay 상태 |
| `event_led` | string | Arduino | `RED/GREEN` |
| `scenario_id` | string | System | 현재 Scenario ID |
| `event_active` | boolean | System | 이벤트 실행 여부 |
| `connection` | string | System | Arduino 연결 상태 |
| `uptime` | number | System | 프로그램 동작 시간(sec) |
| `timestamp` | string | System | 데이터 생성 시간 |

### STATUS Payload 예시

```json
{
  "device": "AI_NEURAL_TREE",
  "status": "OPERATING",
  "tree_power": "ON",
  "relay_status": "ON",
  "event_led": "GREEN",
  "scenario_id": "SCN-HUB-001",
  "event_active": true,
  "connection": "CONNECTED",
  "uptime": 3820,
  "timestamp": "2026-09-29T08:00:05+09:00"
}
```

---

## 7. QoS / 기타 설정

| 항목 | 설정 |
|---|---|
| REQUEST QoS | `1` |
| RESPONSE QoS | `1` |
| STATUS QoS | `1` |
| REQUEST Retain | `false` |
| RESPONSE Retain | `false` |
| STATUS Retain | `true` |
| Payload | JSON |
| Encoding | UTF-8 |
| Raspberry Pi ↔ Arduino | USB Serial |

# Smart Factory 구현 명세

## 1. 개요

Smart Factory 디오라마는 Physical AI Orchestration Server로부터 MQTT 명령을 수신하여 생산 이벤트를 실행한다.

Raspberry Pi가 Smart Factory의 중앙 제어 Hub 역할을 수행하며 다음 장치를 통합 제어한다.

- LED Arduino
- 대형 Conveyor Arduino + Relay
- ACEBOTT ESP32
- 소형 Conveyor
- Robot Arm

생산 이벤트가 시작되면 이벤트 표시 LED가 GREEN으로 변경되고, 대형 Conveyor와 ESP32 기반 소형 Conveyor 및 Robot Arm이 순차적으로 동작한다.

Robot Arm 동작이 완료되면 모든 물리 장치를 정지한 후 LED를 RED 상태로 복귀한다.

---

## 2. 시스템 구성

```text
Physical AI Orchestration Server
            │
            │ MQTT
            ▼
      Raspberry Pi
  Smart Factory Controller
            │
            ├── LED Arduino
            │     ├── RED LED
            │     └── GREEN LED
            │
            ├── Large Conveyor Arduino
            │     └── Relay
            │           └── Large Conveyor
            │
            └── ACEBOTT ESP32
                  ├── Small Conveyor
                  └── Robot Arm
```

Raspberry Pi에서 실행되는 Smart Factory 제어 프로그램:

```text
/home/zer01ne/smartfactory_control.py
```

---

## 3. MQTT Broker

| 항목 | 값 |
|---|---|
| Broker | `jscouple.site` |
| Port | `1883` |
| Protocol | MQTT |
| QoS | `1` |
| Authentication | ID / Password 인증 |

---

## 4. MQTT Topic

| 구분 | Topic | 방향 | Retain | 설명 |
|---|---|---|---|---|
| REQUEST | `diorama/smartfactory/request` | Orchestration → Smart Factory | No | 제어 명령 수신 |
| RESPONSE | `diorama/smartfactory/response` | Smart Factory → Orchestration | No | 명령 처리 결과 |
| STATUS | `diorama/smartfactory/status` | Smart Factory → Orchestration | Yes | 현재 시스템 상태 |
| TELEMETRY | `diorama/smartfactory/telemetry` | Smart Factory → Orchestration | No | Smart Factory 운영 정보 |

---

## 5. Command

Smart Factory의 공식 제어 Command는 다음과 같다.

| Command | 설명 |
|---|---|
| `START_SCENARIO` | 생산 이벤트 시작 |
| `STOP_SCENARIO` | 생산 이벤트 중지 |
| `STATUS_REQUEST` | 현재 생산 및 장치 상태 요청 |
| `LED_ON` | Smart Factory 이벤트 LED GREEN ON |
| `LED_OFF` | Smart Factory 이벤트 LED GREEN OFF / RED ON |

`LED_ON`, `LED_OFF` 명령은 Robot Arm 및 Conveyor를 동작시키지 않고 LED만 독립적으로 제어한다.

---

## 6. REQUEST

### Topic

```text
diorama/smartfactory/request
```

### Payload

```json
{
  "session_id": "SESSION-20261001-0001",
  "scenario_id": "SCN-SF-001",
  "command": "START_SCENARIO",
  "target": "SMART_FACTORY",
  "payload": {},
  "timestamp": "2026-10-01T17:00:00+09:00"
}
```

### REQUEST 필드 정의

| 필드 | 타입 | 필수 | 설명 |
|---|---|---|---|
| `session_id` | string | Y | Orchestration Server의 실행 세션 식별자 |
| `scenario_id` | string | Y | 실행 시나리오 식별자 |
| `command` | string | Y | Smart Factory 제어 명령 |
| `target` | string | Y | 제어 대상. `SMART_FACTORY` |
| `payload` | object | Y | Command별 추가 전달 데이터 |
| `timestamp` | string | Y | 요청 생성 시각. ISO 8601 형식 |

`scenario_id`는 Orchestration Server에서 생성한 UUID 또는 시스템에서 정의한 고유 시나리오 ID를 사용할 수 있다.

예:

```text
SCN-SF-001
```

또는:

```text
550e8400-e29b-41d4-a716-446655440000
```

---

## 7. START_SCENARIO

생산 이벤트 전체를 실행한다.

### REQUEST

```json
{
  "session_id": "SESSION-20261001-0001",
  "scenario_id": "SCN-SF-001",
  "command": "START_SCENARIO",
  "target": "SMART_FACTORY",
  "payload": {},
  "timestamp": "2026-10-01T17:00:00+09:00"
}
```

### 동작 순서

```text
START_SCENARIO
      │
      ▼
LED GREEN ON
      │
      ▼
Large Conveyor ON
      │
      ▼
ESP32 START_EVENT
      │
      ▼
Small Conveyor 왕복 동작
      │
      ▼
Robot Arm 1차 동작
      │
      ▼
Robot Arm 2차 동작
      │
      ▼
Robot Arm HOME
      │
      ▼
ESP32 EVENT_COMPLETE
      │
      ▼
Robot Arm 안정화 대기
      │
      ▼
Large Conveyor OFF
      │
      ▼
물리 장치 동작 완료
      │
      ▼
LED GREEN OFF
LED RED ON
      │
      ▼
STATUS COMPLETE
      │
      ▼
RESPONSE SUCCESS
```

---

## 8. STOP_SCENARIO

실행 중인 Smart Factory 생산 이벤트의 종료를 요청한다.

### REQUEST

```json
{
  "session_id": "SESSION-20261001-0002",
  "scenario_id": "SCN-SF-001",
  "command": "STOP_SCENARIO",
  "target": "SMART_FACTORY",
  "payload": {},
  "timestamp": "2026-10-01T17:01:00+09:00"
}
```

### 동작

```text
Large Conveyor OFF
ESP32 STOP_EVENT
LED GREEN OFF
LED RED ON
Factory State → READY
```

---

## 9. STATUS_REQUEST

현재 Smart Factory 상태를 요청한다.

### REQUEST

```json
{
  "session_id": "SESSION-20261001-0003",
  "scenario_id": "SCN-SF-001",
  "command": "STATUS_REQUEST",
  "target": "SMART_FACTORY",
  "payload": {},
  "timestamp": "2026-10-01T17:02:00+09:00"
}
```

요청을 수신하면 현재 상태를 `STATUS` Topic과 `RESPONSE` Topic으로 전송한다.

---

## 10. LED_ON

Smart Factory의 이벤트 LED만 독립적으로 GREEN 상태로 변경한다.

Robot Arm과 Conveyor는 동작하지 않는다.

### REQUEST

```json
{
  "session_id": "SESSION-20261001-0004",
  "scenario_id": "SCN-SF-LED-001",
  "command": "LED_ON",
  "target": "SMART_FACTORY",
  "payload": {},
  "timestamp": "2026-10-01T17:03:00+09:00"
}
```

### 동작

```text
RED LED OFF
GREEN LED ON
```

---

## 11. LED_OFF

Smart Factory 이벤트 LED를 평상시 상태로 복귀시킨다.

Robot Arm과 Conveyor에는 영향을 주지 않는다.

### REQUEST

```json
{
  "session_id": "SESSION-20261001-0005",
  "scenario_id": "SCN-SF-LED-001",
  "command": "LED_OFF",
  "target": "SMART_FACTORY",
  "payload": {},
  "timestamp": "2026-10-01T17:04:00+09:00"
}
```

### 동작

```text
GREEN LED OFF
RED LED ON
```

---

## 12. RESPONSE

### Topic

```text
diorama/smartfactory/response
```

Smart Factory는 명령 수행 결과를 RESPONSE Topic으로 전송한다.

### SUCCESS 예시

```json
{
  "session_id": "SESSION-20261001-0001",
  "scenario_id": "SCN-SF-001",
  "command": "START_SCENARIO",
  "target": "SMART_FACTORY",
  "result": "SUCCESS",
  "message": "SMART FACTORY EVENT COMPLETE",
  "payload": {
    "factory": "READY",
    "event_running": false,
    "event_step": "COMPLETE",
    "event_progress": 100,
    "led": "RED",
    "large_conveyor": "STOPPED",
    "small_conveyor": "STOPPED",
    "robot_arm": "IDLE",
    "robot_run_count": 2
  },
  "timestamp": "2026-10-01T17:05:00+09:00"
}
```

### RESPONSE 필드 정의

| 필드 | 타입 | 설명 |
|---|---|---|
| `session_id` | string | REQUEST의 Session ID |
| `scenario_id` | string | REQUEST의 Scenario ID |
| `command` | string | 수행한 Command |
| `target` | string | `SMART_FACTORY` |
| `result` | string | 명령 처리 결과 `SUCCESS` / `FAIL` |
| `message` | string | 명령 처리 결과 메시지 |
| `payload` | object | 명령 처리 후 Smart Factory 상태 |
| `timestamp` | string | 응답 생성 시각 |

---

## 13. STATUS

### Topic

```text
diorama/smartfactory/status
```

STATUS는 Smart Factory의 현재 제어 상태와 장치 연결 상태를 전달한다.

STATUS 메시지는 Retained Message로 발행하며 기본 발행 주기는 10초이다. 주요 상태 변경 시에도 발행한다.

### STATUS 예시

```json
{
  "target": "SMART_FACTORY",
  "connection": "ONLINE",
  "factory": "OPERATING",
  "event_running": true,
  "event_step": "ROBOT_ARM_RUN_1",
  "event_progress": 40,
  "led": {
    "state": "GREEN",
    "connection": "ONLINE"
  },
  "large_conveyor": {
    "state": "RUNNING",
    "connection": "ONLINE"
  },
  "small_conveyor": {
    "state": "RUNNING"
  },
  "robot_arm": {
    "state": "RUN_1",
    "run_count": 0
  },
  "esp32": {
    "connection": "ONLINE"
  },
  "production_completed": 18,
  "last_error": "",
  "timestamp": "2026-10-01T17:00:10+09:00"
}
```

### STATUS 주요 필드

| 필드 | 값 예시 | 설명 |
|---|---|---|
| `connection` | `ONLINE` | Smart Factory Hub 상태 |
| `factory` | `READY`, `OPERATING`, `ERROR` | 공장 제어 상태 |
| `event_running` | `true`, `false` | 이벤트 실행 여부 |
| `event_step` | `READY`, `ROBOT_ARM_RUN_1`, `COMPLETE` | 현재 이벤트 단계 |
| `event_progress` | `0~100` | 이벤트 진행률 |
| `led.state` | `RED`, `GREEN` | 이벤트 LED 상태 |
| `large_conveyor.state` | `RUNNING`, `STOPPED` | 대형 Conveyor 상태 |
| `small_conveyor.state` | `RUNNING`, `STOPPED` | 소형 Conveyor 상태 |
| `robot_arm.state` | `IDLE`, `RUN_1`, `RUN_2`, `RETURN_HOME` | Robot Arm 상태 |
| `robot_arm.run_count` | `0~2` | Robot Arm 완료 횟수 |
| `last_error` | string | 마지막 오류 정보 |

---

## 14. TELEMETRY

### Topic

```text
diorama/smartfactory/telemetry
```

Smart Factory의 생산 및 운영 정보를 Orchestration Server로 전송한다.

기본 전송 주기는 3초이다.

### TELEMETRY 예시

```json
{
  "target": "SMART_FACTORY",
  "factory": {
    "status": "RUNNING"
  },
  "production": {
    "progress_percent": 72,
    "completed": 18,
    "target": 25
  },
  "robot_arm": {
    "status": "ASSEMBLING"
  },
  "conveyor": {
    "status": "RUNNING",
    "speed_percent": 65
  },
  "quality": {
    "result": "PASS",
    "defect_rate_percent": 1.2
  },
  "energy": {
    "power_kw": 2.4
  },
  "environment": {
    "temperature_c": 25.3
  },
  "devices": {
    "led_arduino": "ONLINE",
    "large_conveyor": "ONLINE",
    "acebott_esp32": "ONLINE"
  },
  "event": {
    "running": true,
    "step": "ROBOT_ARM_RUN_1",
    "progress": 40
  },
  "timestamp": "2026-10-01T17:00:12+09:00"
}
```

---

## 15. Smart Factory 송신 데이터

| 구분 | 데이터 | 예시 | 설명 |
|---|---|---|---|
| 공장 | 가동 상태 | `RUNNING` | Smart Factory 가동 상태 |
| 생산 | 생산 진행률 | `72 %` | 생산 이벤트 진행 정보 |
| 생산 | 생산 수량 | `18 / 25` | 완료 수량 / 목표 수량 |
| Robot Arm | 상태 | `ASSEMBLING` | Robot Arm 작업 상태 |
| Conveyor | 상태 | `RUNNING` | Conveyor 동작 상태 |
| Conveyor | 속도 | `65 %` | Conveyor 운영 속도 |
| 품질 | 검사 결과 | `PASS` | 품질검사 결과 |
| 품질 | 불량률 | `1.2 %` | 생산 품질 운영 정보 |
| 에너지 | 전력 사용량 | `2.4 kW` | 공장 전력 사용 정보 |
| 환경 | 공장 온도 | `25.3 °C` | 공장 환경 온도 |
| 장치 | LED Arduino | `ONLINE` | LED Controller 연결 상태 |
| 장치 | Large Conveyor | `ONLINE` | 대형 Conveyor Controller 연결 상태 |
| 장치 | ACEBOTT ESP32 | `ONLINE` | Robot Arm Controller 연결 상태 |
| 이벤트 | 실행 상태 | `true` | 현재 이벤트 실행 여부 |
| 이벤트 | 이벤트 단계 | `ROBOT_ARM_RUN_1` | 현재 시나리오 실행 단계 |
| 이벤트 | 진행률 | `40` | 현재 시나리오 진행률 |

---

## 16. EVENT STEP

| Event Step | Progress | 설명 |
|---|---:|---|
| `READY` | 0 | 이벤트 대기 |
| `EVENT_START` | 5 | 이벤트 시작 |
| `LED_GREEN` | 10 | GREEN LED 활성화 |
| `LARGE_CONVEYOR_RUNNING` | 15 | 대형 Conveyor 동작 |
| `ESP32_COMMAND_RECEIVED` | 22 | ESP32 이벤트 명령 수신 |
| `ESP32_EVENT_RUNNING` | 25 | ESP32 이벤트 시작 |
| `SMALL_CONVEYOR_RUNNING` | 30 | 소형 Conveyor 동작 |
| `ROBOT_ARM_RUN_1` | 40 | Robot Arm 1차 작업 |
| `ROBOT_RUN_1_COMPLETE` | 55 | Robot Arm 1차 작업 완료 |
| `ROBOT_ARM_RUN_2` | 65 | Robot Arm 2차 작업 |
| `ROBOT_RUN_2_COMPLETE` | 85 | Robot Arm 2차 작업 완료 |
| `FINAL_HOME` | 90 | Robot Arm 원위치 복귀 |
| `ESP32_COMPLETE` | 95 | ESP32 이벤트 완료 |
| `ROBOT_COMPLETE_WAIT` | 96 | Robot Arm 안정화 |
| `LARGE_CONVEYOR_STOPPED` | 98 | 대형 Conveyor 종료 |
| `COMPLETE` | 100 | 전체 생산 이벤트 완료 |
| `ERROR` | - | 이벤트 오류 |

---

## 17. Raspberry Pi - Arduino / ESP32 연결

Smart Factory는 USB Serial 연결을 사용한다.

장치 번호가 재부팅 시 변경되는 문제를 방지하기 위해 `/dev/ttyUSB0` 방식 대신 `/dev/serial/by-path/` 경로를 사용한다.

| 장치 | 물리 USB | Serial 설정 |
|---|---|---|
| ACEBOTT ESP32 | USB 1.1 | `115200 bps` |
| LED Arduino | USB 1.2 | `9600 bps` |
| Large Conveyor Arduino | USB 1.3 | `9600 bps` |

### ACEBOTT ESP32

```text
/dev/serial/by-path/platform-fd500000.pcie-pci-0000:01:00.0-usb-0:1.1:1.0-port0
```

### LED Arduino

```text
/dev/serial/by-path/platform-fd500000.pcie-pci-0000:01:00.0-usb-0:1.2:1.0
```

### Large Conveyor Arduino

```text
/dev/serial/by-path/platform-fd500000.pcie-pci-0000:01:00.0-usb-0:1.3:1.0-port0
```

---

## 18. LED 동작

| 상태 | RED | GREEN |
|---|---|---|
| 평상시 | ON | OFF |
| 이벤트 실행 | OFF | ON |
| 이벤트 완료 | ON | OFF |

Arduino Pin:

```text
D6 = RED
D7 = GREEN
```

---

## 19. ESP32 제어 Command

Raspberry Pi와 ACEBOTT ESP32 사이에서는 USB Serial Command를 사용한다.

| Command | 설명 |
|---|---|
| `START_EVENT` | Smart Factory Robot/Conveyor 이벤트 시작 |
| `STOP_EVENT` | 이벤트 종료 요청 |
| `STATUS` | ESP32 상태 요청 |
| `PING` | ESP32 통신 확인 |

ESP32는 전체 생산 동작 완료 후 다음 메시지를 Raspberry Pi로 전송한다.

```text
EVENT_COMPLETE
```

Raspberry Pi는 `EVENT_COMPLETE`를 수신한 후 Robot Arm의 최종 동작 안정화 시간을 확보하고 대형 Conveyor와 LED를 순차적으로 종료한다.

---

## 20. 자동 실행

Smart Factory Controller는 Raspberry Pi 부팅 시 systemd를 통해 자동 실행한다.

Service:

```text
smartfactory.service
```

실행 프로그램:

```text
/home/zer01ne/smartfactory_control.py
```

상태 확인:

```bash
systemctl status smartfactory.service
```

실시간 로그:

```bash
journalctl -u smartfactory.service -f
```

재시작:

```bash
sudo systemctl restart smartfactory.service
```

---

## 21. MQTT 테스트

### 전체 Topic 확인

```bash
mosquitto_sub \
-h jscouple.site \
-p 1883 \
-u oc \
-P '1234' \
-t 'diorama/smartfactory/#' \
-q 1 \
-v
```

### 생산 이벤트 시작

```bash
mosquitto_pub \
-h jscouple.site \
-p 1883 \
-u oc \
-P '1234' \
-t 'diorama/smartfactory/request' \
-q 1 \
-m '{"session_id":"TEST-001","scenario_id":"SCN-SF-001","command":"START_SCENARIO","target":"SMART_FACTORY","payload":{}}'
```

### 생산 이벤트 중지

```bash
mosquitto_pub \
-h jscouple.site \
-p 1883 \
-u oc \
-P '1234' \
-t 'diorama/smartfactory/request' \
-q 1 \
-m '{"session_id":"TEST-002","scenario_id":"SCN-SF-001","command":"STOP_SCENARIO","target":"SMART_FACTORY","payload":{}}'
```

### 상태 요청

```bash
mosquitto_pub \
-h jscouple.site \
-p 1883 \
-u oc \
-P '1234' \
-t 'diorama/smartfactory/request' \
-q 1 \
-m '{"session_id":"TEST-003","scenario_id":"SCN-SF-001","command":"STATUS_REQUEST","target":"SMART_FACTORY","payload":{}}'
```

### LED GREEN ON

```bash
mosquitto_pub \
-h jscouple.site \
-p 1883 \
-u oc \
-P '1234' \
-t 'diorama/smartfactory/request' \
-q 1 \
-m '{"session_id":"TEST-004","scenario_id":"SCN-SF-LED","command":"LED_ON","target":"SMART_FACTORY","payload":{}}'
```

### LED RED 복귀

```bash
mosquitto_pub \
-h jscouple.site \
-p 1883 \
-u oc \
-P '1234' \
-t 'diorama/smartfactory/request' \
-q 1 \
-m '{"session_id":"TEST-005","scenario_id":"SCN-SF-LED","command":"LED_OFF","target":"SMART_FACTORY","payload":{}}'
```

---

## 22. 최종 인터페이스 요약

### Command

```text
START_SCENARIO
STOP_SCENARIO
STATUS_REQUEST
LED_ON
LED_OFF
```

### Topic

```text
diorama/smartfactory/request
diorama/smartfactory/response
diorama/smartfactory/status
diorama/smartfactory/telemetry
```

### MQTT 통신 구조

```text
Physical AI Orchestration
          │
          │ REQUEST
          ▼
diorama/smartfactory/request
          │
          ▼
┌───────────────────────────────┐
│       SMART FACTORY HUB       │
│         Raspberry Pi          │
│                               │
│ START_SCENARIO                │
│ STOP_SCENARIO                 │
│ STATUS_REQUEST                │
│ LED_ON                        │
│ LED_OFF                       │
└───────────────┬───────────────┘
                │
        ┌───────┼────────┐
        │       │        │
        ▼       ▼        ▼
      LED     Large    ESP32
    Arduino  Conveyor     │
                         ├── Small Conveyor
                         └── Robot Arm
                │
                ▼
        RESPONSE / STATUS
             TELEMETRY
```

Smart Factory는 Orchestration Server의 MQTT 명령을 기준으로 Raspberry Pi가 LED Arduino, Large Conveyor Arduino 및 ACEBOTT ESP32를 통합 제어한다.

생산 이벤트의 실행 결과는 `RESPONSE`, 현재 시스템 상태는 `STATUS`, 생산 및 운영 정보는 `TELEMETRY` Topic을 통해 Orchestration Server로 전달한다.


# Drone Center 구현 명세

## 1. 개요

Drone Center는 Physical AI 기반 물품 배송 시나리오를 수행한다.

Orchestration Server로부터 MQTT 이벤트 명령을 수신하면 Raspberry Pi가 CoDrone Mini를 제어하고 이벤트 진행 상태를 Orchestration Server로 송신한다.

### 기본 이벤트 흐름

```text
START_SCENARIO
      |
      v
GREEN LED
      |
      v
Drone Takeoff
      |
      v
약 20cm 상승
      |
      v
Hover
      |
      v
Landing
      |
      v
RED LED
      |
      v
RESPONSE
```

---

## 2. 이벤트 명령(Command)

| Command | 설명 |
|---|---|
| `START_SCENARIO` | 드론 배송 이벤트 시작 |
| `STOP_SCENARIO` | 이벤트 중지 |
| `TAKEOFF` | 드론 이륙 |
| `LAND` | 드론 착륙 |
| `STATUS_REQUEST` | 드론 상태 요청 |

---

## 3. 토픽 목록

| Topic | 방향 | 설명 |
|---|---|---|
| `diorama/dronestation/request` | Orchestration → Drone Center | 이벤트 명령 |
| `diorama/dronestation/response` | Drone Center → Orchestration | 처리 결과 |
| `diorama/dronestation/status` | Drone Center → Orchestration | 드론/배송 상태 |

### 전체 Subscribe

```text
diorama/dronestation/#
```

---

## 4. REQUEST

### Topic

```text
diorama/dronestation/request
```

### Payload 예시

```json
{
  "session_id": "SESSION-20260929-0003",
  "scenario_id": "SCN-DRONE-001",
  "command": "START_SCENARIO",
  "target": "DRONE",
  "payload": {
    "from": "P1",
    "to": "P2",
    "delivery_type": "MEDICINE"
  },
  "timestamp": "2026-09-29T08:20:00+09:00"
}
```

### REQUEST 필드 정의

| 필드 | 타입 | 필수 | 설명 | 예시 |
|---|---|---|---|---|
| `session_id` | string | Y | Orchestration 실행 세션 ID | `SESSION-20260929-0003` |
| `scenario_id` | string | Y | 배송 시나리오 ID | `SCN-DRONE-001` |
| `command` | string | Y | 드론 실행 명령 | `START_SCENARIO` |
| `target` | string | Y | 명령 대상 | `DRONE` |
| `payload` | object | Y | 배송 관련 Parameter | `{...}` |
| `timestamp` | string | Y | 명령 생성 시간 | `2026-09-29T08:20:00+09:00` |

### REQUEST Payload 정의

| 필드 | 타입 | 필수 | 설명 | 예시 |
|---|---|---|---|---|
| `from` | string | Y | 배송 출발 위치 | `P1` |
| `to` | string | Y | 배송 목적 위치 | `P2` |
| `delivery_type` | string | Y | 배송 물품 종류 | `MEDICINE` |

### delivery_type

| 값 | 설명 |
|---|---|
| `MEDICINE` | 의약품 배송 |
| `GROCERY` | 식료품/마트 배송 |

---

## 5. RESPONSE

### Topic

```text
diorama/dronestation/response
```

### Payload 예시

```json
{
  "session_id": "SESSION-20260929-0003",
  "scenario_id": "SCN-DRONE-001",
  "command": "START_SCENARIO",
  "target": "DRONE",
  "result": "SUCCESS",
  "message": "Drone scenario completed",
  "payload": {
    "delivery_completed": true,
    "final_position": "P2"
  },
  "timestamp": "2026-09-29T08:20:10+09:00"
}
```

### RESPONSE 필드 정의

| 필드 | 타입 | 필수 | 설명 |
|---|---|---|---|
| `session_id` | string | Y | REQUEST와 동일한 Session ID |
| `scenario_id` | string | Y | REQUEST와 동일한 Scenario ID |
| `command` | string | Y | 처리한 Command |
| `target` | string | Y | 명령 대상 Drone |
| `result` | string | Y | 명령 처리 결과 |
| `message` | string | Y | 처리 결과 설명 |
| `payload` | object | N | 배송 처리 결과 |
| `timestamp` | string | Y | RESPONSE 생성 시간 |

### RESPONSE Payload 정의

| 필드 | 타입 | 설명 |
|---|---|---|
| `delivery_completed` | boolean | 배송 완료 여부 |
| `final_position` | string | 이벤트 완료 후 Drone 위치 |

### Result 정의

| Result | 설명 |
|---|---|
| `SUCCESS` | 이벤트 정상 완료 |
| `FAILED` | 이벤트 실패 |
| `BUSY` | Drone 이벤트 수행 중 |
| `INVALID_COMMAND` | 지원하지 않는 명령 |
| `DEVICE_ERROR` | Drone 또는 Serial 연결 오류 |

---

## 6. 오케스트레이션 송신 정보

### Topic

```text
diorama/dronestation/status
```

| 필드 | 타입 | 데이터 출처 | 설명 |
|---|---|---|---|
| `station_status` | string | System | `READY`, `OPERATING`, `ERROR` |
| `drone1_status` | string | Drone | `DOCKED`, `FLYING`, `LANDING` |
| `drone2_status` | string | Simulation | Drone 2 상태 |
| `delivery_type` | string | System | `MEDICINE`, `GROCERY` |
| `from` | string | System | 출발 위치 |
| `to` | string | System | 목적지 |
| `progress` | number | Simulation | 배송 진행률 `%` |
| `battery` | number | Drone | Drone 배터리 `%` |
| `altitude` | number | Drone | 비행 고도 `m` |
| `speed` | number | Drone/Simulation | 이동 속도 `m/s` |
| `position` | string | System/Simulation | 현재 위치 |
| `delivery_completed` | boolean | System | 배송 완료 여부 |
| `event_led` | string | Arduino | `RED/GREEN` |
| `connection` | string | System | Drone 연결 상태 |
| `scenario_id` | string | System | Scenario ID |
| `timestamp` | string | System | 데이터 생성 시간 |

### STATUS Payload 예시

```json
{
  "station_status": "OPERATING",
  "drone1_status": "FLYING",
  "drone2_status": "DOCKED",
  "delivery_type": "MEDICINE",
  "from": "P1",
  "to": "P2",
  "progress": 55,
  "battery": 82,
  "altitude": 0.2,
  "speed": 0.0,
  "position": "P1",
  "delivery_completed": false,
  "event_led": "GREEN",
  "connection": "CONNECTED",
  "scenario_id": "SCN-DRONE-001",
  "timestamp": "2026-09-29T08:20:05+09:00"
}
```

---

## 7. QoS / 기타 설정

| 항목 | 설정 |
|---|---|
| REQUEST QoS | `1` |
| RESPONSE QoS | `1` |
| STATUS QoS | `1` |
| REQUEST Retain | `false` |
| RESPONSE Retain | `false` |
| STATUS Retain | `true` |
| Payload | JSON |
| Encoding | UTF-8 |
| Drone | CoDrone Mini |
| Event Active | GREEN |
| Event Idle/Stop | RED |
| Emergency | 안전 Landing |

# Hydrogen Center 구현 명세

## 1. 개요

Hydrogen Center는 Physical AI 기반 수소 및 배터리 충전 시나리오를 표현한다.

이벤트 실행 시 GREEN LED가 활성화되며 D5 → D4 → D3 → D2 순서의 LED를 이용하여 충전 진행 상태를 표현한다.

### 기본 이벤트 흐름

```text
START_SCENARIO
      |
      v
GREEN LED
      |
      v
D5 → D4 → D3 → D2
      |
      v
Charging Complete
      |
      v
RED LED
      |
      v
RESPONSE
```

---

## 2. 이벤트 명령(Command)

| Command | 설명 |
|---|---|
| `START_SCENARIO` | 충전 이벤트 시작 |
| `STOP_SCENARIO` | 충전 이벤트 중지 |
| `LED_ON` | 충전 이벤트 ON |
| `LED_OFF` | 충전 이벤트 OFF |
| `STATUS_REQUEST` | 충전소 상태 요청 |

---

## 3. 토픽 목록

| Topic | 방향 | 설명 |
|---|---|---|
| `diorama/hydrogen/request` | Orchestration → Hydrogen Center | 이벤트 명령 |
| `diorama/hydrogen/response` | Hydrogen Center → Orchestration | 처리 결과 |
| `diorama/hydrogen/status` | Hydrogen Center → Orchestration | 충전 상태 |

### 전체 Subscribe

```text
diorama/hydrogen/#
```

---

## 4. REQUEST

### Topic

```text
diorama/hydrogen/request
```

### Payload 예시

```json
{
  "session_id": "SESSION-20260929-0004",
  "scenario_id": "SCN-HYDROGEN-001",
  "command": "START_SCENARIO",
  "target": "HYDROGEN",
  "payload": {
    "vehicle_id": "CAR1",
    "charging_type": "HYDROGEN"
  },
  "timestamp": "2026-09-29T08:30:00+09:00"
}
```

### REQUEST 필드 정의

| 필드 | 타입 | 필수 | 설명 | 예시 |
|---|---|---|---|---|
| `session_id` | string | Y | Orchestration 실행 세션 ID | `SESSION-20260929-0004` |
| `scenario_id` | string | Y | 충전 시나리오 ID | `SCN-HYDROGEN-001` |
| `command` | string | Y | 충전 이벤트 명령 | `START_SCENARIO` |
| `target` | string | Y | 명령 수행 대상 | `HYDROGEN` |
| `payload` | object | Y | 충전 관련 Parameter | `{...}` |
| `timestamp` | string | Y | 명령 생성 시간 | `2026-09-29T08:30:00+09:00` |

### REQUEST Payload 정의

| 필드 | 타입 | 필수 | 설명 | 예시 |
|---|---|---|---|---|
| `vehicle_id` | string | Y | 충전 대상 차량 ID | `CAR1` |
| `charging_type` | string | Y | 충전 방식 | `HYDROGEN` |

### charging_type

| 값 | 설명 |
|---|---|
| `HYDROGEN` | 수소 충전 |
| `BATTERY` | 전기 배터리 충전 |

---

## 5. RESPONSE

### Topic

```text
diorama/hydrogen/response
```

### Payload 예시

```json
{
  "session_id": "SESSION-20260929-0004",
  "scenario_id": "SCN-HYDROGEN-001",
  "command": "START_SCENARIO",
  "target": "HYDROGEN",
  "result": "SUCCESS",
  "message": "Charging completed",
  "payload": {
    "charging_completed": true,
    "charging_level": 100
  },
  "timestamp": "2026-09-29T08:30:15+09:00"
}
```

### RESPONSE 필드 정의

| 필드 | 타입 | 필수 | 설명 |
|---|---|---|---|
| `session_id` | string | Y | REQUEST와 동일한 Session ID |
| `scenario_id` | string | Y | REQUEST와 동일한 Scenario ID |
| `command` | string | Y | 처리한 Command |
| `target` | string | Y | `HYDROGEN` |
| `result` | string | Y | 명령 처리 결과 |
| `message` | string | Y | 처리 결과 설명 |
| `payload` | object | N | 충전 처리 결과 |
| `timestamp` | string | Y | RESPONSE 생성 시간 |

### RESPONSE Payload 정의

| 필드 | 타입 | 설명 |
|---|---|---|
| `charging_completed` | boolean | 충전 이벤트 완료 여부 |
| `charging_level` | number | 이벤트 완료 시 충전율 `%` |

### Result 정의

| Result | 설명 |
|---|---|
| `SUCCESS` | 충전 이벤트 정상 완료 |
| `FAILED` | 충전 이벤트 실패 |
| `BUSY` | 다른 충전 이벤트 수행 중 |
| `INVALID_COMMAND` | 지원하지 않는 명령 |
| `DEVICE_ERROR` | Arduino 또는 LED 제어 오류 |

---

## 6. 오케스트레이션 송신 정보

### Topic

```text
diorama/hydrogen/status
```

| 필드 | 타입 | 데이터 출처 | 설명 |
|---|---|---|---|
| `station_status` | string | System | `READY`, `CHARGING`, `COMPLETE`, `ERROR` |
| `vehicle_id` | string | System | 충전 차량 ID |
| `charging` | boolean | System | 충전 여부 |
| `charging_type` | string | System | `HYDROGEN/BATTERY` |
| `charging_level` | number | Simulation | 충전 진행률 `%` |
| `hydrogen_level` | number | Simulation | 수소 잔량 `%` |
| `battery_level` | number | Simulation | 배터리 잔량 `%` |
| `temperature` | number | Simulation | 시스템 온도 `℃` |
| `pressure` | number | Simulation | 수소 충전 압력 |
| `eco_index` | number | Simulation | 친환경 지수 |
| `event_led` | string | Arduino | `RED/GREEN` |
| `charging_led_step` | number | Arduino | 충전 LED 진행 단계 |
| `scenario_id` | string | System | Scenario ID |
| `timestamp` | string | System | 데이터 생성 시간 |

### STATUS Payload 예시

```json
{
  "station_status": "CHARGING",
  "vehicle_id": "CAR1",
  "charging": true,
  "charging_type": "HYDROGEN",
  "charging_level": 72,
  "hydrogen_level": 68,
  "battery_level": 84,
  "temperature": 31.5,
  "pressure": 71.2,
  "eco_index": 94,
  "event_led": "GREEN",
  "charging_led_step": 3,
  "scenario_id": "SCN-HYDROGEN-001",
  "timestamp": "2026-09-29T08:30:08+09:00"
}
```

---

## 7. QoS / 기타 설정

| 항목 | 설정 |
|---|---|
| REQUEST QoS | `1` |
| RESPONSE QoS | `1` |
| STATUS QoS | `1` |
| REQUEST Retain | `false` |
| RESPONSE Retain | `false` |
| STATUS Retain | `true` |
| Payload | JSON |
| Encoding | UTF-8 |
| Event Active | GREEN |
| Event Idle/Stop | RED |
| Charging LED | D5 → D4 → D3 → D2 |
| Simulation Data | Random 주기 생성 |

# Autonomous Center 구현 명세

## 1. 개요

Autonomous Center는 Physical AI 기반 자율주행 차량의 이동 및 도로 상황을 표현한다.

총 4대의 자율주행 차량을 각각 독립적인 MQTT Topic으로 관리한다.

```text
CAR1
CAR2
CAR3
CAR4
```

---

## 2. 이벤트 명령(Command)

| Command | 설명 |
|---|---|
| `START_SCENARIO` | 자율주행 시나리오 시작 |
| `STOP_SCENARIO` | 자율주행 시나리오 종료 |
| `MOVE` | 차량 이동 |
| `STOP` | 차량 정지 |
| `STATUS_REQUEST` | 차량 상태 요청 |

---

## 3. 토픽 목록

각 차량은 다음 Topic 구조를 사용한다.

```text
diorama/autonomouscar/{car_id}/request
diorama/autonomouscar/{car_id}/response
diorama/autonomouscar/{car_id}/status
```

### CAR1

```text
diorama/autonomouscar/car1/request
diorama/autonomouscar/car1/response
diorama/autonomouscar/car1/status
```

### CAR2

```text
diorama/autonomouscar/car2/request
diorama/autonomouscar/car2/response
diorama/autonomouscar/car2/status
```

### CAR3

```text
diorama/autonomouscar/car3/request
diorama/autonomouscar/car3/response
diorama/autonomouscar/car3/status
```

### CAR4

```text
diorama/autonomouscar/car4/request
diorama/autonomouscar/car4/response
diorama/autonomouscar/car4/status
```

---

## 4. REQUEST

### CAR1 Topic 예시

```text
diorama/autonomouscar/car1/request
```

### Payload 예시

```json
{
  "session_id": "SESSION-20260929-0005",
  "scenario_id": "SCN-AUTO-001",
  "command": "START_SCENARIO",
  "target": "CAR1",
  "payload": {
    "from": "STATION_A",
    "to": "HYDROGEN_CENTER"
  },
  "timestamp": "2026-09-29T08:40:00+09:00"
}
```

### REQUEST 필드 정의

| 필드 | 타입 | 필수 | 설명 | 예시 |
|---|---|---|---|---|
| `session_id` | string | Y | Orchestration 실행 세션 ID | `SESSION-20260929-0005` |
| `scenario_id` | string | Y | 자율주행 시나리오 ID | `SCN-AUTO-001` |
| `command` | string | Y | 차량 제어 명령 | `START_SCENARIO` |
| `target` | string | Y | 제어 대상 차량 | `CAR1` |
| `payload` | object | Y | 주행 관련 Parameter | `{...}` |
| `timestamp` | string | Y | 명령 생성 시간 | `2026-09-29T08:40:00+09:00` |

### target 정의

| 값 | 설명 |
|---|---|
| `CAR1` | 자율주행 차량 1 |
| `CAR2` | 자율주행 차량 2 |
| `CAR3` | 자율주행 차량 3 |
| `CAR4` | 자율주행 차량 4 |

### REQUEST Payload 정의

| 필드 | 타입 | 필수 | 설명 | 예시 |
|---|---|---|---|---|
| `from` | string | Y | 차량 출발 위치 | `STATION_A` |
| `to` | string | Y | 차량 목적지 | `HYDROGEN_CENTER` |

---

## 5. RESPONSE

### CAR1 Topic 예시

```text
diorama/autonomouscar/car1/response
```

### Payload 예시

```json
{
  "session_id": "SESSION-20260929-0005",
  "scenario_id": "SCN-AUTO-001",
  "command": "START_SCENARIO",
  "target": "CAR1",
  "result": "SUCCESS",
  "message": "Autonomous driving scenario completed",
  "payload": {
    "destination_reached": true,
    "final_position": "HYDROGEN_CENTER"
  },
  "timestamp": "2026-09-29T08:40:20+09:00"
}
```

### RESPONSE 필드 정의

| 필드 | 타입 | 필수 | 설명 |
|---|---|---|---|
| `session_id` | string | Y | REQUEST와 동일한 Session ID |
| `scenario_id` | string | Y | REQUEST와 동일한 Scenario ID |
| `command` | string | Y | 처리한 Command |
| `target` | string | Y | 명령을 수행한 차량 ID |
| `result` | string | Y | 명령 처리 결과 |
| `message` | string | Y | 처리 결과 설명 |
| `payload` | object | N | 주행 처리 결과 |
| `timestamp` | string | Y | RESPONSE 생성 시간 |

### RESPONSE Payload 정의

| 필드 | 타입 | 설명 |
|---|---|---|
| `destination_reached` | boolean | 목적지 도착 여부 |
| `final_position` | string | 이벤트 종료 시 차량 위치 |

### Result 정의

| Result | 설명 |
|---|---|
| `SUCCESS` | 주행 이벤트 정상 완료 |
| `FAILED` | 주행 이벤트 실패 |
| `BUSY` | 차량이 다른 이벤트 수행 중 |
| `INVALID_COMMAND` | 지원하지 않는 명령 |
| `DEVICE_ERROR` | 차량 또는 제어 장치 오류 |

---

## 6. 오케스트레이션 송신 정보

### Topic

```text
diorama/autonomouscar/{car_id}/status
```

CAR1 ~ CAR4는 각각 독립적으로 자신의 상태 정보를 Orchestration Server로 송신한다.

| 필드 | 타입 | 데이터 출처 | 설명 |
|---|---|---|---|
| `vehicle_id` | string | System | `CAR1` ~ `CAR4` |
| `status` | string | System | `IDLE`, `DRIVING`, `STOPPED`, `ARRIVED`, `ERROR` |
| `autopilot` | boolean | System | 자율주행 활성화 여부 |
| `speed` | number | Vehicle/Simulation | 현재 속도 `km/h` |
| `battery` | number | Vehicle/Simulation | 차량 배터리 `%` |
| `traffic` | string | Simulation | `LOW`, `NORMAL`, `HIGH` |
| `current_position` | string | System/Simulation | 현재 위치 |
| `destination` | string | System | 목적지 |
| `progress` | number | Simulation | 이동 진행률 `%` |
| `estimated_time` | number | Simulation | 목적지까지 예상 시간(sec) |
| `distance_remaining` | number | Simulation | 잔여 거리 |
| `climate_control` | boolean | Simulation | 공조 시스템 동작 여부 |
| `event_led` | string | Arduino | Station 이벤트 LED |
| `destination_reached` | boolean | System | 목적지 도착 여부 |
| `scenario_id` | string | System | Scenario ID |
| `timestamp` | string | System | 데이터 생성 시간 |

### STATUS Payload 예시

```json
{
  "vehicle_id": "CAR1",
  "status": "DRIVING",
  "autopilot": true,
  "speed": 32.5,
  "battery": 78,
  "traffic": "NORMAL",
  "current_position": "ROAD_A",
  "destination": "HYDROGEN_CENTER",
  "progress": 62,
  "estimated_time": 35,
  "distance_remaining": 1.8,
  "climate_control": true,
  "event_led": "GREEN",
  "destination_reached": false,
  "scenario_id": "SCN-AUTO-001",
  "timestamp": "2026-09-29T08:40:10+09:00"
}
```

---

## 7. QoS / 기타 설정

| 항목 | 설정 |
|---|---|
| REQUEST QoS | `1` |
| RESPONSE QoS | `1` |
| STATUS QoS | `1` |
| REQUEST Retain | `false` |
| RESPONSE Retain | `false` |
| STATUS Retain | `true` |
| Payload | JSON |
| Encoding | UTF-8 |
| Vehicle | CAR1 ~ CAR4 |
| Traffic Data | Simulation |
| Speed | Vehicle/Simulation |
| Battery | Vehicle/Simulation |

---

# 오케스트레이션 서버 구현 메모 (2026-10-01)

위 다섯 구역 명세를 서버가 어떻게 받아 쓰는지. 허브 팀이 문서를 고치면 서버도 여기를 보고 따라간다.

| 항목 | 서버 동작 |
|---|---|
| 구역 정의 | `internal/mqttx/hub_catalog.go` 가 target·슬러그·command·payload 표를 들고 있고, 백오피스는 `GET /api/admin/hub/catalog` 로 같은 표를 받아 입력 폼을 만든다 |
| 큐 | 구역마다 따로 (`hub:{슬러그}`). 드론이 배송하는 동안 트리 LED 를 켤 수 있고, 같은 구역 안에서는 순서가 지켜진다 |
| `scenario_id` | 비어 있으면 서버가 uuid 를 만들어 채운다. 응답 매칭 키가 `(session_id, scenario_id, command)` 라, 비워 두면 같은 세션의 같은 command 두 건이 같은 키가 된다 |
| `payload` | 문서상 필수 object 라, 보낼 값이 없으면 `{}` 를 보낸다 |
| `target` | 옛 이름(`NEURAL_TREE`·`FACTORY`·`DRONE_STATION` 등)도 계속 받아 정식 값으로 바꿔 발행한다 |
| `result` | `SUCCESS` 만 성공으로 치고 나머지는 실패로 종결한다. 다만 `FAILED`·`BUSY`·`INVALID_COMMAND`·`DEVICE_ERROR` 를 뭉개지 않고 그대로 실행 로그와 화면에 남긴다 — 스태프가 할 일이 다르기 때문이다. 옛 `FAIL` 도 받는다 |
| 응답 `payload` | 구역마다 필드가 달라 서버는 해석하지 않고 원문 그대로 로그·화면에 남긴다 |

> **`status` 의 `connection` 은 `online`/`offline` 로 보내주세요.** 백오피스가 이 값으로 브리지 프로세스의 생사(LWT)를 판정합니다. Arduino 연결 여부는 `serial`(`connected`/`disconnected`) 필드로 따로 봅니다 — 문서 6절 표의 "Arduino 연결 상태" 는 이 `serial` 에 해당합니다.
