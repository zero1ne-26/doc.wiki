# 반려로봇 제어 MQTT 스키마

> 카이스트팀(REX) 작성. 모든 메시지는 CloudEvents 1.0 envelope으로 감싼다.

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
| 작성 주체 | 카이스트팀 |
| 최종 수정일 | 2026-08-22 |
| robot_id | `REX` |
| envelope | CloudEvents 1.0 (`specversion`, `type`, `source`, `id`, `time`, `subject`, `data`) |

### 토픽 목록

| 구분 | Topic | 방향 | 설명 |
|------|-------|------|------|
| REQUEST | `robot/REX/command` | 서버 → 반려로봇 | 반려로봇 제어 명령 전송 |
| RESPONSE | `robot/REX/ack` | 반려로봇 → 서버 | 반려로봇 제어 결과 수신 |

---

## REQUEST

### Topic: `robot/REX/command`

#### Payload

```json
{
  "session_id": "string",
  "command_id": "string",
  "robot_id": "REX",
  "capability": "string",
  "params": {},
  "priority": "operator",
  "expires_at": "2026-08-22T10:17:30.000Z",
  "context": {
    "scenario_id": "string",
    "step_index": 0,
    "reason": "string",
    "utterance_hint": "string",
    "must_complete": true
  }
}
```

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `session_id` | string | Y | 오케스트레이션 서버에서 발급하는 세션 식별자 |
| `command_id` | string | Y | 서버가 부여하는 명령 식별자(ULID 권장). RESPONSE에 그대로 echo |
| `robot_id` | string | Y | 대상 로봇. `REX` 고정. 불일치 시 `rejected(robot_id_mismatch)` |
| `capability` | string | Y | 아래 whitelist 값. 미등록 시 `rejected(capability_not_whitelisted:{name})` |
| `params` | object | N | capability별 파라미터 |
| `priority` | string | N | `safety` \| `operator` \| `llm` (기본 `operator`). `safety`는 진행 중 동작을 선점 |
| `expires_at` | string | N | RFC3339 UTC. 큐에서 꺼낼 때 경과 시 `rejected(expired)` |
| `context.scenario_id` | string | N | 시나리오 식별자 |
| `context.step_index` | number | N | 시나리오 내 스텝 순번 |
| `context.reason` | string | N | 명령 의도(로봇이 표현을 재해석하는 근거) |
| `context.utterance_hint` | string | N | 발화 제안. 로봇이 그대로 읽지 않고 자기 말투로 재해석 |
| `context.must_complete` | boolean | N | `true`면 RESPONSE의 거절 사유표에서 허용된 사유 외에는 반드시 수행 |

#### capability whitelist

| capability | params | 설명 |
|------------|--------|------|
| `stop` | `command_id` 또는 `scenario_id` (선택) | 정지·취소. 미지정 시 진행 중 동작 취소 |
| `say` | `text`, `emotion`, `interrupt` | 발화 |
| `converse` | `topic`, `goal`, `max_turns` | 대화 세션 |
| `remind` | `subject`, `when`, `repeat` | 리마인드 |
| `express_emotion` | `label`, `intensity`, `duration_s` | 감정 표현 모션 |
| `gesture` | `name`, `repeat` | 제스처 재생 |
| `greet` | `target`, `style` | 맞이 인터랙션 |
| `approach` | `target`, `stop_distance_m` | 대상에게 접근 |
| `look_at` | `target_pos{x,y}` | 시선 이동 |
| `mimic_pose` | `duration_s` | 사용자 포즈 모방 |
| `sit` / `stand` | — | 자세 전환 |
| `goto` | `x`,`y`,`yaw`,`velocity_max` 또는 `zone_id` | 지정 위치 이동 |
| `wander` | `zone_id`, `duration_s` | 지정 존 내 자율 배회 |
| `dock` | — | 충전 복귀 |
| `led` | `pattern`, `color`, `duration_s` | LED 표현 |
| `dance` | `bpm`, `duration_s` | 춤 |
| `project` | `content_id`, `surface` | 프로젝션 |
| `show` | `program`, `zone_id` | 복합 연출 시퀀스 |

> 실제 지원 목록은 `robot/REX/capabilities`(retained)에 선언된다. 시나리오는 해당 토픽에 선언된 값만 사용한다.

#### 예시

```json
{
  "session_id": "abc123",
  "command_id": "01K3QF8XW2N4V7B0YJ5R6T8ZAB",
  "robot_id": "REX",
  "capability": "greet",
  "params": { "target": "user", "style": "warm" },
  "priority": "operator",
  "expires_at": "2026-08-22T10:17:30.000Z",
  "context": {
    "scenario_id": "SCN-WELCOME-03",
    "step_index": 2,
    "reason": "관람객 부스 진입",
    "utterance_hint": "오랜만에 오셨네요!",
    "must_complete": true
  }
}
```

---

## RESPONSE

### Topic: `robot/REX/ack`

명령 1건당 최소 2회 발행한다(접수 + 종료).

#### Payload

```json
{
  "session_id": "string",
  "command_id": "string",
  "robot_id": "REX",
  "status": "accepted",
  "reason": null,
  "result": null,
  "timestamp": "2026-08-22T10:16:00.220Z"
}
```

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `session_id` | string | Y | REQUEST의 값을 그대로 echo |
| `command_id` | string | Y | REQUEST의 값을 그대로 echo |
| `robot_id` | string | Y | `REX` |
| `status` | string | Y | `accepted` \| `started` \| `completed` \| `failed` \| `rejected` |
| `reason` | string \| null | N | `failed` / `rejected` 시 사유 코드 |
| `result` | object \| null | N | `completed` 시 결과 (예: `{"pose": {...}}`) |
| `timestamp` | string | Y | RFC3339 UTC, 밀리초 |

