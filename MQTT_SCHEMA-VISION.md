# **Vision MQTT 스키마**

---

## **목차**

- 개요
- REQUEST
- RESPONSE
- 좌표계
- Zone 정의
- QoS / 기타 설정
- 비고

---

## **개요**

| **항목** | **내용** |
| --- | --- |
| 작성 주체 | Vision 팀 |
| 최종 수정일 | 2026-08-30 |
| 수정 내용 | 토픽 변경 + zone / emotion 값이 바뀔 때만 발행 |


### **토픽 목록**

| **구분** | **Topic** | **방향** | **설명** |
| --- | --- | --- | --- |
| REQUEST | `server/session/start` | 서버 → Vision | 세션(페르소나)이 시작됐음을 알림 |
| REQUEST | `server/session/end` | 서버 → Vision | 세션(페르소나)이 끝났음을 알림 |
| RESPONSE | `cctv/person/zone` | Vision → 서버 | 현재 추적 중인 사람이 위치한 zone |
| RESPONSE | `cctv/person/emotion` | Vision → 서버 | 현재 추적 중인 사람의 표정 인식 결과 |
| RESPONSE | `cctv/person/profile` | Vision → 서버 | 현재 추적 중인 사람의 외모 분석 결과 (세션당 1회) |

---

## **SERVER -> VISION**

### **Topic:** `server/session/start`

방문객이 시작 장소에서 페르소나를 시작하면, 백엔드가 `session_id`를 Vision에 보내줍니다. 

#### **Payload**

```json
{
  "session_id": "string" // 오케스트레이션 서버 발급값
}
```

| **필드** | **타입** | **필수** | **설명** |
| --- | --- | --- | --- |
| `session_id` | string | Y | 오케스트레이션 서버에서 발급하는 세션 식별자 |

#### **예시**

```json
{
  "session_id": "abc123"
}
```

---

### **Topic:** `server/session/end`

방문객의 체험이 모두 끝나면, 백엔드가 `session_id`를 Vision에 보내줍니다. 

#### **Payload**

```json
{
  "session_id": "string" // 오케스트레이션 서버 발급값
}
```

| **필드** | **타입** | **필수** | **설명** |
| --- | --- | --- | --- |
| `session_id` | string | Y | 오케스트레이션 서버에서 발급하는 세션 식별자 |

#### **예시**

```json
{
  "session_id": "abc123"
}
```

---

## **VISION -> SERVER**
### **Topic:** `cctv/person/zone`

세션의 주체가 위치한 zone 이 바뀔 때만 발행합니다. 세션이 시작되고 주체가 처음 잡히면 그 시점의 zone 이 한 번 나가고, 이후에는 zone 이 바뀌는 순간에만 나갑니다. 같은 zone 에 머무는 동안은 아무것도 발행되지 않습니다.

#### **Payload**

```json
{
  "session_id": "abc123",
  "zone_id": "home"
}
```

| **필드** | **타입** | **필수** | **설명** |
| --- | --- | --- | --- |
| `session_id` | string | Y | 세션 id |
| `zone_id` | string | Y | 현재 위치한 zone. 어느 zone 에도 속하지 않으면 `none` |

#### **서버가 알아둬야 하는 부분**

- 위치 변경이 있을 시에만 발행됩니다.
- 등록된 사람이 프레임에서 사라졌다가 다른 zone 에서 다시 잡히면 그때 새 zone 이 발행됩니다.
- 세션이 바뀌면 이전 세션의 zone 과 같더라도 새 `session_id` 로 다시 발행됩니다.

---

### **Topic:** `cctv/person/emotion`

세션의 주체(페르소나를 시작한 사람)의 표정이 바뀔 때만 발행합니다. 내부적으로 0.5초마다 판정합니다.
표정 변경 시에만 발행됩니다.

#### **Payload**

```json
{
  "session_id": "abc123",
  "timestamp": 1690000000.123,
  "emotion": "joy"
}
```

| **필드** | **타입** | **필수** | **설명** |
| --- | --- | --- | --- |
| `session_id` | string | Y | 세션 id |
| `timestamp` | number | Y | Unix epoch 초 (소수점 포함) |
| `emotion` | string | Y | 인식된 표정(joy, surprise, neutral, anger) |

