# 반려로봇 제어 MQTT 스키마

> 카이스트팀(REX) 작성. 모든 메시지는 CloudEvents 1.0 envelope으로 감싼다.

---

## 목차

- [개요](#개요)
- [채널 모델](#채널-모델)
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
| 최종 수정일 | 2026-08-29 |
| robot_id | `REX` |
| envelope | CloudEvents 1.0 (`specversion`, `type`, `source`, `id`, `time`, `subject`, `data`) |

### 토픽 목록

| 구분 | Topic | 방향 | 설명 |
|------|-------|------|------|
| REQUEST | `robot/REX/command` | 서버 → 반려로봇 | 반려로봇 제어 명령 전송 |
| RESPONSE | `robot/REX/ack` | 반려로봇 → 서버 | 반려로봇 제어 결과 수신 |

---

## 채널 모델

반려로봇은 물리 자원을 5개 **채널**로 나누어 관리한다. `capability` 값에 따라 점유
채널이 결정되며, **REQUEST 페이로드에 채널을 명시하지 않는다.**

| 채널 | 물리 자원 | 동시 실행 |
|------|-----------|-----------|
| `locomotion` | 하체·전신 | **동시 1개만** |
| `gaze` | 목·시선 | 하체가 유휴일 때만 |
| `led` | LED·귀 | 항상 병렬 |
| `audio` | 스피커 | 항상 병렬 |
| `projection` | 프로젝터 | 항상 병렬 (정지 자세 권장) |

### 채널별 규칙

**`locomotion` — 배타**

전신 RL 정책이 하체를 점유하므로 한 번에 하나만 수행한다. 서버는 직전 명령의
`completed` 를 확인한 뒤 다음 하체 명령을 보내는 것을 기본 흐름으로 한다.

수행 중에 다른 하체 명령이 도착하면 **거절하지 않고 큐에 보관했다가 순차 실행**한다.
단 `expires_at` 이 경과하면 큐에서 꺼낼 때 `rejected(expired)` 로 회신한다.
`priority: safety` 명령은 진행 중 동작을 즉시 선점한다.

**`gaze` — 조건부 병렬**

정지 자세(서기·앉기 등 `locomotion` 채널 유휴 상태)에서는 하체와 병렬로 수행한다.

이동·춤·감정표현모션·복합 연출 시퀀스 수행 중에는 **RL 정책이 머리까지 점유**하므로
시선을 따로 제어할 수 없다. 이때 도착한 `look_at` 은 **수락하되 실제 시선 이동은
수행하지 않고 `completed` 로 종료**한다. 서버 흐름을 막지 않기 위한 처리이며,
구분이 필요하면 `result.applied` 로 확인한다.

```json
{ "status": "completed", "result": { "applied": false, "reason": "locomotion_active" } }
```

**`led` / `audio` — 항상 병렬**

어떤 하체 동작 중에도 수행 가능하다. 같은 채널에 명령이 겹쳐 도착하면 로봇이 이를
보관해 두고, **표현 계층이 결합 방식(중첩·순차·생략)을 자율 판단**해 실행한다.
로봇이 표현을 재해석하는 기존 원칙(`context.reason`, `context.utterance_hint`)과 동일한
맥락이다.

**`projection` — 병렬 가능**

병렬 수행에 제약은 없으나, 이동 중에는 투사면이 흔들려 표현이 무너지므로
**정지 자세에서 사용할 것을 권장**한다. 시나리오 설계 시 `sit` / `stand` 이후에
배치하는 것을 권한다.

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

| capability | 채널 | params | 설명 |
|------------|------|--------|------|
| `stop` | 전 채널 | `channel`, `command_id`, `scenario_id` (모두 선택) | 정지·취소. 미지정 시 **전 채널** 중단 |
| `say` | `audio` | `text`, `emotion`, `interrupt` | 발화. `voice_id`로 TTS 화자 선택|
| `converse` | `audio` | `topic`, `goal`, `max_turns` | 대화 세션 |
| `remind` | `audio` | `subject`, `when`, `repeat` | 리마인드 |
| `led` | `led` | `pattern`, `color`, `duration_s` | LED 표현 |
| `look_at` | `gaze` | `target_pos{x,y}` | 시선 이동 |
| `project` | `projection` | `content_id`, `surface` | 프로젝션 |
| `sit` / `stand` | `locomotion` | — | 자세 전환 |
| `goto` | `locomotion` | `x`,`y`,`yaw`,`velocity_max` 또는 `zone_id` | 지정 위치 이동 |
| `approach` | `locomotion` | `target`, `stop_distance_m` | 대상에게 접근 |
| `wander` | `locomotion` | `zone_id`, `duration_s` | 지정 존 내 자율 배회 |
| `dock` | `locomotion` | — | 충전 복귀 |
| `dance` | `locomotion` | `bpm`, `duration_s` | 춤 |
| `express_emotion` | `locomotion` | `label`, `intensity`, `duration_s` | 감정 표현 모션 |
| `gesture` | `locomotion` | `name`, `repeat` | 제스처 재생 |
| `mimic_pose` | `locomotion` | `duration_s` | 사용자 포즈 모방 |
| `greet` | `locomotion` + `audio` | `target`, `style` | 맞이 인터랙션 |
| `show` | `locomotion` + `gaze` (+연출에 따라 `audio`·`led`·`projection`) | `program`, `zone_id` | 복합 연출 시퀀스 |

> 실제 지원 목록은 `robot/REX/capabilities`(retained)에 선언된다. 시나리오는 해당 토픽에 선언된 값만 사용한다.

#### `say` voice 선택

`say` 명령은 `params.voice_id`를 통해 발화 화자를 선택할 수 있다.
`voice_id`는 `say` capability에만 적용하며 다른 capability에는 영향을 주지 않는다.

| voice_id | TTS speaker | 설명 |
|----------|-------------|------|
| `sohee` | `Sohee` | Qwen CustomVoice Sohee |
| `serena` | `Serena` | Qwen CustomVoice Serena |
| `vivian` | `Vivian` | Qwen CustomVoice Vivian |
| `eric` | `Eric` | Qwen CustomVoice Eric |

`voice_id`는 선택 필드이며 생략 시 REX 기본 화자를 사용한다.
지원하지 않는 값이 전달되면 `rejected(schema_invalid)`로 응답한다.
화자 선택은 해당 `say` command에만 적용하며 이후 명령의 기본 화자를 변경하지 않는다.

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

##### `say` + `voice_id` 예시

```json
{
  "session_id": "abc123",
  "command_id": "01KVOICE00000000000000001",
  "robot_id": "REX",
  "capability": "say",
  "params": {
    "text": "안녕하세요. 저는 REX예요!",
    "voice_id": "sohee",
    "emotion": "happy",
    "interrupt": false
  },
  "priority": "operator",
  "expires_at": "2026-09-20T07:00:00.000Z",
  "context": {
    "scenario_id": "SCN-VOICE-TEST-01",
    "step_index": 1,
    "reason": "REX 음성 화자 선택 테스트",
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
| `status` | string | Y | `accepted` \| `queued` \| `started` \| `completed` \| `failed` \| `rejected` |
| `reason` | string \| null | N | `failed` / `rejected` 시 사유 코드 |
| `result` | object \| null | N | `completed` 시 결과 (예: `{"applied": false}`) |
| `timestamp` | string | Y | RFC3339 UTC, 밀리초 |

#### status

| 값 | 의미 |
|----|------|
| `accepted` | 명령 수신·큐 투입 (수신 후 200 ms 이내 발행) |
| `queued` | `locomotion` 채널이 사용 중이라 대기열에 보관. 앞 동작 종료 후 `started` 발행 |
| `started` | 실제 실행 시작 |
| `completed` | 정상 완료. **다음 하체 명령 전송의 트리거로 사용** |
| `failed` | 실행 중 실패 |
| `rejected` | 수행하지 않음 |

> `locomotion` 채널이 비어 있으면 `accepted → started → completed`,
> 사용 중이면 `accepted → queued → started → completed` 순으로 발행된다.

#### reason (`failed` / `rejected`)

| 값 | 상황 | `must_complete` 명령에 사용 |
|----|------|------|
| `schema_invalid` | 페이로드 규격 위반 | 가능 |
| `capability_not_whitelisted:{name}` | 미지원 capability | 가능 |
| `robot_id_mismatch` | 대상 로봇 불일치 | 가능 |
| `expired` | `expires_at` 경과 (대기 중 만료 포함) | 가능 |
| `queue_full:{channel}` | 해당 채널 대기열 초과 | 가능 |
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
| 명령 큐 | **채널별 독립 큐.** `locomotion` 은 배타·순차, 나머지는 병렬. 각 큐 안에서 `safety > operator > llm` |
| 병렬 채널 결합 | `led` / `audio` 는 로봇 표현 계층이 중첩·순차·생략을 자율 판단 |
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
| `robot/REX/state` | 발행 | 0 | true | 1 Hz 상태 스냅샷. 채널별 점유 상태(`data.channels`) 포함. availability는 `data.connection`(online/offline) + LWT로 표현 |
| `robot/REX/fault` | 발행 | 1 | true | 고장 발생/해소. `critical` 발생 시 진행·대기 명령을 정리해 회신 |
| `robot/REX/event` | 발행 | 1 | false | 로봇이 감지한 이벤트(터치·사용자 감지 등) |
| `robot/REX/capabilities` | 발행 | 1 | true | 부팅 시 1회, 지원 capability와 채널 매핑 선언 |
| `safety/estop` | 구독 | 2 | true | 전역 비상정지. 거절 불가 |
| `system/heartbeat/rex-agent` | 발행 | 0 | true | 10 s 주기 |

### 확인 필요 사항

- **`gaze` 채널의 병렬 허용 조건은 RL 정책 학습 결과에 따라 변경될 수 있다.** 하체 동작
  중에도 시선을 독립 제어할 수 있게 되면 위 제약이 완화되며, 변경이 확정되기 전에
  미리 공유할 예정
- `robot/{id}/command` 토픽의 방향(중앙 → 로봇)이 오케스트레이션 서버 설계와 일치하는지 확인. 불일치 시 `robot/REX/inbox`로 분리 제안
- `zone_id` 명명 규칙 확정 — `goto` params와 부스 존 이름이 같은 어휘를 사용해야 함
- `robot_id`를 대문자 `REX`로 등록 가능한지 확인
- 프로덕션 브로커 주소·인증 방식 확정
