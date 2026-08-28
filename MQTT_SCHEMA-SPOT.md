# SPOT 제어 MQTT 스키마

| 항목 | 내용 |
|------|------|
| 제공값 | `session_id` (오케스트레이션 서버에서 발급) |
| 작성 주체 | SPOT 개발 담당 |
| 최종 수정일 | 2026-08-08 |
| 상태 | **초안 — 협의 필요.** 시나리오별 흐름·정책은 [sequence](https://github.com/zero1ne-26/doc/wiki/sequence) 페이지, 협의 사항은 [8절](#8-협의가-필요한-것) |

---

## 0. 이 문서의 범위

**오케스트레이션 서버 ↔ SPOT** 사이에서 오가는 것만 적습니다.

```
서버가 정하는 것     무엇을 할 것인가      "p2 로 가라"  "안내 시나리오를 실행하라"
SPOT 이 정하는 것    어떻게 할 것인가      어느 경로로, 몇 도로 돌아서, 어떤 자세로
```

자세(pose)·경로·정밀정렬 같은 **동작 파라미터는 이 문서에 없습니다.** SPOT 내부에서
처리합니다. 서버가 그 값을 알 필요도, 보낼 필요도 없습니다.

> 이 원칙은 오케스트레이션 서버 담당자 요청("포즈나 이동 로직은 로봇에서 자체 처리")을
> 그대로 반영한 것입니다.

---

## 1. 토픽 목록

| 구분 | Topic | 방향 | QoS | Retained | 설명 |
|------|-------|------|-----|----------|------|
| REQUEST | `robot/spot-01/command` | OC 서버 → SPOT | 1 | ✕ | 제어 명령 |
| RESPONSE | `robot/spot-01/ack` | SPOT → 구독자 | 1 | ✕ | 접수·완료 보고 |
| 상태 | `robot/spot-01/state` | SPOT → 구독자 | 1 | ○ | 1Hz 상태 |
| 목적지 | `robot/spot-01/waypoints` | SPOT → 구독자 | 1 | ○ | 갈 수 있는 곳 목록 |
| 시나리오 | `robot/spot-01/scenarios` | 관리자UI → 구독자 | 1 | ○ | 실행 가능한 시나리오 목록 (로봇팀 UI 가 발행) |
| 안전 | `robot/spot-01/estop` | SPOT → 구독자 | 2 | ○ | 비상정지 발생·해제 |
| 진행 | `robot/spot-01/plan` | SPOT → 구독자 | 1 | ✕ | 시나리오 스텝 진행상황 |

> **로봇 토픽에 명령을 발행하는 것은 OC 서버뿐입니다.** 태블릿·관리자 화면·도착
> 자동화가 각각 서버에 요청하고, 서버가 로봇별 큐로 순서를 정해 이 토픽으로 냅니다
> (2026-08-10 합의, §8).
>
> **무엇이 언제 명령을 만드는지는 이 문서의 범위가 아닙니다.**
> 서버가 관리하며 [LOCATION_AUTOMATION_DESIGN](LOCATION_AUTOMATION_DESIGN) 에 있습니다.
> 그 흐름은 서버 사정으로 계속 바뀌므로(2026-08-22 에 도착 자동화와 디바이스 큐가
> 들어왔다) 여기 옮겨 적으면 곧 어긋납니다. **이 문서는 로봇이 무엇을 받고 무엇을
> 돌려주는지만** 다룹니다 — 그건 서버가 바뀌어도 그대로입니다.

> **명령만 retained 를 쓰지 않습니다.** 로봇이 재접속할 때 브로커가 옛 명령을 다시
> 배달하면 아무도 시키지 않았는데 로봇이 움직입니다.

---

## 2. 공통 페이로드

모든 메시지는 **CloudEvents 1.0** 봉투를 씁니다.

```jsonc
{
  "specversion": "1.0",
  "type": "robot.command",          // 메시지 종류
  "source": "/services/orchestration-server",
  "id": "0d3f…",                    // 메시지 고유 id (중복 수신 판별용)
  "time": "2026-08-08T04:12:03Z",
  "datacontenttype": "application/json",
  "subject": "robot/spot-01",
  "data": { /* 아래 절들 */ }
}
```

### `data` 공통 필드 (REQUEST)

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `session_id` | string | Y | 오케스트레이션 서버 발급. **SPOT 은 해석하지 않고 응답에 그대로 실어 되돌려줍니다** (형식 제약 없음) |
| `command_id` | string | Y | 명령 한 건의 고유 id. 응답 매칭 키 |
| `action` | string | Y | 무엇을 할 것인가 ([3절](#3-request-태블릿oc--spot)) |
| `params` | object | N | action 별 파라미터 |

**`command_id` 가 왜 필요한가** — 명령을 보내고 결과가 **한참 뒤에** 따로 옵니다.
여러 명령이 동시에 돌 수 있어서, 이 값이 없으면 어느 응답이 어느 명령의 것인지
알 수 없습니다. 재전송으로 같은 메시지가 두 번 와도 같은 id 면 무시합니다(중복 방지).

---

## 3. REQUEST (태블릿·OC → SPOT)

### Topic: `robot/spot-01/command`

| `action` | params | 설명 |
|---|---|---|
| `navigate_to` | `{ "destination": "p2" }` | 이름 붙인 지점으로 이동 |
| `run_scenario` | `{ "scenario_id": "guide", "variables": {…} }` | 시나리오 실행 |
| `follow` | `{ "mode": "start" \| "stop" }` | 사람 추종 시작·정지 |
| `return_home` | `{}` | 충전 위치로 복귀 후 착석 |
| `stop` | `{}` | **즉시 정지.** 어떤 상태에서도 수용 |

#### 예시

```json
{
  "session_id": "01HW9X8M2K",
  "command_id": "cmd-0042",
  "action": "navigate_to",
  "params": { "destination": "p2" }
}
```

#### `destination` 값

`robot/spot-01/waypoints` ([5절](#5-상태--목록-토픽))에 실려 오는 `label` 중
하나입니다. **자동 생성된 경유지는 목적지가 될 수 없습니다** — 그건 길이지 장소가
아닙니다. 목록에 없는 값을 보내면 `REJECTED` 와 함께 갈 수 있는 곳 목록을 돌려줍니다.

> 중간 경유지는 SPOT 이 알아서 지나갑니다. 서버는 최종 목적지만 지정합니다.

---

## 4. RESPONSE (SPOT → 구독자)

### Topic: `robot/spot-01/ack`

**한 명령에 응답이 2번 옵니다.**

```
① 접수 응답   즉시      "받았다" 또는 "못 받는다"
② 완료 응답   나중에    "다 했다" 또는 "이래서 실패했다"
```

| 필드 | 타입 | 설명 |
|------|------|------|
| `session_id` | string | 요청의 값을 그대로 되돌려줍니다 |
| `command_id` | string | 요청의 값 |
| `status` | string | 아래 표 |
| `fault_detail` | object \| null | 실패 시 `{code, message}` |
| `fsm_state` | string | 보고 시점의 로봇 상태 |

#### `status`

| 값 | 단계 | 뜻 | 서버가 할 일 |
|---|---|---|---|
| `ACCEPTED` | ① | 접수됨. 실행 시작 | **완료 응답을 기다립니다** |
| `BUSY` | ① | 다른 명령 실행 중 | 재시도 또는 대기. **완료 응답은 오지 않습니다** |
| `REJECTED` | ① | 지금 상태에서 불가 | 재계획. **완료 응답은 오지 않습니다** |
| `SUCCESS` | ② | 정상 완료 | 다음 단계 |
| `ABORTED` | ② | STOP 으로 중단됨 | 사람이 개입한 것 |
| `FAULT_NAV` | ② | 경로 실패·위치 상실 | `NOT_LOCALIZED` 면 재시도 금지 (아래 참고) |
| `FAULT_LEASE` | ② | 제어권을 뺏김 | `state.commands_accepted` 가 `true` 로 돌아올 때까지 대기 |
| `FAULT_HW` | ② | 하드웨어 문제 | 운영자 호출 |
| `TIMEOUT` | ② | 제한 시간 초과 | 재시도 |

> ⚠️ **`BUSY`·`REJECTED` 는 완료 응답이 오지 않습니다.** 무조건 기다리면 영원히
> 블로킹됩니다. `ACCEPTED` 를 받은 명령만 기다려주세요.

#### 예시

```json
// ① 접수
{ "session_id": "01HW9X8M2K", "command_id": "cmd-0042",
  "status": "ACCEPTED", "fsm_state": "NAVIGATING" }

// ② 완료 (성공)
{ "session_id": "01HW9X8M2K", "command_id": "cmd-0042",
  "status": "SUCCESS", "fsm_state": "IDLE" }

// ② 완료 (실패)
{ "session_id": "01HW9X8M2K", "command_id": "cmd-0042",
  "status": "FAULT_NAV", "fsm_state": "IDLE",
  "fault_detail": { "code": "NOT_LOCALIZED",
                    "message": "robot does not know where it is" } }
```

---

## 5. 상태 · 목록 토픽

### `robot/spot-01/state` — 1Hz, retained

```jsonc
{
  "connection": "online",              // offline 이면 SPOT 이 죽은 것 (아래 참고)
  "timestamp": "2026-08-08T04:12:03Z",
  "fsm_state": "IDLE",                 // IDLE|NAVIGATING|FOLLOWING|EXECUTING_PLAN|POSING|RELOCALIZING
  "battery_pct": 54,
  "battery_runtime_min": 93,
  "power_state": "ON",                 // ON|OFF  (OFF = 앉아 있음)
  "estop_state": "NONE",               // NONE|SOFTWARE|HARDWARE
  "lease_owned": true,                 // SPOT 서버가 제어권을 쥐고 있나
  "lease_owner": "orchestration",      // orchestration | operator | none
  "commands_accepted": true,           // ★ false 면 지금 명령을 보내도 실패합니다
  "localized": true,                   // 자기 위치를 아나
  "is_lost": false,                    // true 면 이동 명령이 실패합니다
  "current_waypoint_label": "p2",      // 사람이 읽는 이름
  "target_waypoint_label": null,       // 이동 중이면 목적지
  "map_id": "map_0807_2112",
  "faults": []
}
```

> **`commands_accepted` 를 보고 발행 여부를 판단해주세요.** `false` 가 되는 경우는
> 관리자가 현장에서 제어권을 가져갔을 때, 비상정지 중일 때, 배터리가 바닥일 때입니다.
> 이유는 `lease_owner` · `estop_state` · `battery_pct` 로 구분할 수 있습니다.
> 이 값이 `false` 인데 명령을 보내면 `FAULT_LEASE` 로 실패합니다.

> **`connection: offline` 은 SPOT 이 발행하지 않습니다.** SPOT 이 죽으면 브로커가
> 대신 발행합니다(MQTT LWT). retained 라 늦게 붙은 구독자도 즉시 압니다.
> 다만 브로커가 알아채는 데 최대 60초 걸리므로, `timestamp` 를 같이 보고
> 오래된 값인지 판단해주세요.

### `robot/spot-01/waypoints` — retained

**갈 수 있는 곳 목록.** 맵을 새로 만들 때마다 갱신됩니다.

```jsonc
{
  "map_id": "map_0807_2112",
  "updated_at": "2026-08-07T12:54:48Z",
  "waypoints": [
    { "label": "origin", "fiducials": [1] },
    { "label": "p2",     "fiducials": [0, 2] },
    { "label": "p3",     "fiducials": [0] }
  ]
}
```

retained 라서 **서버가 언제 켜지든 접속 즉시** 목록을 받습니다.
태블릿 목적지 메뉴를 이걸로 채우면 됩니다.

### `robot/spot-01/scenarios` — retained

**실행 가능한 시나리오 목록.** 관리자 UI 의 편집기가 저장할 때 발행합니다.

```jsonc
{
  "updated_at": "2026-08-08T…Z",
  "scenarios": [
    { "id": "guide", "label": "전시 안내",
      "variables": { "spot": "p2" },        // 실행 시 채울 값
      "unsupported_steps": [] }             // 아직 못 하는 동작이 있으면 여기 표시
  ]
}
```

**스텝 내용은 실려 있지 않습니다.** 서버는 `id` 와 `label` 만 알면 되고,
그 시나리오가 어떤 동작들로 이루어졌는지는 SPOT 이 압니다.

### `robot/spot-01/plan` — 시나리오 진행 상황

```json
{ "session_id": "01HW9X8M2K", "command_id": "cmd-0050",
  "scenario_id": "guide", "step_index": 1, "total_steps": 3,
  "status": "SUCCESS" }
```

여러 단계짜리 시나리오가 **어디까지 갔는지** 보여줍니다. 태블릿 진행 표시에 쓸 수 있습니다.

---

## 6. 안전 토픽

### `robot/spot-01/estop` — retained, QoS 2

비상정지가 **발생했을 때와 해제됐을 때** 발행합니다.

```json
{ "active": true,
  "source": "operator_console",
  "reason": "soft_stop: motion halted, freeze in place",
  "timestamp": "2026-08-08T04:12:03Z" }
```

| `reason` | 무엇이 일어났나 |
|---|---|
| `soft_stop: …` | 움직임만 멈춤. 선 채로 유지 |
| `stop_sit: …` | 멈추고 앉음 |
| `hard_estop: …` | 모터 전원 차단 |
| `estop_release: …` | 해제됨 (`active: false`) |

## 7. 시나리오별 흐름

시퀀스 다이어그램과 시나리오별 정책 제안은 **[sequence](https://github.com/zero1ne-26/doc/wiki/sequence)**
페이지에 있습니다. 같은 내용을 두 곳에 두면 한쪽만 고쳐져 어긋나므로 링크로 둡니다.

| 시나리오 | 쓰는 `action` | 특히 볼 것 |
|---|---|---|
| 지점 이동 | `navigate_to` | `NOT_LOCALIZED` 는 재시도해도 안 풀립니다 |
| 시나리오 실행 | `run_scenario` | 이름만 보내면 됩니다. 진행률은 `plan` 토픽 |
| 사람 추종 | `follow` | 25초 방치되면 스스로 끝납니다 |
| 로봇팔 연동 | `navigate_to` | 완료(`SUCCESS`)를 받고 팔에 지시해주세요 |
| 비상정지·복구 | `stop` | `estop` 토픽이 retained 로 옵니다 |
| 제어권 인수·인계 | — | `state.commands_accepted` 로 판단 |

## 8. 합의된 것 · 남은 것

### 합의됨

| # | 항목 | 결론 |
|---|---|---|
| 1 | **동시 발행 정리** | **OC 서버가 로봇별 큐로 순서를 관리합니다** (2026-08-10). 태블릿·관리자 화면·도착 자동화는 서버에 요청하고, 로봇 토픽에 내는 것은 서버뿐입니다. SPOT 은 한 번에 하나만 실행하고 실행 중 새 명령은 `BUSY` 로 거절하므로(§9.1), 여러 곳이 각자 보내면 뒤엣것이 죽습니다 — 그래서 한 곳으로 모았습니다 |

> 로봇 쪽은 이 결정으로 **바뀐 것이 없습니다.** 받는 토픽·페이로드·ack 규약이 같습니다.
> 무엇이 언제 명령을 만드는지는 [LOCATION_AUTOMATION_DESIGN](LOCATION_AUTOMATION_DESIGN) 을 보세요.

### 남은 것

| # | 항목 | 지금 | 물어보고 싶은 것 |
|---|---|---|---|
| ✎ | **비상정지 알림 토픽** | `robot/spot-01/estop` (retained, QoS 2) | 전역 [MQTT_SCHEMA](MQTT_SCHEMA) 에는 `safety/estop` 이 정의돼 있습니다. 어느 쪽을 구독하시는지 알려주시면 맞추겠습니다. **필요하면 양쪽에 다 발행할 수 있습니다** — 정지 **실행**은 MQTT 를 거치지 않으므로 토픽 선택이 정지 속도에 영향을 주지 않습니다 |
| 2 | **시나리오 목록 발행 주체** | 로봇팀 관리자 UI 가 `scenarios` 토픽(retained)으로 발행 | 서버가 시나리오를 만들거나 관리할 계획이 있다면 발행 주체를 옮겨야 합니다. 지금 계획을 알려주세요 |
| 3 | **목적지 라벨** | `waypoints` 토픽의 `label` 이 정본 | 전시장 맵을 아직 안 찍어 라벨이 확정되지 않았습니다. 확정되면 `device_locations.spot_waypoint_label` 에 넣을 값을 전달하겠습니다 |

---

## 9. 공통 정책

시나리오를 가리지 않고 적용되는 것들입니다.

### 8.1 한 번에 하나

```
SPOT 은 명령을 하나씩만 실행합니다. 실행 중 새 명령은 BUSY 로 거절합니다 (STOP 제외).
```

**제안** — 서버가 큐를 관리해주세요. 앞 명령의 완료 응답(`SUCCESS`/`FAULT_*`)을 받은 뒤
다음을 보내는 방식이 가장 단순합니다.

### 8.2 배터리

| 수준 | SPOT 동작 | 서버 대응 제안 |
|---|---|---|
| 35% 이하 | 상태에 표시 | 긴 시나리오를 새로 시작하지 않기 |
| 30% 미만 | 전원 인가가 거부될 수 있음 | 충전 안내 |
| 25% 이하 | 새 이동 명령 거부 | 운영자 호출 |

### 8.3 유휴 시 자동 착석

```
3분 동안 명령이 없으면 SPOT 이 스스로 앉습니다. 다음 명령에 자동으로 다시 일어섭니다.
```

서 있는 것만으로 배터리가 빠르게 닳기 때문입니다(실측: 세션 소비의 대부분이 기립 유지).
**서버가 따로 할 일은 없습니다.**

### 8.4 로봇이 죽었을 때

```
state 토픽에 connection:"offline" 이 뜹니다. SPOT 이 발행하는 게 아니라
브로커가 대신 발행합니다(MQTT LWT).
```

브로커가 알아채는 데 최대 60초 걸리므로, `timestamp` 를 같이 보고 오래된 값인지
판단해주세요.

---

## 10. QoS / 기타 설정

| 항목 | 값 | 이유 |
|---|---|---|
| 명령 QoS | 1 | 최소 1회 전달 보장. 중복은 봉투의 `id` 로 걸러냄 |
| 명령 retained | ✕ | **재접속 시 옛 명령이 재실행되면 안 됨** |
| 상태 retained | ○ | 신규 구독자가 즉시 현재 상태 획득 |
| E-Stop QoS | 2 | 정확히 1회. 안전 메시지는 중복·유실 둘 다 곤란 |
| clean session | true | 오프라인 동안 쌓인 옛 명령을 받지 않음 |

---

## 부록. 실제로 검증된 것

문서 내용 중 **실물 로봇으로 확인한 것**과 아직 아닌 것을 구분합니다.
안 해본 것을 했다고 적으면 그걸 전제로 개발하시게 되므로 나눠 적었습니다.

| 항목 | 상태 |
|---|---|
| `navigate_to` → 완주 | ✅ 2026-08-07, MQTT 경로로 웨이포인트 7개 통과 |
| `run_scenario` | ✅ 3스텝 전부 SUCCESS, `session_id` 그대로 되돌아옴 |
| `follow` 시작·정지 | ✅ |
| 추종 중 STOP | ✅ 1초 안에 정지 |
| `state` 1Hz | ✅ |
| `waypoints` retained | ✅ |
| `state.commands_accepted` | ⬜ **제안 단계 — 미구현** |
| `return_home` | ⬜ 미검증 |
| 로봇팔 연동 전체 흐름 | ⬜ 미시험 |