| **값** | **의미** |
| --- | --- |
| `joy` | 기쁨 |
| `surprise` | 놀람 |
| `neutral` | 중립 |
| `anger` | 화남 |

#### **서버가 알아둬야 하는 부분**

- 표정에 변경이 있을 시에만 발행됩니다.
- 얼굴이 잡히지 않으면 발행되지 않습니다. 다시 잡혔을 때 표정이 이전과 같으면 그때도 발행되지 않습니다.
- 세션이 바뀌면 새 `session_id` 로 첫 표정이 다시 발행됩니다.

---

## **좌표계**

- 단위는 cm이며, 카메라 여러 대가 공통으로 캘리브레이션된 하나의 월드 좌표계(바닥면 기준)를 공유합니다. 천장에 달린 카메라 2대에 대해 카메라 구분 없이 하나의 좌표계로 통일되어 나갑니다.
- `x`, `y` — 바닥 기준 좌표입니다.

---

## **Zone 정의**

전시장 내 5개 구역 정의

| zone_id | 장소 |
| --- | --- |
| `vehicle` | 차량 |
| `park` | 공원 |
| `home` | 집 |
| `mart` | 마트 |
| `cafe` | 카페 |

- 어느 zone 에도 속하지 않으면 `zone_id` 는 `none` 으로 나갑니다.

---

### **Topic:** `cctv/person/profile`

체험객의 겉모습을 분석하여 발행합니다.
세션 당 한 번만 발행됩니다.

#### **Payload**

```json
{
  "session_id": "abc123",
  "timestamp": 1690000000.123,
  "samples": 40,
  "cameras": 2,
  "profile": {
    "gender":      { "value": "female",   "confidence": 0.99 },
    "age":         { "value": "20s",      "confidence": 0.39 },
    "hair":        { "value": "long",     "confidence": 0.68 },
    "hair_color":  { "value": "dark",     "confidence": 0.83 },
    "hat":         { "value": "no",       "confidence": 0.72 },
    "glasses":     { "value": "unknown",  "confidence": 0.0  },
    "upper_type":  { "value": "shirt",    "confidence": 0.85 },
    "lower_type":  { "value": "trousers", "confidence": 0.80 },
    "style":       { "value": "casual",   "confidence": 0.95 }
  }
}
```

| **필드** | **타입** | **필수** | **설명** |
| --- | --- | --- | --- |
| `session_id` | string | Y | 세션 id |
| `timestamp` | number | Y | Unix epoch 초 (소수점 포함) |
| `samples` | number | Y | 판단에 사용한 크롭 장수 |
| `cameras` | number | Y | 판단에 기여한 카메라 대수 (1 또는 2) |
| `profile` | object | Y | 속성별 판정. 키 목록은 아래 표 |

`profile`의 각 항목은 `value`(판정)와 `confidence`(0~1)를 가집니다.

#### **속성**

| **속성** | **값** | **의미** |
| --- | --- | --- |
| `gender` | `female` `male` | 성별 |
| `age` | `under10` `10s` `20s` `30s` `40s` `50s` `60s` `over70` | 나이대 |
| `hair` | `long` `short` | 머리 길이 |
| `hair_color` | `dark` `light` | 머리 색 |
| `hat` | `yes` `no` | 모자 |
| `glasses` | `yes` `no` | 안경 |
| `upper_type` | `shirt` `tshirt` `knit` `jacket` `dress` | 상의 |
| `lower_type` | `trousers` `jeans` `shorts` `skirt` | 하의 |
| `style` | `casual` `formal` `sporty` | 옷차림 |

#### **서버가 알아둬야 하는 부분**

- 세션당 한 번만 발행됩니다.
- 모든 속성은 `unknown`이 될 수 있습니다. 판단할 근거가 부족했을 때 unknown으로 나옵니다!
- `age`는 confidence 값이 0.4 안팎으로 낮게 나옵니다.. 나이는 단정하지 않고 쓰는게 좋을 것 같습니다!
- 발행 시점은 세션 시작 후 약 6~7초, 늦어도 10초 이내입니다!

---

## **QoS / 기타 설정**

| **항목** | **내용** |
| --- | --- |
| QoS | 1 |
| Retain | false |
| 기타 |  |

---