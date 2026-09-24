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


