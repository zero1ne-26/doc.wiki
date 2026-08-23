# [tablet-fe 구현 스펙] 미래차 연동

- 작성: 미래차 팀, 2026-08-23 · 대상 코드: `tablet-fe` `7998d97`
- 현재 tablet-fe 에는 미래차 관련 코드가 **없다**(`src/` 에 `future-car` 0건). 이 문서가 처음부터의 가이드다.
- 계약 정본: 위키 `MQTT_SCHEMA-FUTURE_CAR` (§5·§9)

---

## 0. 한눈에

태블릿이 미래차와 주고받는 것은 **딱 두 가지**다.

| 방향 | 토픽 | 내용 |
|---|---|---|
| 태블릿 → 미래차 | `orchestration/{sid}/future-car/request` | `{"type":"enter"}` (탑승) · `{"type":"exit"}` (하차). **이게 전부** |
| 미래차 → 태블릿 | `orchestration/{sid}/future-car/response` | `state`(상태) · `route`(구간) · `step`(연출 데이터, 태블릿은 무시) · `error` |

채팅(`ai/request`·`ai/response`·`ai/suggestions`)은 **이미 쓰고 있는 그대로**다 — 미래차가 띄우는 질문과 답 후보 칩도, 관람객 답도 같은 채널로 흐른다. 미래차가 `ai/response`·`ai/suggestions` 에 직접 쓰지만 태블릿 코드는 바뀌지 않는다(아래 4장).

---

## 1. 수신 — `future-car/response` 를 SSE 로 중계

기존 세션 토픽과 같은 패턴이다(`server-bus.ts` 상단 주석 "(1) SESSION_SUFFIX (2) ROUTES (3) SESSION_TOPIC_KEYS").

### 1-1. `src/lib/orchestration/server-bus.ts`

```ts
// SESSION_SUFFIX
futureCar: '/future-car/response',
// SESSION_TOPIC_KEYS 에 'futureCar' 추가 (signoutResponse 앞 아무 곳)
// Snapshot 유니온
| { kind: 'future-car'; message: FutureCarResponse }
// ROUTES — 캐시는 state 만(retained 라 브로커가 주지만 비-retained step/route 는 replay 불필요)
[SESSION_SUFFIX.futureCar]: (bus, payload) => {
  const message = decode(payload, { label: 'future-car/response', schema: futureCarResponseSchema })
  if (!message) return
  if (message.type === 'state') bus.futureCarState = message   // 신규 SSE 클라이언트 replay 용
  broadcast(bus, { kind: 'future-car', message })
}
```

`subscribeOrchestration` 의 replay 목록에 `if (bus.futureCarState) listener({kind:'future-car', message: bus.futureCarState})`,
세션 종료 정리에서 `bus.futureCarState = null` (다른 `session*` 캐시와 같은 규약).

### 1-2. `src/lib/orchestration/schema.ts` — zod

```ts
export const futureCarStateSchema = z.object({
  type: z.literal('state'),
  step: z.number().int(),                              // 0~4
  phase: z.enum(['idle', 'waiting', 'driving', 'arrived', 'done']),
  next: z.enum(['exit']).optional(),                   // ⚠️ null 이 아니라 "없음". 키 존재로 판단
  prev_place: z.string().optional(),
  next_place: z.string().optional(),
})
export const futureCarRouteSchema = z.object({
  type: z.literal('route'),
  step: z.number().int(),
  from_stop_id: z.string().optional(), from_place: z.string().optional(),
  to_stop_id: z.string().optional(),   to_place: z.string().optional(),
})
export const futureCarErrorSchema = z.object({
  type: z.literal('error'), step: z.number().int().optional(), code: z.string(), message: z.string(),
})
// step 은 미래차 화면 전용 연출 데이터 — 태블릿은 type 만 보고 버린다(파싱 금지: 형식이 바뀐다)
export const futureCarResponseSchema = z.discriminatedUnion('type', [
  futureCarStateSchema, futureCarRouteSchema, futureCarErrorSchema,
  z.object({ type: z.literal('step') }).passthrough(),
])
```

### 1-3. `src/lib/orchestration/stream-client.ts` — 분기 추가

```ts
if (kind === 'future-car') {
  const m = raw.message as FutureCarResponse
  useFutureCarStore.getState().receive(m)
  return
}
```

### 1-4. 신규 `src/store/future-car-store.ts`

```ts
interface FutureCarState {
  phase: 'idle'|'waiting'|'driving'|'arrived'|'done' | null
  step: number
  canExit: boolean              // state.next === 'exit'
  route: { fromStopId?: string; toStopId?: string; fromPlace?: string; toPlace?: string } | null
  lastError: { code: string; message: string } | null
  receive: (m: FutureCarResponse) => void
  reset: () => void             // end-session 에서 호출 (다른 세션 스코프 store 와 동일)
}
```

`receive` 규칙:
- `state` → `phase/step` 갱신, `canExit = m.next === 'exit'`. `phase==='idle'` 이면 route·error 도 비운다(새 여정)
- `route` → `route` 갱신
- `error` → `lastError`. `JOURNEY_ENDED` 는 정상 종료이므로 표시하지 않아도 된다
- `step` → 무시

