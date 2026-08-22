# Future Car MQTT 스키마 (main-2026)

> 이 문서는 Future Car 팀이 작성합니다.
> **위키 `MQTT_SCHEMA-FUTURE_CAR`(2026-07-19판)를 `main-2026` 실제 구현 기준으로 갱신한 것**입니다.
> 초안이 아니라 **현재 배포되어 도는 코드**를 기술합니다 — 스키마와 코드가 어긋나면 코드가 정본입니다.

- 대상 구현: `zer01ne-future-car-server` 브랜치 `main-2026`
- 배포: Mac Studio (Tailscale) · FastAPI + paho-mqtt
- 최종 수정일: 2026-08-20

---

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
| REQUEST | `orchestration/{sessionId}/future-car/request` | OC·태블릿 → 미래차 | 1 | OC 가 `plan` 을 retain 발행 중 | `type`: `plan` · `enter` · `advance` · `exit` (`start` 폐기·별칭 · `context_action` no-op) |
| RESPONSE | `orchestration/{sessionId}/future-car/response` | 미래차 → 태블릿·OC | 1 | `state` 만 retain=true | `type`: `state` · `step` · `error` |
| DASHBOARD | `orchestration/{sessionId}/dashboard` | OC → 전체 | 1 | retain=true | 방문자의 **모든** 장소·태스크. 미래차는 **구독만** 하고 발행하지 않음 |

구독은 와일드카드입니다 — `session_id` 는 토픽에서 추출합니다.

```
orchestration/+/future-car/request
orchestration/+/dashboard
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
    "persona": { "id": "019670ab-aaaa-7bbb-c001-dd1122334455", "title": "지호", "summary": "야근 잦은 개발자" },
    "stops": [
      {
        "id": "019670ab-5555-7666-b001-000000000001",
        "kind": "waypoint",
        "place": "회사",
        "contexts": [ { "context_id": "c1", "kind": "meeting_doc", "title": "…", "payload": {} } ]
      }
    ]
  }
}
```

> 2026-08-22: `plan.stops[]` 원소는 `{id, kind, place, contexts[]}`로 고정. `id`는 백오피스 경유지
> UUID v7(`future_vehicle_stops.id`)이며 배열 순서가 곧 경유 순서다. 미래차가 현재 `stops`를 쓰지
> 않더라도, 경유지를 식별해 보고할 일이 생기면 이 `id`를 그대로 쓰면 된다. 경유지가 없으면 빈 배열.

| 필드 | 타입 | 필수 | 미래차가 쓰는가 |
|---|---|---|---|
| `type` | string | Y | — |
| `plan.persona` | object | Y | ✅ **생성 입력.** 구조는 자유(dict 통째로 LLM 에 전달) |
| `plan.stops[]` | array | Y (빈 배열 허용) | ❌ **쓰지 않음.** 계약 호환을 위해 필드는 유지 |
| `plan.stops[].id` | string | Y | 경유지 고유 ID (UUID v7). 식별이 필요해지면 이 값 사용 |
| `plan.stops[].kind` / `place` / `contexts[]` | — | Y | 종류 / 장소명 / 컨텍스트 목록. 배열 순서 = 경유 순서 |

- **스텝 수는 `stops` 와 무관하게 항상 4개**입니다. 전시 정책상 고정입니다.
- 여정 소재(장소·태스크)는 `stops` 가 아니라 **dashboard 토픽**에서 옵니다(4장).
- **동일 plan 재수신은 무시**합니다(값 비교). 진행 중인 여정이 리셋되지 않습니다. 단 이미 `done` 인 세션은 동일 plan 이어도 새 여정으로 다시 시작합니다 — 그러지 않으면 그 `session_id` 가 영구히 잠깁니다.
- **다른 plan 이 오면** 전체 리셋 후 처음부터 재생성합니다.

### 3-2. `enter`

미래차 공간 입장. → 대기 화면(**step0**)으로 전환. **발행 주체: 태블릿.**

step 을 0 으로 되돌리므로, 이후 첫 `advance` 가 step1 이 됩니다.

```json
{ "type": "enter" }
```

응답: `state · phase=waiting · next=advance`

### 3-3. `advance`

다음 스텝 송출. `enter` 가 step 을 0 으로 두므로 **첫 `advance` 가 곧 step1** 입니다. 별도의 `start` 개념 없이 이것 하나로 진행이 통일됩니다.

