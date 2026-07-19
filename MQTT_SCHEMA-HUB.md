# Hub MQTT 스키마

> 이 문서는 Hub 팀이 작성합니다. 비어있는 항목을 채워주세요.

---

## 목차

- [개요](#개요)
- [REQUEST](#request)
- [RESPONSE](#response)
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
| REQUEST | physicalai/hub/request | 서버 → Hub | Hub 제어 명령 전송 |
| RESPONSE | physicalai/hub/response | Hub → 서버 | Hub 상태 및 처리 결과 수신 |
| STATUS | physicalai/hub/status | Hub → 서버 | Hub 실시간 상태 |
| RESPONSE | physicalai/hub/event | Hub → 서버 | 시나리오 완료 및 이벤트 알림 |
---

## REQUEST

### Topic: physicalai/hub/request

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

### Topic: physicalai/hub/request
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

### Topic: physicalai/hub/request
```json
{
  "session_id":"SESSION001",
  "scenario_id":"SCN007",
  "command":"START_FACTORY",
  "target":"FACTORY"
}
```

### Topic: physicalai/hub/request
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

### Topic: physicalai/hub/response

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
