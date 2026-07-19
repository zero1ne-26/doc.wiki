# Future Car MQTT 스키마

> 이 문서는 Future Car 팀이 작성합니다.
> **REQUEST 계약**은 오케스트레이션 서버 팀의 MQTT 토픽 명세서(Notion, 2026-07-12) 기준입니다.
> **RESPONSE 계약**은 Future Car 구현(FastAPI + paho-mqtt + 상태머신) 기준 초안이며, 오케스트레이터·태블릿 팀과 합의가 필요합니다.

---

## 목차

- [개요](#개요)
- [토픽 목록](#토픽-목록)
- [REQUEST (`future-vehicle/request`)](#request-future-vehiclerequest)
  - [1. plan (서버 → 미래차)](#1-plan-서버--미래차)
  - [2. enter](#2-enter)
  - [3. start](#3-start)
  - [4. context_action](#4-context_action)
  - [5. advance](#5-advance)
  - [6. exit](#6-exit)
- [RESPONSE (`future-vehicle/response`)](#response-future-vehicleresponse)
  - [1. state](#1-state)
  - [2. reaction](#2-reaction)
- [시퀀스 예시](#시퀀스-예시)
- [QoS / 기타 설정](#qos--기타-설정)
- [비고 · 합의 필요 항목](#비고--합의-필요-항목)

---

## 개요

| 항목 | 내용 |
|------|------|
| 브로커 | `tcp://127.0.0.1:1883` (기본값, 환경변수 `MQTT_BROKER_URL`로 변경) |
| 페이로드 | 평문 JSON, `snake_case`, `sessionId`는 **토픽 경로**에 (페이로드에는 생략) |
| 분기 방식 | 서비스별 **request/response 2토픽 + `type` 필드** |
| 제공값 | `session_id` — 페르소나 생성(=로그인) 시 오케스트레이션 서버가 발급하는 `users.id` (TSID 20자) |
| 미래차 구독 | `orchestration/+/future-vehicle/request` (와일드카드 — `session_id`는 토픽에서 추출) |
| MQTT 단일 접속 주체 | 미래차 **FastAPI 서버**(`paho-mqtt`). 브라우저(client 모니터)는 MQTT 미접속 → 서버가 WebSocket(`/ws/futurecar/{session_id}`)으로 중계 |
| 작성 주체 | Future Car 팀 |
| 최종 수정일 | 2026-07-19 |

---

## 토픽 목록

| 구분 | Topic | 방향 | QoS | Retained | 설명 |
|------|-------|------|-----|----------|------|
| REQUEST | `orchestration/{sessionId}/future-vehicle/request` | 서버·태블릿 → 미래차 | 1 | - | `type`: `plan` · `enter` · `start` · `context_action` · `advance` · `exit` |
| RESPONSE | `orchestration/{sessionId}/future-vehicle/response` | 미래차 → 태블릿·(서버) | 1 | `state`는 retain 권장 | `type`: `state` · `reaction` |

> `orchestration/#` 하위라 현 브로커 ACL(미래차 계정 `future-car` = `homeassistant`/`fe-viewer`와 동일, `orchestration/#` readwrite)로 **그대로 통과 — ACL 변경 불필요**.

---

## REQUEST (`future-vehicle/request`)

`type` 필드로 분기한다. 서버가 발행하는 `plan` 1종과, 태블릿(또는 CCTV/서버)이 발행하는 조작 트리거 5종으로 구성된다.

### 1. plan (서버 → 미래차)

전시 참여자가 페르소나 설정을 완료하면, 서버가 미래차에 **전체 경로(plan) 데이터를 1회 발행**한다. 미래차는 이를 받아 인카 연출을 사전 준비한다.

- **발행 주체:** 오케스트레이션 서버
- **시점:** 사용자 페르소나 생성 시점

**Payload**

```json
{
  "type": "plan",
  "plan": {
    "persona": {
      "id": 12,
      "name": "지호",
      "summary": "야근 잦은 개발자"
    },
    "stops": [
      {
        "step": 1,
        "kind": "waypoint",
        "place": "회사",
        "contexts": [
          {
            "context_id": "c1",
            "kind": "meeting_doc",
            "title": "오전 회의록",
            "payload": {}
          }
        ]
      },
      {
        "step": 2,
        "kind": "charging",
        "place": "충전소",
        "fixed": true,
        "contexts": []
      },
      {
        "step": 3,
        "kind": "waypoint",
        "place": "마트",
        "contexts": [
          {
            "context_id": "c3",
            "kind": "grocery",
            "title": "장보기 목록",
            "payload": {}
          }
        ]
      },
      {
        "step": 4,
        "kind": "destination",
        "place": "집",
        "contexts": [
          {
            "context_id": "c4",
            "kind": "schedule",
            "title": "내일 일정",
            "payload": {}
          }
        ]
      }
    ]
  }
}
```

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `type` | string | Y | `"plan"` 고정 |
| `plan.persona.id` | integer | Y | 페르소나 ID |
| `plan.persona.name` | string | Y | 페르소나 이름 |
| `plan.persona.summary` | string | Y | 페르소나 한줄 요약 |
| `plan.stops[]` | array | Y | 정차지(step) 목록. 충전소 포함 총 4개 |
| `stops[].step` | integer | Y | 스텝 번호 (1~4) |
| `stops[].kind` | string | Y | `waypoint` \| `charging` \| `destination` |
| `stops[].place` | string | Y | 장소명 |
| `stops[].fixed` | boolean | N | 고정 스텝 여부 (충전소 `step2`는 `true`) |
| `stops[].contexts[]` | array | Y | 해당 스텝에서 조작 가능한 컨텍스트 목록 |
| `contexts[].context_id` | string | Y | 컨텍스트 식별자 |
| `contexts[].kind` | string | Y | `meeting_doc` \| `grocery` \| `schedule` … |
| `contexts[].title` | string | Y | 컨텍스트 표시 제목 |
| `contexts[].payload` | object | N | 컨텍스트 부가 데이터 |

### 2. enter

미래차 공간에 **입장할 때** 발행한다. → 미래차는 대기화면(step0)으로 전환.

- **발행 주체:** ⬜ 미정 — `tablet` \| `oc-server` \| `cctv` 중 확정 필요
- **수신 주체:** 미래차

```json
{ "type": "enter" }
```

### 3. start

미래차 **주행을 시작**할 때 발행한다. → 미래차는 step1(경유지1)로 이동.

- **발행 주체:** 태블릿 · **수신 주체:** 미래차

```json
{ "type": "start" }
```

### 4. context_action

각 step(1~4)에서 사용자가 **컨텍스트 액션**(회의록 열람, 장보기 확인 등)을 태블릿으로 인터랙션할 때 발행한다.

- **발행 주체:** 태블릿 · **수신 주체:** 미래차

```json
{ "type": "context_action", "context_id": "c1", "action_kind": "open_meeting_doc" }
```

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `type` | string | Y | `"context_action"` 고정 |
| `context_id` | string | Y | `plan`의 `contexts[].context_id` |
| `action_kind` | string | Y | `open_meeting_doc` \| `pick_grocery` \| `check_schedule` … |

### 5. advance

**다음 step으로 이동**하고 싶을 때 발행한다. → 미래차는 다음 step으로 이동(충전소·경유지2·목적지 공통).

- **발행 주체:** 태블릿 · **수신 주체:** 미래차

```json
{ "type": "advance" }
```

### 6. exit

step4 도착 후 **하차**할 때 발행한다. → 미래차 구간 종료.

- **발행 주체:** 태블릿 · **수신 주체:** 미래차

```json
{ "type": "exit" }
```

---

## RESPONSE (`future-vehicle/response`)

> ⚠️ Notion 정본에는 RESPONSE 페이로드가 비어 있습니다. 아래는 **Future Car 구현 기준 초안**(상태머신 + 인카 LLM 연출)이며, 오케스트레이터·태블릿 팀과 합의 후 확정합니다.

### 1. state

미래차가 상태 전이 후 발행한다. 태블릿은 `next`로 주 버튼을, `contexts`로 컨텍스트 UI를 렌더한다.

- **발행 주체:** 미래차 · **수신 주체:** 태블릿·(서버) · **retain 권장**

```json
{
  "type": "state",
  "step": 2,
  "phase": "waiting",
  "scene": "충전소 주차",
  "stop": {},
  "contexts": [],
  "next": "advance"
}
```

| 필드 | 타입 | 설명 |
|------|------|------|
| `type` | string | `"state"` 고정 |
| `step` | integer | 현재 스텝 (0~4) |
| `phase` | string | `waiting` \| `driving` \| `arrived` \| `done` |
| `scene` | string | 현재 주행/대기 씬 라벨 |
| `stop` | object | 현재 stop 객체 |
| `contexts` | array | 현재 스텝에서 조작 가능한 컨텍스트 |
| `next` | string \| null | 태블릿 주 버튼 판단: `start` \| `advance` \| `exit` \| `null` |

### 2. reaction

사용자의 컨텍스트 조작에 대한 **미래차 모니터 대사**(미래차 자체 LLM 생성). 컨텍스트 원문(회의록 내용 등)은 태블릿 화면에만 표시하고, 미래차 모니터에는 `reaction` 대사만 표시한다.

- **발행 주체:** 미래차 · **수신 주체:** 태블릿·미래차 모니터

```json
{
  "type": "reaction",
  "step": 3,
  "context_id": "c3",
  "message": "장보기 목록 확인하셨네요. 도착 전에 정리해 둘게요.",
  "component": "ai_suggest_left",
  "voice_key": "s3://..."
}
```

---

## 시퀀스 예시

```
1. plan           서버 → 미래차   차량 전체 경로 데이터 발행 (페르소나 생성 시점)
2. enter          cctv/서버 → 미래차   입장 상태 업데이트 (차량공간 진입 시점)
3. start          태블릿 → 미래차   주행 시작 (step1로 이동)
4. context_action 태블릿 → 미래차   컨텍스트 행동 (회의록 열람 등)
5. advance        태블릿 → 미래차   다음 스텝 이동 (step2 충전소 — 고정)
6. advance        태블릿 → 미래차   다음 스텝 이동 (step3)
7. context_action 태블릿 → 미래차   컨텍스트 행동 (장보기 목록 확인 등)
8. advance        태블릿 → 미래차   다음 스텝 이동 (step4 목적지)
9. exit           태블릿 → 미래차   하차
```

각 주행 전환은 태블릿 **승인 트리거**로 게이트된다(미래차가 현재 step 상태를 보유하는 상태머신). 태블릿은 리모컨(트리거 발행 + `response` 수신으로 UI 갱신) 역할이다.

---

## QoS / 기타 설정

| 항목 | 내용 |
|------|------|
| QoS | 1 (모든 토픽) |
| Retain | `future-vehicle/response`의 `state` 권장 (신규 구독자 즉시 최신 상태 획득) |
| 페이로드 | 평문 JSON · `snake_case` · `sessionId`는 토픽 경로 |
| 연결 옵션 | `CleanSession=false`, AutoReconnect, ResumeSubs |
| 미래차 계정 | user `future-car` (ACL = `homeassistant`/`fe-viewer` 동급) |

---

## 비고 · 합의 필요 항목

- ⬜ **명칭 정합** — 본 문서(정본, Notion 기준)는 토픽 `future-vehicle` / 하차 타입 `exit`. Future Car 내부 통합문서는 `futurecar` / `disembark`를 사용 중 → **양측 통일 필요**.
- ⬜ **`enter` 발행 주체** — 태블릿 버튼 vs CCTV `vision/zone/enter(zone=vehicle)` vs 서버 중 확정 필요. (현재 어느 레포에도 배선 없음)
- ⬜ **`session_id` 전달** — 미래차는 `orchestration/+/future-vehicle/request` 와일드카드 구독으로 토픽에서 추출. `plan` 페이로드에 `session_id` 포함 여부 확인 필요.
- ⬜ **`exit`(하차) 이후** 다음 공간 전환 신호의 주체/토픽 확정 필요.
- ⬜ **RESPONSE 스키마 확정** — 위 `state`/`reaction`은 Future Car 구현 초안. 오케스트레이터·태블릿 합의 후 AsyncAPI(`Orchestration MQTT API`)에 `future-vehicle` 채널로 반영.
- ℹ️ **ACL** — `vehicle/#` 토픽은 브로커 ACL에 존재하지 않음. `orchestration/{sessionId}/future-vehicle/*`는 `orchestration/#` 하위라 현 ACL로 통과.
