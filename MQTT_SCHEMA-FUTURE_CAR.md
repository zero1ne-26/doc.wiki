# Future Car MQTT 스키마 (main-2026)

> 이 문서는 Future Car 팀이 작성합니다.
> **위키 `MQTT_SCHEMA-FUTURE_CAR`(2026-07-19판)를 `main-2026` 실제 구현 기준으로 갱신한 것**입니다.
> 초안이 아니라 **현재 배포되어 도는 코드**를 기술합니다 — 스키마와 코드가 어긋나면 코드가 정본입니다.

- 대상 구현: `zer01ne-future-car-server` 브랜치 `main-2026`
- 배포: Mac Studio (Tailscale) · FastAPI + paho-mqtt
- 최종 수정일: 2026-08-23 (상호작용 지도·구현 스펙 링크 추가)

---

## 한눈에 — 미래차는 누구와 무엇을 주고받나

```
            plan · dashboard · me · ai/response            enter · exit
   OC  ───────────────────────────────────────▶  미래차  ◀──────────────  태블릿
   OC  ◀──────────────────────────────────────  미래차  ──────────────▶  태블릿
            task/complete · ai/mode                    state · route · step · error · ai/response(질문) · ai/suggestions
```

| 상대 | 미래차가 **받는** 것 | 미래차가 **보내는** 것 |
|---|---|---|
| **OC** | `plan`(페르소나·장소 카탈로그) · `dashboard`(차 앞뒤 장소·태스크) · `me`(동행자 프롬프트) · `ai/response`(관람객 발화) | `task/complete` · `ai/mode` |
| **태블릿** | `enter` · `exit` | `state` · `route` · `step` · `error` · **`ai/response`·`ai/suggestions`(채팅 질문과 답 후보 — 직접 발행)** |

즉 **데이터는 OC 에서 받고, 조작은 태블릿에서 받고, 결과는 양쪽에 보낸다.** OC 와의 상호작용이 적은 게 아니라
"받는 것 4, 보내는 것 2~3" 으로 오히려 OC 쪽이 더 많다. 태블릿과는 요청 2종·응답 4종이 전부다.

**구현 스펙(담당자 전달용)**: [OC](FUTURE_CAR-SPEC-OC) · [tablet-fe](FUTURE_CAR-SPEC-TABLET)

## 목차