#### status

| 값 | 의미 |
|----|------|
| `accepted` | 명령 수신·큐 투입 (수신 후 200 ms 이내 발행) |
| `started` | 실제 실행 시작 |
| `completed` | 정상 완료. 다음 시나리오 스텝의 트리거로 사용 |
| `failed` | 실행 중 실패 |
| `rejected` | 수행하지 않음 |

#### reason (`failed` / `rejected`)

| 값 | 상황 | `must_complete` 명령에 사용 |
|----|------|------|
| `schema_invalid` | 페이로드 규격 위반 | 가능 |
| `capability_not_whitelisted:{name}` | 미지원 capability | 가능 |
| `robot_id_mismatch` | 대상 로봇 불일치 | 가능 |
| `expired` | `expires_at` 경과 | 가능 |
| `estop_engaged` / `estop_fence` | 비상정지 상태 | 가능 |
| `unsafe_proximity` | 사람에 근접해 이동 불가 | 가능 |
| `unstable_posture` | 균형 미확보(이족보행) | 가능 |
| `obstacle_blocked` | 경로 물리적 차단 | 가능 |
| `low_battery` | 배터리 임계 이하 | 가능 |
| `cloud_unavailable` | 대화계 capability 한정, 클라우드 경로 단절 | 가능 |
| `preempted_by_safety` | `priority: safety` 명령에 선점됨 | — |
| `cancelled` / `cancelled_by_stop` | `stop`으로 취소됨 | — |
| `agent_declined` | 로봇 자율 판단에 의한 거절 | 불가 (`priority: llm` 전용) |

> `must_complete: true` 명령은 위 표에서 "가능"으로 표시된 사유로만 거절한다. 관람객과 교감 중이라는 이유로는 거절하지 않으며, 현재 발화를 문장 단위로 마무리한 뒤(최대 3 s) `started`를 회신하고 수행한다.

#### 예시

```json
{
  "session_id": "abc123",
  "command_id": "01K3QF8XW2N4V7B0YJ5R6T8ZAB",
  "robot_id": "REX",
  "status": "completed",
  "reason": null,
  "result": { "duration_s": 4.1 },
  "timestamp": "2026-08-22T10:16:04.310Z"
}
```

---

## QoS / 기타 설정

| 항목 | 내용 |
|------|------|
| QoS | REQUEST 1 / RESPONSE 1 |
| Retain | REQUEST false / RESPONSE false |
| 세션 | `clean_session=false`, `client_id = rex-agent-REX` (연결 단절 중 명령은 브로커가 보관) |
| 응답 시간 | `command` 수신 → `accepted` 200 ms 이내 |
| 중복 `command_id` | 재실행하지 않고 현재 status를 ack로 재발행 |
| 중복 envelope `id` | 전송 계층 중복으로 간주하고 무시 (최근 1024개 캐시) |
| 명령 큐 | 단일 우선순위 큐 `safety > operator > llm` |
| 시간 표기 | RFC3339 UTC, 밀리초, 명시적 `Z` |
| 비-envelope 페이로드 | 파싱 실패로 drop, ack 하지 않음 |
| 인증 | `MQTT_USERNAME` / `MQTT_PASSWORD` |

---

## 비고

### CloudEvents envelope

REQUEST·RESPONSE 모두 아래 형태로 감싼다. 구독 측은 `data.*`로 읽는다.

```json
{
  "specversion": "1.0",
  "type": "robot.command",
  "source": "/services/orchestrator",
  "id": "01K3QF8XW2N4V7B0YJ5R6T8ZAC",
  "time": "2026-08-22T10:15:03.412Z",
  "subject": "robot/REX",
  "datacontenttype": "application/json",
  "data": { }
}
```

| `type` | 대상 토픽 |
|--------|-----------|
| `robot.command` | `robot/REX/command` |
| `robot.ack` | `robot/REX/ack` |

### 연관 토픽

| 토픽 | 방향 | QoS | Retain | 설명 |
|------|------|-----|--------|------|
| `robot/REX/state` | 발행 | 0 | true | 1 Hz 상태 스냅샷. availability는 `data.connection`(online/offline) + LWT로 표현 |
| `robot/REX/fault` | 발행 | 1 | true | 고장 발생/해소. `critical` 발생 시 진행·대기 명령을 정리해 회신 |
| `robot/REX/event` | 발행 | 1 | false | 로봇이 감지한 이벤트(터치·사용자 감지 등) |
| `robot/REX/capabilities` | 발행 | 1 | true | 부팅 시 1회, 지원 capability 선언 |
| `safety/estop` | 구독 | 2 | true | 전역 비상정지. 거절 불가 |
| `system/heartbeat/rex-agent` | 발행 | 0 | true | 10 s 주기 |

### 확인 필요 사항

- `robot/{id}/command` 토픽의 방향(중앙 → 로봇)이 오케스트레이션 서버 설계와 일치하는지 확인. 불일치 시 `robot/REX/inbox`로 분리 제안
- `zone_id` 명명 규칙 확정 — `goto` params와 부스 존 이름이 같은 어휘를 사용해야 함
- `robot_id`를 대문자 `REX`로 등록 가능한지 확인
- 프로덕션 브로커 주소·인증 방식 확정