```json
{ "type": "advance" }
```

응답: `step · step=N · phase=driving · data={...}`

### 3-4. `start` (폐기 — 인바운드 별칭으로만 남음)

**쓰지 마세요.** 진행은 `advance` 하나로 통일했습니다.

- **아웃바운드에서는 완전히 제거**했습니다. `NextAction` 은 이제 `advance` · `exit` 둘뿐이라 `state.next` 로 `start` 가 나가는 일은 없습니다.
- **인바운드는 계속 받아줍니다**(= `advance` 와 동일 동작). 구 위키(2026-07-19판)를 보고 구현한 태블릿이 보낼 수 있는데, 여기서 지워버리면 그쪽은 **아무 응답도 못 받고 멈춥니다**(unknown type 은 에러조차 발행하지 않음).
- 받으면 `/mqtt` 트래픽 로그에 **`deprecated`** 항목으로 남습니다. 이 기록이 더는 안 보이면 별칭을 제거해도 안전합니다.
- 미래차 `/mqtt` 디버그 화면의 수동 발행에서도 `start` 는 뺐습니다(허용값: `enter`·`advance`·`exit`·`context_action`·`plan`).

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
| `locations[].tasks[].title` | 차에 걸린 태스크 제목 → 스텝 생성 프롬프트 입력 |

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

**`next` 값은 상황마다 하나로 결정됩니다** — 여러 값이 동시에 오는 일은 없습니다.
스텝은 0~4 고정이라 step4 에서 가능한 다음 동작은 `exit` 뿐입니다.

| 상황 | `phase` | `next` |
|---|---|---|
| plan 수신 | `idle` | *(없음)* |
| enter 직후 | `waiting` | `advance` |
| step 1·2·3 렌더 완료 | `arrived` | `advance` |
| **step 4 렌더 완료** | `arrived` | **`exit`** |
| 재생 중(step 메시지) | `driving` | *(state 를 발행하지 않음)* |
| exit 직후 | `done` | *(없음)* |

> `NextAction` 에서 `start` 는 **제거됐습니다**. 계약상 나올 수 있는 값이 `advance` · `exit` 둘뿐입니다.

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

### 5-3. `error` (retain=false)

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

## 6. 비-MQTT 인바운드 — 렌더 완료 보고

미래차 **화면**(`/ambient`)이 해당 스텝의 asset(대사·팝업·음성)을 전부 재생하면 서버에 알립니다.

```
POST http://creator-mac-studio.tail69930a.ts.net:8100/ambient/step-rendered
Content-Type: application/json

{ "session_id": "...", "step": 2 }
```

**MQTT 가 아니라 HTTP 인 이유**: request 토픽은 태블릿·OC 의 **명령** 채널이고, 이건 화면 자신의 **사실 보고**입니다. 브로커가 죽어도 도달해야 하고, 태블릿 요청과 섞이면 트래픽 해석이 어려워집니다.

이 보고를 받으면 서버가 **`state · phase=arrived`** 를 MQTT 로 발행합니다. `next` 에는 그 시점에 가능한 동작 **하나**만 실립니다 — step 1~3 이면 `advance`, **step 4 면 `exit`**(마지막 스텝이라 진행이 없음). **태블릿이 "다음으로 넘어가도 된다"를 아는 지점이 바로 이것입니다.**

서버가 걸러내는 것(태블릿은 신경 쓸 필요 없음):

- 이미 다음 스텝으로 넘어간 뒤 도착한 **지각 보고** → 무시 (조기 진행 방지)
- 같은 스텝 **중복 보고** → 무시
- `exit` 이후 보고 → 무시

---

## 7. 상태머신 (phase)

```mermaid
stateDiagram-v2
    [*] --> idle: plan 수신
    idle --> waiting: enter
    waiting --> driving: advance (step1)
    driving --> arrived: 화면 렌더 완료 (HTTP)
    arrived --> driving: advance (step N+1)
    arrived --> done: exit
    driving --> done: exit
    waiting --> done: exit
    done --> idle: 새 plan
```

- `driving → arrived` 전이만 **태블릿이 아니라 미래차 화면**이 일으킵니다.
- `next` 가 채워지는 phase 는 **`waiting`(→`advance`)** 과 **`arrived`(→`advance` 또는 `exit`)** 둘뿐입니다.
- `arrived` 에서 `step >= 4` 면 `next="exit"`, 아니면 `next="advance"`.

