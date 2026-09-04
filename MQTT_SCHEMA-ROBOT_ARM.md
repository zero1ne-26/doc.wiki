# 로봇팔 MQTT 스키마

> 작성: 카이스트팀. 공통 규약은 [MQTT_SCHEMA](MQTT_SCHEMA) 를 따른다
> (CloudEvents 1.0 envelope, `robot/{robot_id}/*` 토픽 — 구독 측은 `data.*` 로 한 겹 벗겨 읽는다).
> [sequence](sequence) 의 "SPOT 이동 → 로봇팔 작업 → SPOT 복귀" 흐름에서 6·7·8번 단계를 담당한다.
> 구현: [UF850/test/mqtt_listener.py](https://github.com/zero1ne-26/UF850/blob/main/test/mqtt_listener.py)

---

## 목차

- [개요](#개요)
- [REQUEST](#request)
- [RESPONSE](#response)
- [STATE (상시 상태)](#state-상시-상태)
- [QoS / 기타 설정](#qos--기타-설정)
- [비고](#비고)

---

## 개요

| 항목 | 내용 |
|------|------|
| robot_id | `arm-01` |
| 로봇 | UFACTORY UF850 + xArm Gripper G1 + RealSense D435i (컨트롤박스 직결 노트북에서 리스너 상시 구동) |
| 동작 | 지정 바구니(1/2)를 고정 좌표에서 pick → **카메라로 검출한** 적재 케이지(SPOT 등짐) 위에 drop → 홈 복귀 |
| 제공값 | `session_id` (오케스트레이션 서버 발급) — REQUEST 로 받으면 RESPONSE 에 그대로 echo |
| 작성 주체 | 카이스트팀 |
| 최종 수정일 | 2026-09-04 |

### 토픽 목록

| 구분 | Topic | 방향 | 설명 |
|------|-------|------|------|
| REQUEST | `robot/arm-01/command` | 서버 → 로봇팔 | 로봇팔 제어 명령 전송 (sequence 6·7번) |
| RESPONSE | `robot/arm-01/ack` | 로봇팔 → 서버 | 로봇팔 제어 결과 수신 (sequence 8번) — `ACCEPTED` 후 종결 1회, 총 2회 |
| STATE | `robot/arm-01/state` | 로봇팔 → 서버 | 상시 상태 1Hz retained + LWT (availability) |

> 완료보고를 REQUEST 토픽이 아닌 `ack` 로 분리하는 이유는 SPOT 과 동일 — 리스너가 `command` 를
> 구독 중이라 같은 토픽에 발행하면 자기 발행을 자기가 되받는다 ([MQTT_SCHEMA-SPOT](MQTT_SCHEMA-SPOT) 참고).

---

## REQUEST

### Topic: `robot/arm-01/command`

#### Payload (envelope `data`)

```json
{
  "session_id": "abc123",
  "command_id": "cmd-0101",
  "action": "pick_basket",
  "params": { "basket": 1 }
}
```

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `session_id` | string | N | 오케스트레이션 서버 발급 세션 식별자 — RESPONSE 에 echo |
| `command_id` | string | Y | 명령 식별자 (서버 부여) — RESPONSE 매칭 키. 없으면 팔이 발급 |
| `action` | string | Y | `pick_basket` (현재 유일) |
| `params.basket` | int | Y | 집을 바구니 번호: `1` \| `2` |

#### 예시 (envelope 전체)

```json
{
  "specversion": "1.0",
  "type": "robot.command",
  "source": "/services/orchestrator",
  "id": "01HW9XJ1A2B3C4D5E6F7G8H9JK",
  "time": "2026-09-04T10:00:00.000Z",
  "datacontenttype": "application/json",
  "data": {
    "session_id": "abc123",
    "command_id": "cmd-0101",
    "action": "pick_basket",
    "params": { "basket": 1 }
  }
}
```

> 멱등성: envelope `id` 로 dedup 한다 (QoS 1 재전송 중복 방지). 재시도는 **같은 envelope 그대로** 재발행할 것.

---

## RESPONSE

### Topic: `robot/arm-01/ack`

`command_id`(와 `session_id`)를 echo 하며 **2단계**로 온다: 접수 시 `ACCEPTED`,
작업 종료 시 `SUCCESS` 또는 `FAULT`. 접수가 안 되면 `REJECTED`/`BUSY` 1회로 끝난다
(**이후 완료보고 없음** — 서버는 `ACCEPTED` 를 받은 명령만 종결 ack 를 기다릴 것).

#### Payload (envelope `data`)

```json
{
  "robot_id": "arm-01",
  "session_id": "abc123",
  "command_id": "cmd-0101",
  "status": "SUCCESS",
  "result": "ok",
  "timestamp": "2026-09-04T10:00:41.000Z"
}
```

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `robot_id` | string | Y | `arm-01` |
| `session_id` | string | N | REQUEST 값 echo |
| `command_id` | string | Y | REQUEST 값 echo — 매칭 키 |
| `status` | string | Y | `ACCEPTED` \| `SUCCESS` \| `FAULT` \| `REJECTED` \| `BUSY` |
| `result` | string | N | 종결 ack 의 실행 결과 코드 (아래 표) |
| `fault_detail` | object | N | `{code, message}` — status 가 enum 을 유지하도록 세부는 여기로 |
| `timestamp` | string | Y | RFC3339 UTC |

#### status / result / fault_detail.code

| status | result | fault_detail.code | 의미 · 서버가 할 일 |
|---|---|---|---|
| `ACCEPTED` | – | – | 접수, 실행 시작 (약 30~60초 소요) |
| `SUCCESS` | `ok` | – | pick & place 완료, 홈 복귀 → SPOT 다음 이동 가능 (sequence 8번 = `{status:"complete"}`) |
| `FAULT` | `returned` | `STOPPED_RETURNED` | 도중 정지(충돌 등) → 물체를 pick 지점에 되돌려놓고 홈 복귀. **재시도 가능** |
| `FAULT` | `homed` | `STOPPED_HOMED` | 도중 정지 → (물체 없이) 홈 복귀. 재시도 가능 |
| `FAULT` | `unreachable` | `UNREACHABLE` | pick/place 지점이 도달 범위 밖 — **집기 전에** 중단. SPOT 재정렬 후 재전송 |
| `FAULT` | `need_human` | `NEED_HUMAN` | 복구 실패 — 팔이 잠긴 채 정지. **사람 확인 전 재시도 금지** |
| `FAULT` | – | `CRASHED` | 실행 스크립트 비정상 종료 |
| `REJECTED` | – | `UNKNOWN_ACTION` / `BAD_PARAM` | action/params 오류 — 완료보고 없음 |
| `BUSY` | – | `BUSY` | 이전 명령 실행 중 (동시 1개) — 완료 ack 후 재전송 |

---

## STATE (상시 상태)

### Topic: `robot/arm-01/state` — 1Hz, retained, LWT

```json
{
  "robot_id": "arm-01",
  "connection": "online",
  "timestamp": "2026-09-04T10:00:00.000Z",
  "fsm_state": "IDLE",
  "command_id": null
}
```

| 필드 | 설명 |
|---|---|
| `connection` | `online` — 리스너 death 시 LWT 가 `offline` 을 retain 발행 (별도 availability 토픽 없음) |
| `fsm_state` | `IDLE` \| `EXECUTING` \| `UNKNOWN`(offline) |
| `command_id` | `EXECUTING` 중이면 실행 중 명령 id |

`timestamp` 가 10초 이상 오래되면 리스너/브로커 연결 이상으로 간주.

---

## QoS / 기타 설정

| 항목 | 내용 |
|------|------|
| QoS | 전 토픽 **1** |
| Retain | `state` 만 ✅ (command/ack ❌) |
| LWT | `state` 에 `connection:"offline"` retain |
| envelope | CloudEvents 1.0, `id`=dedup 키 (uuid4 hex) |
| 동시성 | 명령 1개씩 직렬 처리 — 실행 중 수신은 `BUSY` |

---

## 비고

- **[sequence](sequence) 정합**: 6번(서버 발행) = REQUEST, 7번(팔 수신·실행) = 리스너,
  8번(작업 완료 `{status:"complete"}`) = 종결 ack (`SUCCESS`/`FAULT`). 정책 2·3(도착 완료 후에만 지시,
  이동 실패 시 미지시)과 정책 5(적재 중 SPOT 정지 유지)는 서버/SPOT 측 책임이며 팔은 이를 전제한다 —
  **캡처·적재 순간 SPOT 이 적재 지점에 정지해 있어야 한다.**
- **정렬 허용 오차**: 적재(place) 위치는 고정 좌표가 아니라 **매 명령마다 RealSense 로 케이지를
  검출**하므로, SPOT 정차 오차는 "카메라 시야(≤1.2m) + 팔 도달 범위(베이스에서 수평 ≤750mm)" 안이면
  흡수된다. 그 밖이면 집기 전에 `UNREACHABLE` 로 응답하니 SPOT 재정렬 후 재전송하면 된다
  (sequence 정책 4의 AprilTag 정렬은 이 범위 안에 들어오게 하는 용도로 유효).
- pick 좌표(바구니 1·2)는 현장에서 하드코딩·캘리브레이션된 값이다. 셋업 절차는
  [UF850 README](https://github.com/zero1ne-26/UF850#readme) 참고.
- 발행 테스트:
  ```bash
  mosquitto_pub -h <broker> -t robot/arm-01/command -q 1 -m '{
    "specversion":"1.0","type":"robot.command","source":"/test","id":"t-001",
    "time":"2026-09-04T10:00:00Z","data":{"command_id":"cmd-t1","action":"pick_basket","params":{"basket":1}}}'
  mosquitto_sub -h <broker> -t 'robot/arm-01/#' -q 1 -v
  ```