- [0. 2026-07-19판 대비 변경점](#0-2026-07-19판-대비-변경점)
- [1. 개요](#1-개요)
- [2. 토픽 목록](#2-토픽-목록)
- [3. REQUEST (`future-car/request`)](#3-request-future-carrequest)
- [4. DASHBOARD (`orchestration/{sessionId}/dashboard`)](#4-dashboard-orchestrationsessioniddashboard)
- [5. RESPONSE (`future-car/response`)](#5-response-future-carresponse)
- [6. 비-MQTT 인바운드 — 렌더 완료 보고](#6-비-mqtt-인바운드--렌더-완료-보고)
- [7. 상태머신 (phase)](#7-상태머신-phase)
- [8. 시퀀스 예시](#8-시퀀스-예시)
- [9. tablet-fc 연동 가이드](#9-tablet-fc-연동-가이드)
- [10. QoS · retain · 기타 설정](#10-qos--retain--기타-설정)
- [11. 남은 합의 항목](#11-남은-합의-항목)

---

## 0. 2026-07-19판 대비 변경점

먼저 읽어야 하는 부분입니다. 기존 문서를 알고 계신 분은 여기만 봐도 차이를 알 수 있습니다.

| # | 항목 | 2026-07-19판 | main-2026 (현재) |
|---|---|---|---|
| 1 | RESPONSE 타입 | `state` · `reaction` 2종 | **`state` · `step` · `error` 3종**. `reaction` 은 계약에 남아있으나 **발행하지 않음** |
| 2 | 스텝 콘텐츠 전달 | 명시 없음 | **`step` 메시지가 주력**. 미래차 화면이 재생할 연출 데이터(`data`)를 통째로 실어 보냄 |
| 3 | `plan.stops` | 스텝 수·장소를 결정 | **생성 입력으로 쓰지 않음.** `plan.persona` 만 사용, 스텝 수는 **4개 고정** |
| 4 | 여정 소재 | `plan.stops[].place` | **`orchestration/{sid}/dashboard` 토픽**에서 차 위치의 이전/다음 장소·태스크를 추출 |
| 5 | `start` | 독립 트리거 (step1 진입) | **폐기.** 진행은 `advance` 로 통일. 아웃바운드(`NextAction`)에서는 제거했고, 인바운드만 별칭으로 받아준다 |
| 6 | `context_action` | 미래차가 `reaction` 생성 | **no-op.** 수신해도 아무 동작 없음(디스패치 안정성 위해 핸들러만 유지) |
| 7 | `phase=arrived` 진입 | 미정 | **미래차 화면의 렌더 완료 보고**로 진입 (아래 6장) |
| 8 | retained `request` | 언급 없음 | **retain 재전송분은 무시.** 서버 재시작 시 과거 세션 대량 재생성을 막기 위함 (아래 3장 ⚠️) |
| 9 | `state` 필드 | — | **`prev_place` · `next_place` 추가** (대기 화면이 "어디서 왔는지"를 표시) |
| 10 | 에러 통지 | 없음 | `error` 타입 + 코드 4종 |
| 11 | **진행 트리거** | 태블릿 `advance` 버튼 | **관람객 발화**(`ai/response.transcript`). `advance` 폐기 — 태블릿은 `enter`·`exit` 만 보낸다 |
| 12 | 스텝 생성 시점 | plan 수신 직후 4개 일괄 | **발화가 도착할 때 하나씩.** 미리 만들지 않는다 |
| 13 | 태블릿 채팅 | 무관 | 미래차가 `ai/request` 로 질문을 띄우고 `ai/response` 를 구독한다 |
| 14 | RESPONSE 타입 | 3종 | **+ `route`** (이번 구간의 출발/도착 stop_id) |
| 15 | `state.next` | `advance` \| `exit` | **`exit` 하나.** 마지막 스텝 도착 때만 실린다 |
| 16 | 구독 토픽 | request · dashboard | **+ `ai/response` · `me`** |
| 17 | 차량 태스크 | 제목만 소재로 사용 | **step 당 1개씩 AI 가 골라 수행**(서버는 완료분을 빼서 중복 방지)하고 `task/complete` 로 완료 발행 |
| 18 | step4 질문 | 있음 | **없음.** 마지막 step 뒤에는 질문을 띄우지 않는다 |
| 19 | `ai/request` | 지시문 동봉 | **`passthrough: true`** 플래그 추가 (OC 구현 요청 중) |

---

## 1. 개요

| 항목 | 내용 |
|---|---|
| 브로커 | `MQTT_BROKER_URL` (기본 `tcp://127.0.0.1:1883`) |
| 계정 | user `future-car` / `MQTT_USERNAME`·`MQTT_PASSWORD` 로 오버라이드 |
| client_id | `future-car` (`MQTT_CLIENT_ID`) — ⚠️ 아래 주의 참고 |
| 페이로드 | 평문 JSON · `snake_case` · `session_id` 는 **토픽 경로에만** (페이로드에 없음) |
| 분기 방식 | request/response 2토픽 + `type` 필드 |
| MQTT 접속 주체 | 미래차 **FastAPI 서버 1개**. 브라우저(전시 화면 `/ambient`)는 MQTT 미접속 → 서버가 WebSocket 으로 중계 |
| 스텝 수 | **4 고정** (`STEP_COUNT = 4`). `plan.stops` 개수와 무관 |

> ⚠️ **client_id 충돌 주의.** 같은 `client_id` 로 두 인스턴스가 붙으면 브로커가 먼저 붙은 쪽을 끊습니다(`session taken over`). 로컬 개발 서버를 띄울 땐 반드시 `MQTT_CLIENT_ID` 를 다르게 주세요. 증상은 "메시지가 조용히 사라짐"이라 원인을 찾기 어렵습니다.

---

## 2. 토픽 목록

| 구분 | Topic | 방향 | QoS | Retain | 설명 |
|---|---|---|---|---|---|
| REQUEST | `orchestration/{sessionId}/future-car/request` | OC·태블릿 → 미래차 | 1 | OC 가 `plan` 을 retain 발행 중 | `type`: `plan` · `enter` · `exit` (`start`·`advance` 폐기·별칭 · `context_action` no-op) |
| RESPONSE | `orchestration/{sessionId}/future-car/response` | 미래차 → 태블릿·OC | 1 | `state` 만 retain=true | `type`: `state` · `route` · `step` · `error` |
| DASHBOARD | `orchestration/{sessionId}/dashboard` | OC → 전체 | 1 | retain=true | 방문자의 **모든** 장소·태스크. 미래차는 **구독만** |
| ME | `orchestration/{sessionId}/me` | OC → 전체 | 1 | retain=true | `ai_companion.prompt` — 스텝 생성 프롬프트 앞에 붙일 인격. **구독만** |
| AI RESPONSE | `orchestration/{sessionId}/ai/response` | OC → 전체 **+ 미래차 → 태블릿** | 1 | false | OC 발행분: `transcript` = 관람객 발화(STT) → 미래차가 스텝 재료로. **미래차 발행분**: `message` = 채팅에 띄울 질문(A′) |
| AI SUGGESTIONS | `orchestration/{sessionId}/ai/suggestions` | 미래차 → 태블릿 | 1 | false | 미래차 질문에 대한 답 후보 칩 2개 |
| AI MODE | `orchestration/{sessionId}/ai/mode` | 미래차 → OC | 1 | **true** | `enter` 직후 `{"mode":"car","ttl_sec":1800}`, `exit` 직후 `{"mode":"chat"}` (OC 구현 대기) |
| TASK COMPLETE | `orchestration/{sessionId}/task/complete` | 미래차 → OC | 1 | false | `{"task_id"}` — 차량 태스크 완료. 태블릿이 보내는 것과 동일 페이로드. OC 가 `dashboard`·`point` 재발행 |

구독은 전부 와일드카드다 — `session_id` 는 토픽에서 추출한다.

```
orchestration/+/future-car/request
orchestration/+/dashboard
orchestration/+/me
orchestration/+/ai/response
```

---

## 3. REQUEST (`future-car/request`)

### ⚠️ retained 재전송분은 무시합니다

OC 가 `plan` 을 `retain=true` 로 발행합니다. 그러면 **미래차 서버가 재시작해 재구독하는 순간 브로커가 과거 방문자들의 plan 을 전부 다시 보냅니다.** 그대로 처리하면 세션마다 4스텝씩 LLM 재생성이 돌아, 재배포 1회에 36세션 × 4 ≈ **144회 호출**이 발생합니다(실측).

그래서 **`retain` 플래그가 선 REQUEST 메시지는 전부 버립니다.**

이게 라이브 발행을 막지 않는 이유: MQTT 명세상 retain 플래그는 **새 구독의 결과로 재전송될 때만** 세워집니다. 이미 구독 중인 클라이언트에게 실시간으로 배달되는 메시지에는 서지 않습니다. 즉 **OC 는 지금처럼 `retain=true` 로 계속 발행하면 되고**, 정상 여정은 그대로 처리됩니다.

### 3-1. `plan` (OC → 미래차)

페르소나 생성 완료 시 1회 발행. 미래차는 이걸 받는 즉시 백그라운드로 4스텝을 순차 생성합니다.

```json
{
  "type": "plan",
  "plan": {
    "persona": { "id": 12, "name": "지호", "summary": "야근 잦은 개발자" },
    "stops": []
  }
}
```

| 필드 | 타입 | 필수 | 미래차가 쓰는가 |
|---|---|---|---|
| `type` | string | Y | — |
| `plan.persona` | object | Y | ✅ **생성 입력.** 구조는 자유(dict 통째로 LLM 에 전달) |
| `plan.stops[]` | array | Y (빈 배열 허용) | ❌ **쓰지 않음.** 계약 호환을 위해 필드는 유지 |

- **스텝 수는 `stops` 와 무관하게 항상 4개**입니다. 전시 정책상 고정입니다.
- 여정 소재(장소·태스크)는 `stops` 가 아니라 **dashboard 토픽**에서 옵니다(4장).
- **동일 plan 재수신은 무시**합니다(값 비교). 진행 중인 여정이 리셋되지 않습니다. 단 이미 `done` 인 세션은 동일 plan 이어도 새 여정으로 다시 시작합니다 — 그러지 않으면 그 `session_id` 가 영구히 잠깁니다.
- **다른 plan 이 오면** 전체 리셋 후 처음부터 재생성합니다.

### 3-2. `enter`

미래차 공간 입장. → 대기 화면(**step0**)으로 전환. **발행 주체: 태블릿.**

```json
{ "type": "enter" }
```

응답: `state · phase=waiting` (`next` 없음)

그리고 미래차가 **곧바로 `ai/request` 로 고정 질문 "출발 할까요?" 를 발행**한다.
이 질문이 태블릿 채팅에 뜨고, 관람객이 답하면 그 답이 step1 생성의 재료가 된다.
→ 진행 흐름은 [7장](#7-상태머신-phase) 참고.

### 3-2-1. 여정 중 태블릿 채팅 — 미래차 직접 발행 + 세션 모드

**결정(2026-08-23)**: 두 부분으로 나뉜다.

**A′ — 미래차 문장은 미래차가 직접 쓴다 (적용됨, OC 작업 없음)**
미래차는 `enter` 직후와 각 step 렌더 완료 후 `orchestration/{sid}/ai/response` 에
`{ok:true, context_id, message:"질문"}` 과 `ai/suggestions {context_id, suggestions:[답 후보 2개]}` 를 직접 발행한다.
태블릿은 이미 모르는 `context_id` 의 `message` 를 AI 말풍선으로, `suggestions` 를 칩으로 그린다 — **태블릿 변경 없음.**
OC 는 이 토픽을 구독하지 않으므로 영향 없지만, 계약상 OC 가 발행자인 토픽이라 **동의**를 구한다.
거절 시 대안: `ai/request` 에 `passthrough:true`(LLM 없이 그대로) 구현 요청 — 미래차는 env 한 줄로 그 경로로 돌아간다.

**B — 세션 모드 `ai/mode` (OC 구현 요청, 미래차는 이미 발행 중)**
`enter` 직후 `{"mode":"car","ttl_sec":1800}`, `exit` 직후 `{"mode":"chat"}` (retained).
car 동안 OC 는 관람객 발화에 **STT 는 하되 LLM 답변·후속 제안을 생략**한다(`message:""`). 안전장치: TTL 만료·`exit`·`signout` 세 겹.
상세: `docs/spec-oc-future-car.md` §3. 전제 확인 필요 — 여정 중 관람객의 일반 질문에 답이 없어도 되는가.

### 3-3. `advance` · `start` (폐기 — 인바운드 별칭으로만 남음)

**둘 다 쓰지 마세요.** 스텝 진행은 버튼이 아니라 **관람객 발화**가 이끈다(7장).

- **아웃바운드에서는 완전히 제거**됐다. `NextAction` 은 `exit` 하나뿐이다.
- **인바운드는 받아준다** — 받으면 **"발화 없이 강제 진행"** 한다(현장 비상용·디버그용).
  지워버리면 구 태블릿은 아무 응답도 못 받고 멈춘다(unknown type 은 에러조차 발행하지 않음).
- 받으면 `/mqtt` 트래픽 로그에 **`deprecated`** 로 남는다. 이 기록이 더는 안 보이면 별칭을 제거해도 안전하다.
- 미래차 `/mqtt` 디버그 화면의 수동 발행에서 `advance` 는 **강제 진행 버튼**으로 여전히 쓸 수 있다.

### 3-5. `exit`

여정 종료. → 작별 화면 고정.

```json
{ "type": "exit" }
```

응답: `state · phase=done`

이후 새 `plan` 이 오기 전까지 **어떤 요청도 상태를 바꾸지 못하며**, `error · JOURNEY_ENDED` 가 돌아옵니다.

### 3-6. `context_action` (현재 no-op)

```json
{ "type": "context_action", "context_id": "c1", "action_kind": "open_meeting_doc" }
```

ambient 는 사전 생성된 `step`/`error` 로만 응답하므로 **수신해도 아무 동작이 없습니다**(로그만 남김). `reaction` 도 발행하지 않습니다.

---

## 4. DASHBOARD (`orchestration/{sessionId}/dashboard`)

OC 가 방문자의 **모든** 장소(집/공원/마트/차 …)와 태스크를 retain 발행합니다. 미래차는 구독만 하며, 여기서 **차량 부분만** 골라 스텝 생성의 여정 소재로 씁니다.

### 미래차가 읽는 부분

```json
{
  "locations": [
    { "name": "집",  "visit_order": 1, "tasks": [ { "title": "..." } ] },
    { "name": "차",  "visit_order": 2, "tasks": [ { "title": "충전소 경유" } ] },
    { "name": "마트", "visit_order": 3, "tasks": [] }
  ]
}
```

| 필드 | 용도 |
|---|---|
| `locations[].name` | **차량 장소 판별 기준.** 이름이 `차` 로 시작하면 차량으로 본다 |
| `locations[].visit_order` | 정렬 키. 차 바로 **앞/뒤 장소**를 `prev_place`/`next_place` 로 뽑는다 |
| `locations[].tasks[]` | 차에 걸린 태스크. `id`·`title`·`type`·`description`(첫 줄)·`status` 를 추려 스텝 생성에 넣는다. **step 당 1개 — 어느 것을 할지는 AI 가 고른다.** 서버는 아직 안 끝난 태스크만(`tasks_remaining`) 매 턴 넘기고, AI 가 그중 하나를 `task_key` 로 보고하면 관람객이 그 연출을 본 뒤(렌더 완료) `task/complete` 를 발행하고 다음 턴의 목록에서 뺀다 — 그래서 같은 태스크가 두 번 가지 않는다. 4 step 이라 3개면 한 step 은 태스크 없이, 5개면 하나는 남는다(몰아서 처리하지 않음). OC 의 dashboard 재발행으로 `status` 가 `done` 으로 바뀌어 돌아온다 |

### 판별 규칙과 그 이유

- **이름이 1순위 판별 기준**입니다. `id` 는 시드마다 정수/UUID 로 제각각이라 불안정합니다.
- 운영 브로커의 retain 메시지 193건을 검증한 결과 차량 장소 이름은 `차`, `차량`, `차량 - 이동` 세 변형이 관측됐습니다 → **접두사 `차`** 로 판별합니다.
- `device.name` 은 쓰지 않습니다. `Physical AI Hub` 라는 device 가 `집` 과 `차` 양쪽에 등장한 사례가 있어 신뢰할 수 없습니다.
- 접두사는 코드 배포 없이 바꿀 수 있게 `DASHBOARD_VEHICLE_PREFIXES` 환경변수(콤마 구분)로 오버라이드됩니다.

### 주의

- **차량 장소가 아예 없는 세션이 정상적으로 존재합니다** — OC 가 관람객마다 장소를 랜덤 배정하기 때문입니다. 이 경우 persona 만으로 생성하며 경고 로그를 남깁니다.
- plan 과 dashboard 는 **별도 토픽이라 도착 순서가 보장되지 않습니다.** 미래차는 생성 시점에 "그 순간 최신값"을 조회하는 방식으로 대응합니다.
- **retain 재전송분은 기록 없이 버립니다** — 구독 직후 과거 세션 200건가량이 한꺼번에 밀려와 디버그 화면의 링버퍼를 덮어쓰기 때문입니다.

---

## 5. RESPONSE (`future-car/response`)

`type` 3종입니다. 전부 같은 토픽으로 나갑니다.

### 5-1. `state` — 상태 전이 (retain=**true**)

```json
{
  "type": "state",
  "step": 2,
  "phase": "arrived",
  "contexts": [],
  "next": "advance",
  "prev_place": "회사",
  "next_place": "집"
}
```

| 필드 | 타입 | 설명 |
|---|---|---|
| `type` | string | `"state"` 고정 |
| `step` | integer | 현재 스텝 (0~4) |
| `phase` | string | `idle` \| `waiting` \| `driving` \| `arrived` \| `done` |
| `next` | string \| 없음 | **태블릿 주 버튼 판단.** 값은 **항상 하나**다(아래 표 참고). 해당 없으면 필드 자체가 생략됨 |
| `prev_place` | string \| 없음 | dashboard 기준 차 **이전** 장소. 대기 화면이 "어디서 왔는지" 표시 |
| `next_place` | string \| 없음 | dashboard 기준 차 **다음** 장소. 마지막 스텝에서 다음 공간으로 인계 |
| `scene` · `stop` · `contexts` | — | `plan.stops` 를 안 쓰므로 **비어서 나갑니다**. 렌더에 쓰지 마세요 |

**`next` 는 `exit` 하나뿐이고, 마지막 스텝(4) 도착 때만 실린다.** 그 외에는 필드 자체가 없다.
진행 버튼이 사라졌으므로 태블릿이 관리할 버튼은 exit 하나다.

| 상황 | `phase` | `next` |
|---|---|---|
| plan 수신 | `idle` | *(없음)* |
| enter 직후 | `waiting` | *(없음)* — 버튼 대신 채팅 질문이 뜬다 |
| step 1·2·3 렌더 완료 | `arrived` | *(없음)* — 채팅 질문이 뜬다 |
| **step 4 렌더 완료** | `arrived` | **`exit`** |
| 재생 중(step 메시지) | `driving` | *(state 를 발행하지 않음)* |
| exit 직후 | `done` | *(없음)* |

> 직렬화 시 `null` 필드는 **아예 빠집니다**(`exclude_none`). `next` 가 없으면 "다음 동작 없음"입니다.

### 5-2. `step` — 스텝 콘텐츠 (retain=**false**)

```json
{
  "type": "step",
  "step": 1,
  "phase": "driving",
  "data": { "step": 1, "bgv": {...}, "bgm": {...}, "assets_timeline": [...] }
}
```

| 필드 | 타입 | 설명 |
|---|---|---|
| `step` | integer | 스텝 번호 (1~4) |
| `phase` | string | 발행 시점 phase (보통 `driving`) |
| `data` | object | **미래차 화면 전용 연출 데이터**(classic `StepInfo` 형식). 태블릿은 해석할 필요 없음 |

> **retain 하지 않는 이유**: `step` 은 "지금 이걸 재생하라"는 1회성 명령입니다. retain 하면 나중에 접속·재접속한 구독자에게 브로커가 지난 step 을 자동 재전달해 **엉뚱한 재생**이 일어납니다.

### 5-3. `route` — 이번 구간 (retain=**false**)

`step` **직전**에 발행된다. 태블릿이 "지금 어디서 어디로 가는 중인지"를 그린다.

```json
{ "type": "route", "step": 2, "from_stop_id": "0199…aaa", "from_place": "home", "to_stop_id": "0199…bbb", "to_place": "mart" }
```

| 필드 | 설명 |
|---|---|
| `step` | 이 구간이 속한 스텝 (1~4) |
| `from_stop_id` · `to_stop_id` | **태블릿이 쓰는 기준.** `plan.stops[].id` 중 하나 |
| `from_place` · `to_place` | 사람이 로그를 읽을 때의 보조값. `home`·`park`·`mart`·`factory`·`charging_station`·`drone` |

- LLM 이 채우지 못한 값은 **필드가 생략**된다(`null` 아님). `stop_id` 가 없으면 `place` 로 폴백하거나 이전 구간을 유지하라.
- 여정은 장소 5개를 잇는 4구간이다. **P0(최초 출발)·P4(최종 도착)는 dashboard**(차 앞뒤 장소)에서, **P1~P3 는 LLM**이 고른다. 서버는 연속성을 교정하지 않는다 — 프롬프트가 책임진다.

### 5-3-1. `error` (retain=false)

```json
{ "type": "error", "step": 2, "code": "STEP_NOT_READY", "message": "step 2 준비 안 됨" }
```

| code | 언제 | 태블릿 대응 |
|---|---|---|
| `STEP_NOT_READY` | 생성이 아직 안 끝났는데 진행 요청 | 잠시 후 재시도 가능 |
| `GENERATION_FAILED` | LLM 생성 실패 | 재시도해도 안 됨 — 운영자 개입. **요청 없이도 실패 즉시 푸시됨** |
| `PLAN_MISSING` | plan 없이 진행 요청 | OC 의 plan 발행 확인 |
| `JOURNEY_ENDED` | `exit` 이후 요청 / 마지막 스텝 초과 | 정상 종료 상태. 새 plan 대기 |

### 5-4. `reaction` (계약에 존재하나 미발행)

계약 모델은 남아있지만 **ambient 파이프라인은 발행하지 않습니다.** 태블릿은 구현하지 않아도 됩니다.

---

## 6. 비-MQTT 인바운드 — 렌더 완료 보고 · 발화 주입

### 6-1. 렌더 완료 보고 — 여정의 심장

미래차 **화면**(`/ambient`)이 해당 스텝의 asset(대사·팝업·음성)을 전부 재생하면 서버에 알린다.

```
POST http://creator-mac-studio.tail69930a.ts.net:8100/ambient/step-rendered
{ "session_id": "...", "step": 2 }
```

**MQTT 가 아니라 HTTP 인 이유**: request 토픽은 태블릿·OC 의 **명령** 채널이고, 이건 화면 자신의 **사실 보고**다. 브로커가 죽어도 도달해야 하고, 태블릿 요청과 섞이면 트래픽 해석이 어려워진다.

이 보고를 받으면 서버가 **세 가지**를 한다:

1. `phase=arrived` 로 올리고 `state` 발행 (step 4 면 `next=exit`)
2. 그 스텝에서 AI 가 고른 **차량 태스크를 `task/complete` 로 발행** (step 당 1개, 몰아서 처리 없음)
3. **그 스텝의 `question` 을 `ai/request` 로 발행** → 태블릿 채팅에 다음 질문이 뜬다. **step 4 는 발행하지 않는다** — 다음 step 이 없어 답이 와도 갈 곳이 없다
4. 재생 중 미뤄둔 관람객 발화가 있으면 **곧바로 다음 스텝 생성**을 시작

> ⚠️ 예전에는 "버튼을 켜도 된다"는 신호였지만, 이제 **이 보고가 안 오면 여정이 그 자리에서 멈춘다.** 질문이 안 뜨니 관람객이 답할 수 없고, 답이 없으니 다음 스텝이 안 만들어진다.

서버가 걸러내는 것: 이미 다음 스텝으로 넘어간 뒤 도착한 **지각 보고**, 같은 스텝 **중복 보고**, `exit` 이후 보고 → 전부 무시.

### 6-2. 발화 주입 (디버그)

태블릿·OC 없이 관람객 발화를 흉내낸다. 진행 버튼이 사라져 `/mqtt` 수동 발행만으로는 여정을 돌릴 수 없어 필요하다.

```
POST /ambient/utterance      { "session_id": "...", "transcript": "커피 마시고 싶어요" }
GET  /ambient/utterance/{session_id}      ← 지금까지 수집된 발화 목록
```

실제 `ai/response` 수신과 **같은 판정 경로**를 탄다 — 수집 창(enter~exit)이 닫혀 있으면 똑같이 버려진다.

---

## 7. 상태머신 (phase)

**진행은 태블릿 버튼이 아니라 관람객 발화가 이끈다.** 태블릿이 보내는 것은 `enter`·`exit` 둘뿐이다.

```mermaid
stateDiagram-v2
    [*] --> idle: plan 수신
    idle --> waiting: enter (+ 채팅에 "출발 할까요?")
    waiting --> driving: 관람객 발화 → step1 생성·송출
    driving --> arrived: 화면 렌더 완료 (+ 채팅에 그 스텝의 question)
    arrived --> driving: 관람객 발화 → step N+1 생성·송출
    arrived --> done: exit (step 4 도착 후)
    done --> idle: 새 plan
```

- **스텝은 미리 만들지 않는다.** 발화가 도착한 그 시점에 LLM 이 다음 스텝 하나를 만든다(수 초). 그동안 미래차 화면은 **직전 스텝 화면이 그대로 유지**되다가 새 `step` 이 오면 이어 재생한다 — 대기 화면·스피너는 없다.
- **재생 중(`driving`)에 발화가 오면 버리지 않고 미룬다.** 렌더 완료 시 곧바로 다음 생성이 시작된다.
- 발화 수집 창은 **`enter` 이후 ~ `exit` 이전**. 그 밖의 채팅은 여정과 무관하므로 무시한다.
- 미래차가 `ai/request` 로 보낸 질문은 OC 가 `transcript` 에 **그대로 되돌려** 준다. 미래차는 자기가 발행한 `context_id` 로 이를 걸러낸다 — 태블릿은 신경 쓸 필요 없다.
- `next` 가 실리는 곳은 **step 4 `arrived` 의 `exit`** 뿐이다.

---

## 8. 시퀀스 예시

한 여정에서 태블릿이 발행하는 것은 **`enter` 1회 + `exit` 1회**뿐이다. 나머지는 관람객의 말이 이끈다.

```
①  plan             OC → 미래차              (retain=true, 페르소나 생성 시점)
   ← state          phase=idle                                        [미래차 → 태블릿]

②  enter            태블릿 → 미래차
   ← state          phase=waiting
   → ai/request     "출발 할까요?"                                    [미래차 → OC]
   ← ai/response    message="출발 할까요?"                            ★ 태블릿 채팅에 표시

③  (관람객이 태블릿에 대고 말함)
   ← ai/response    transcript="네, 출발해요"                          ← 미래차가 구독
   ⟳ step1 생성 (수 초) …
   ← route          step=1 · from/to stop_id                          ★ 태블릿: 구간 표시
   ← step           step=1 · phase=driving · data={연출}              [미래차 화면이 재생]
   … 화면이 step1 재생 …
   ← state          step=1 · phase=arrived
   → ai/request     step1 의 question                                 ★ 태블릿 채팅에 표시

④  ③ 반복 (step 2, 3)

⑤  step4 렌더 완료
   ← state          step=4 · phase=arrived · next=exit                ★ exit 버튼 ON

⑥  exit             태블릿 → 미래차
   ← state          phase=done                                        ★ 버튼 OFF
```

---

## 9. tablet-fc 연동 가이드

### 9-1. 구독

```
orchestration/{session_id}/future-car/response      QoS 1
```

`session_id` 는 페르소나 생성 시 발급받은 값이다. 태블릿이 여러 대면 반드시 자기 세션으로 고정한다.
`state` 는 retain=true 라 늦게 붙어도 마지막 상태를 즉시 받는다.

**`ai/request` · `ai/response` 는 이미 태블릿 채팅이 쓰고 있는 토픽이다.** 미래차가 `ai/request` 로 질문을 보내면 OC 가 평소처럼 `ai/response` 로 답하고, 그게 채팅에 뜬다 — **태블릿은 이 부분에 아무것도 추가할 필요가 없다.**

### 9-2. 버튼 — exit 하나

```
type == "state" 이고 next == "exit"  →  exit 버튼 ON
그 외 모든 메시지                    →  exit 버튼 OFF
```

`advance` 버튼은 **없앤다.** 다음 스텝은 관람객이 채팅 질문에 답하면 자동으로 진행된다.

| 받은 메시지 | 태블릿 |
|---|---|
| `state · phase=idle` | 버튼 OFF |
| `state · phase=waiting` | 버튼 OFF. 곧 채팅에 "출발 할까요?" 가 뜬다 |
| `route` | 구간 표시 갱신 (`from_stop_id` → `to_stop_id`) |
| `step · phase=driving` | 버튼 OFF (미래차 재생 중) |
| `state · phase=arrived` (step 1~3) | 버튼 OFF. 곧 채팅에 다음 질문이 뜬다 |
| `state · phase=arrived · next=exit` | **exit 버튼 ON** |
| `state · phase=done` | 버튼 OFF |
| `error` | 5-3-1 표에 따라 처리 |

### 9-3. 발행

```
orchestration/{session_id}/future-car/request       QoS 1 · retain=false
```

| 언제 | 페이로드 |
|---|---|
| 관람객 탑승 | `{"type":"enter"}` |
| exit 버튼 | `{"type":"exit"}` |

**이게 전부다.** `advance`·`start` 는 폐기됐다(받아주긴 하지만 `deprecated` 로 기록된다). `plan` 은 OC 가 발행한다.

⚠️ `retain=false` 로 발행한다. 태블릿 요청을 retain 하면 미래차 서버 재시작 시 브로커가 재전송하는데, 서버는 retained REQUEST 를 전부 버리므로 조용히 무시된다.

### 9-4. 반드시 지켜야 할 것

1. **`step.data` 를 해석하지 마라.** 미래차 화면 전용 연출 데이터다. 태블릿이 볼 필드는 `type`·`step`·`phase`·`next` 와 `route` 의 `stop_id` 뿐이다.
2. **`null` 필드는 생략되어 온다.** `next` 키의 **존재 여부**로 판단하라(`next === null` 비교 금지). `route` 의 `stop_id` 도 마찬가지.
3. **채팅 질문은 미래차가 띄운다.** 태블릿이 "다음으로" 안내 문구를 따로 만들지 마라 — 이중으로 뜬다.
4. **관람객이 답하지 않으면 진행되지 않는다.** 현장 스태프가 답하도록 가이드한다(설계 전제).

### 9-5. 연동 테스트

| 주소 | 용도 |
|---|---|
| `http://creator-mac-studio.tail69930a.ts.net:8100/mqtt` | 주고받은 MQTT 원문을 시간순으로 확인 + 수동 발행 |
| `POST …:8100/ambient/utterance` | 관람객 발화 흉내 — 이걸로 여정을 한 스텝씩 돌려볼 수 있다 |
| `http://creator-mac-studio.tail69930a.ts.net:8100/docs` | REST API (Swagger) |

> 전시망(Tailscale) 안에서만 열린다. 미래차 서버 주소가 바뀌면 이 표를 갱신할 것.

태블릿 구현 전에 `/mqtt` 에서 `enter` 를 누르고 `/ambient/utterance` 로 발화를 넣어 **어떤 메시지가 어떤 순서로 나가는지 먼저 눈으로 확인**하길 권한다.

---

## 10. QoS · retain · 기타 설정

| 항목 | 값 |
|---|---|
| QoS | 1 (모든 토픽) |
| retain — REQUEST `plan` | OC 발행 `true` (미래차는 재전송분만 무시) |
| retain — REQUEST 태블릿 트리거 | **`false`** |
| retain — RESPONSE `state` | **`true`** (신규 구독자 즉시 최신 상태) |
| retain — RESPONSE `route` · `step` · `error` | **`false`** |
| retain — AI REQUEST (미래차 발행) | **`false`** |
| retain — DASHBOARD | OC 발행 `true` |
| 페이로드 | 평문 JSON · `snake_case` · `null` 필드 생략 |
| 연결 옵션 | AutoReconnect (`reconnect_delay` 1~30초). 브로커가 죽어 있어도 서버 부팅을 막지 않음 |
| ACL | `orchestration/#` 하위라 현 ACL(`future-car` 계정)로 통과 — 변경 불필요 |

---

## 11. 남은 합의 항목

- ✅ **`enter` 발행 주체 — 태블릿으로 확정**(2026-08-20). 미래차는 누가 보내든 받지만, 계약상 발행 주체는 태블릿입니다.
- ⬜ **`exit` 이후 다음 공간 전환 신호** — 주체/토픽 미확정. 미래차는 `state.next_place` 로 "다음 장소가 어디인지"까지만 알려줍니다.
- ⬜ **명칭 정합** — 정본은 `future-car`/`exit`. 일부 내부 문서에 `futurecar`/`disembark` 가 남아 있으면 정리 필요.
- ⬜ **OC: 세션 모드(`ai/mode`) 구현 + `ai/response` 에 미래차가 직접 쓰는 것 동의** — 3-2-1, `docs/spec-oc-future-car.md`.
- ⬜ **AsyncAPI 반영** — 위 RESPONSE 3종(`state`·`step`·`error`)을 `Orchestration MQTT API` 의 `future-car` 채널에 반영.
- ℹ️ **`reaction` 폐기 여부** — 계약에만 남아있고 발행하지 않습니다. 유지할지 지울지 결정 필요.
- ℹ️ **인증 없음** — `/mqtt/publish` 로 전시 중인 여정을 조작할 수 있습니다. Tailscale 망 안이라 우선순위는 낮으나, 외부 노출 시 대응 필요.