---

## 8. 시퀀스 예시

한 여정에서 태블릿이 발행하는 것은 **`enter` 1회 + `advance` 4회 + `exit` 1회**입니다(③④⑤⑥ 이 `advance` 4회).

```
①  plan             OC → 미래차        (retain=true, 페르소나 생성 시점)
   ← state          phase=idle                                    [미래차 → 태블릿]
   ⟳ 백그라운드 4스텝 LLM 생성 시작 (관람객이 이동하는 동안 완료)

②  enter            태블릿 → 미래차
   ← state          phase=waiting · next=advance                  ★ advance 버튼 ON

③  advance          태블릿 → 미래차
   ← step           step=1 · phase=driving · data={연출}          ★ 버튼 OFF (재생 중)
   … 화면이 step1 재생 …
   ← state          step=1 · phase=arrived · next=advance         ★ advance 버튼 ON

④  advance → step2 → arrived(next=advance)                        ③ 과 동일 반복
⑤  advance → step3 → arrived(next=advance)
⑥  advance → step4 → arrived · next=exit                          ★ exit 버튼 ON

⑦  exit             태블릿 → 미래차
   ← state          phase=done                                    ★ 모든 버튼 OFF
```

**진행은 태블릿 승인 트리거로 게이트됩니다.** 미래차가 상태머신을 보유하고, 태블릿은 리모컨(트리거 발행 + `response` 수신으로 UI 갱신) 역할입니다.

---

## 9. tablet-fc 연동 가이드

### 9-1. 구독

```
orchestration/{session_id}/future-car/response      QoS 1
```

`session_id` 는 페르소나 생성 시 발급받은 값입니다. 와일드카드(`orchestration/+/...`)로 받아도 되지만, **태블릿이 여러 대면 반드시 자기 세션으로 고정**하세요.

`state` 는 retain=true 라 **늦게 붙어도 마지막 상태를 즉시 받습니다.** 별도 상태 조회 API 가 필요 없습니다.

### 9-2. 버튼 상태 결정 — 이 규칙 하나면 됩니다

```
type == "state" 이고 next 필드가 있으면  →  next 값의 버튼을 켠다
그 외의 모든 메시지                      →  버튼을 끈다
```

| 받은 메시지 | 버튼 |
|---|---|
| `state · phase=idle` | 전부 OFF (아직 탑승 전) |
| `state · phase=waiting · next=advance` | **advance ON** |
| `step · phase=driving` | 전부 OFF ← **재생 중이므로 눌리면 안 됨** |
| `state · phase=arrived · next=advance` | **advance ON** |
| `state · phase=arrived · next=exit` | **exit ON** |
| `state · phase=done` | 전부 OFF |
| `error` | 아래 5-3 표에 따라 처리 |

> **`next` 를 직접 계산하지 마세요.** 스텝 수(4)나 마지막 스텝 판정은 서버가 합니다. 태블릿이 자체 계산하면 스텝 수 정책이 바뀔 때 어긋납니다.

### 9-3. 발행

```
orchestration/{session_id}/future-car/request       QoS 1 · retain=false
```

| 언제 | 페이로드 |
|---|---|
| 관람객 탑승 | `{"type":"enter"}` |
| advance 버튼 | `{"type":"advance"}` |
| exit 버튼 | `{"type":"exit"}` |

**세 가지 모두 태블릿이 보냅니다.** 한 여정에서 발행하는 순서와 횟수는 고정입니다:

```
enter  →  advance × 4  →  exit
```

⚠️ **`advance` 는 4회입니다(3회 아님).** `enter` 가 step 을 **0**(대기 화면)으로 두기 때문에,
**첫 번째 `advance` 가 step1** 을 띄웁니다. 스텝이 4개니 `advance` 도 4번입니다.

| 발행 | 결과 |
|---|---|
| `enter` | step **0** · 대기 화면 |
| `advance` #1 | step **1** |
| `advance` #2 | step **2** |
| `advance` #3 | step **3** |
| `advance` #4 | step **4** → 렌더 완료 시 `next=exit` |
| `exit` | 작별 화면 |

물론 횟수를 세어 구현할 필요는 없습니다 — `next` 값만 따라가면 자동으로 이 순서가 됩니다.