---

## 2. 발행 — `enter` · `exit`

### 2-1. BFF 라우트 `src/app/api/orchestration/future-car/route.ts` (신규)

`task/complete` 라우트(`src/app/api/orchestration/task/…`)와 동일 구조. body `{ sessionUuid, type: 'enter'|'exit' }` 검증 후
`publishFutureCarRequest(sessionUuid, type)` 호출.

### 2-2. `server-bus.ts` — `publishTaskComplete` 바로 아래에

```ts
export async function publishFutureCarRequest(sessionUuid: string, type: 'enter' | 'exit'): Promise<void> {
  const bus = getBus(); ensureClient(bus)
  const client = bus.client
  if (!client) throw new Error('MQTT_URL 미설정 — future-car/request 발행 불가')
  const topic = `orchestration/${sessionUuid}/future-car/request`
  await new Promise<void>((resolve, reject) =>
    client.publish(topic, JSON.stringify({ type }), { qos: 1, retain: false }, err => (err ? reject(err) : resolve()))
  )
}
```

**`retain: false` 필수.** 태블릿 요청을 retain 하면 미래차 서버 재시작 시 브로커가 재전송하는데, 미래차는 retained 요청을 전부 버린다.

### 2-3. 브라우저 어댑터 `src/lib/orchestration/future-car-client.ts` (신규, `task-client.ts` 와 같은 모양)

```ts
export async function postFutureCarRequest(sessionUuid: string, type: 'enter' | 'exit'): Promise<void>
```

---

## 3. UI — 버튼 두 개

| 버튼 | 언제 보이나 | 누르면 |
|---|---|---|
| **탑승(enter)** | 미래차 `phase` 가 `idle` 또는 `null`(아직 state 없음) | `enter` 발행. 이후 `state waiting` 이 오면 비활성 |
| **하차(exit)** | `canExit === true` (= `state arrived · next=exit`, step4 재생 완료) | `exit` 발행. `state done` 이 오면 비활성 |

- "다음" 버튼은 **없다.** 스텝 진행은 관람객이 채팅 질문에 답하면 미래차가 알아서 한다.
- 버튼 위치는 차 단계에 어울리는 곳 — `phase-store`/`PhaseTabs` 의 "차" 단계 화면 또는 태스크 패널. 미래차 계약과 무관한 UX 결정.
- `route` 는 선택: `fromStopId → toStopId` 를 `plan.stops` 의 `place` 와 맞춰 "집 → 공원" 식으로 표시할 수 있다. `stop_id` 가 없으면(미래차가 못 정함) 이전 값 유지.
- `phase==='driving'` 동안 "미래차 재생 중" 표시를 해도 좋다(선택).

---

## 4. 채팅 — 바꿀 것이 없다 (확인 근거)

세션 모드(OC 스펙)가 들어오면 관람객 발화에 대한 `ai/response` 가 `message:""` 로 온다. `src/store/chat-store.ts`
`receiveAiResponse` 는 이미

```ts
const bubble = text ? [{ …AI 버블… }] : []   // 표시할 내용이 없으면 버블을 추가하지 않고 대기만 해제
```

로 처리하므로 **빈 AI 말풍선이 생기지 않고 typing 표시만 꺼진다.** `transcript` 로 사용자 버블이 채워지는 것도 그대로.
미래차가 `ai/response` 에 직접 쓴 질문은 태블릿이 요청한 `context_id` 가 아니라 `isCurrent=false` 로 들어와 AI 버블로 그려진다 — 의도한 동작.
미래차가 같은 `context_id` 로 `ai/suggestions` 도 쓰므로 답 후보 칩이 뜬다(`receiveSuggestions`). 칩을 탭하면 `sendText` → `ai/request type=text` → OC 가 `transcript` 로 되돌려 미래차 재료가 된다. 차 안에서는 OC 의 제안이 오지 않으므로(car 모드) 칩은 미래차 것만 보인다.

---

## 5. 세션 종료 정리

`src/lib/orchestration/end-session.ts` 에서 다른 store 와 같이 `useFutureCarStore.getState().reset()`.
BFF 캐시 `bus.futureCarState = null`.

---

## 6. 검증 — 미래차 없이도 가능

미래차 서버 `http://creator-mac-studio.tail69930a.ts.net:8100/mqtt` 에서 세션을 고르고 수동 발행하면 실제 태블릿이 받을
`state`·`route`·`step` 이 그대로 나간다. 발화는 `POST …:8100/ambient/utterance {session_id, transcript}` 로 흉내낸다.

1. 페르소나 생성 → `state idle` 수신 → 탑승 버튼 활성
2. 탑승 → `state waiting` → 채팅에 "출발 할까요?" (미래차 발행)
3. 채팅에 답 → `route` → `step` 수신(무시) → 잠시 뒤 `state arrived`(질문이 채팅에)
4. 3 반복 → step4 뒤 `state arrived · next=exit` → **하차 버튼 활성**
5. 하차 → `state done` → 버튼 전부 비활성