**이게 전부입니다.** `start` 는 **폐기됐으니 보내지 마세요**(받아주긴 하지만 `deprecated` 로 기록됩니다). `plan` 은 OC 가 발행합니다.

⚠️ **`retain=false` 로 발행하세요.** 태블릿 요청을 retain 하면 미래차 서버 재시작 시 브로커가 그걸 재전송하는데, 서버는 retained REQUEST 를 전부 버리므로 조용히 무시됩니다.

### 9-4. 반드시 지켜야 할 것

1. **`step` 메시지를 받으면 버튼을 끄세요.** 재생 중 `advance` 가 들어오면 관람객이 콘텐츠를 못 보고 넘어갑니다. 서버는 이 경우를 막지 않습니다 — 태블릿이 게이트입니다.
2. **`arrived` 를 기다리세요.** 타이머로 "대충 N초 뒤 켜기"를 하지 마세요. 스텝마다 연출 길이가 다릅니다.
3. **`step.data` 를 해석하지 마세요.** 미래차 화면 전용 연출 데이터이며 형식이 바뀔 수 있습니다. 태블릿이 볼 필드는 `type`·`step`·`phase`·`next` 뿐입니다.
4. **`null` 필드는 생략되어 옵니다.** `next` 키의 **존재 여부**로 판단하세요(`next === null` 비교 금지).

### 9-5. 연동 테스트

미래차 서버에 태블릿 없이 시험할 수 있는 디버그 화면이 있습니다.

| 주소 | 용도 |
|---|---|
| `http://creator-mac-studio.tail69930a.ts.net:8100/mqtt` | 주고받은 MQTT 원문을 시간순으로 확인 + 수동 발행 버튼 |
| `http://creator-mac-studio.tail69930a.ts.net:8100/docs` | REST API (Swagger) |

> 전시망(Tailscale) 안에서만 열립니다. 미래차 서버 주소가 바뀌면 이 표를 갱신할 것.

태블릿 구현 전에 `/mqtt` 에서 `enter` → `advance` 를 눌러 **어떤 메시지가 어떤 순서로 나가는지 먼저 눈으로 확인**하시길 권합니다. 실제 태블릿이 보내는 것과 완전히 동일한 경로를 탑니다.

---

## 10. QoS · retain · 기타 설정

| 항목 | 값 |
|---|---|
| QoS | 1 (모든 토픽) |
| retain — REQUEST `plan` | OC 발행 `true` (미래차는 재전송분만 무시) |
| retain — REQUEST 태블릿 트리거 | **`false`** |
| retain — RESPONSE `state` | **`true`** (신규 구독자 즉시 최신 상태) |
| retain — RESPONSE `step` · `error` | **`false`** |
| retain — DASHBOARD | OC 발행 `true` |
| 페이로드 | 평문 JSON · `snake_case` · `null` 필드 생략 |
| 연결 옵션 | AutoReconnect (`reconnect_delay` 1~30초). 브로커가 죽어 있어도 서버 부팅을 막지 않음 |
| ACL | `orchestration/#` 하위라 현 ACL(`future-car` 계정)로 통과 — 변경 불필요 |

---

## 11. 남은 합의 항목

- ✅ **`enter` 발행 주체 — 태블릿으로 확정**(2026-08-20). 미래차는 누가 보내든 받지만, 계약상 발행 주체는 태블릿입니다.
- ⬜ **`exit` 이후 다음 공간 전환 신호** — 주체/토픽 미확정. 미래차는 `state.next_place` 로 "다음 장소가 어디인지"까지만 알려줍니다.
- ⬜ **명칭 정합** — 정본은 `future-car`/`exit`. 일부 내부 문서에 `futurecar`/`disembark` 가 남아 있으면 정리 필요.
- ⬜ **AsyncAPI 반영** — 위 RESPONSE 3종(`state`·`step`·`error`)을 `Orchestration MQTT API` 의 `future-car` 채널에 반영.
- ℹ️ **`reaction` 폐기 여부** — 계약에만 남아있고 발행하지 않습니다. 유지할지 지울지 결정 필요.
- ℹ️ **인증 없음** — `/mqtt/publish` 로 전시 중인 여정을 조작할 수 있습니다. Tailscale 망 안이라 우선순위는 낮으나, 외부 노출 시 대응 필요.
