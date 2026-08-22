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
| 최종 수정일 | 2026-08-10 |
| 수정 내용 | emotion 관련 토픽 추가 |


### **토픽 목록**

| **구분** | **Topic** | **방향** | **설명** |
| --- | --- | --- | --- |
| REQUEST | `vision/session/start` | 서버 → Vision | 세션(페르소나)이 시작됐음을 알림 |
| REQUEST | `vision/session/end` | 서버 → Vision | 세션(페르소나)이 끝났음을 알림 |
| RESPONSE | `vision/position/person` | Vision → 서버 | 현재 추적 중인 사람의 위치 |
| RESPONSE | `vision/position/spot` | Vision → 서버 | 현재 추적 중인 Spot 의 위치 |
| RESPONSE | `vision/emotion/person` | Vision → 서버 | 현재 추적 중인 사람의 표정 인식 결과 |
| RESPONSE | `vision/profile/person` | Vision → 서버 | 현재 추적 중인 사람의 외모 분석 결과 (세션당 1회) |

---

## **SERVER -> VISION**

### **Topic:** `vision/session/start`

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

### **Topic:** `vision/session/end`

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

### **Topic:** `vision/position/person`

세션의 주체(페르소나를 시작한 사람)의 위치를 0.2초에 한 번(초당 5회) 발행합니다. 
페르소나의 주체가 아닌 등록되지 않은 다른 방문객(같이 전시를 보는 사람 등)은 추적하지 않습니다.

#### **사람 추적 방식**

방문객 or 스태프가 패드에서 시작 버튼을 누르면 `vision/session/start`가 발행됩니다. 
이때 시작 지점에 서 있는 사람을 세션의 주체로 정하고 추적 id를 붙입니다. 

한 번 정해진 주체는 `vision/session/end`가 발행될 때까지 바뀌지 않습니다. 
카메라 2대가 각자 본 사람을 하나의 월드 좌표계 위에서 같은 사람으로 합치기 때문에, 주체가 카메라 사이를 오가거나 잠깐 가려졌다가 다시 나타나도 같은 사람으로 이어서 추적합니다. 
옆에 있는 다른 방문객은 프레임에 보여도 추적하지 않습니다.

#### **Payload**

```json
{
  "session_id": "abc123",
  "timestamp": 1690000000.123,
  "x": 100.0,
  "y": 100.0,
  "zone_id": "home"
}
```

| **필드** | **타입** | **필수** | **설명** |
| --- | --- | --- | --- |
| `session_id` | string | Y | 세션 id |
| `timestamp` | number | Y | Unix epoch 초 (소수점 포함) |
| `x` | number | Y | 월드 좌표 X (cm) |
| `y` | number | Y | 월드 좌표 Y (cm) |
| `zone_id` | string | Y | 현재 위치한 zone |

#### **서버가 알아둬야 하는 부분**

- 등록된 사람이 프레임에서 사라지면 다시 프레임에 잡힐 때까지 위치 메시지가 발행되지 않습니다. 

---

### **Topic:** `vision/emotion/person`

세션의 주체(페르소나를 시작한 사람)의 표정을 0.5초에 한 번(초당 2회) 발행합니다.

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

- 얼굴이 잡히지 않으면 발행되지 않습니다.

---

### **Topic:** `vision/position/spot`

Spot의 위치를 발행합니다.

#### **Payload**

```json
{
  "session_id": "abc123",
  "timestamp": 1690000000.123,
  "x": 100.0,
  "y": 100.0,
  "zone_id": "home"
}
```

| **필드** | **타입** | **필수** | **설명** |
| --- | --- | --- | --- |
| `session_id` | string | Y | 세션 id |
| `timestamp` | number | Y | Unix epoch 초 (소수점 포함) |
| `x` | number | Y | 월드 좌표 X (cm)|
| `y` | number | Y | 월드 좌표 Y (cm)|
| `zone_id` | string | Y | 현재 위치한 zone|

#### **서버 처리**

- 서버는 이 토픽을 구독해 `zone_id`를 백오피스 장소(`locations.zone_id`)로 매핑한 뒤
  `orchestration/{sessionId}/spot/position`(retained)으로 재발행한다. 자세한 내용은
  [MQTT_SCHEMA-ORCHESTRATION_SERVER §20](https://github.com/zero1ne-26/doc/wiki/MQTT_SCHEMA-ORCHESTRATION_SERVER#20-spot-현재-위치-vision-연동) 참고.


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

- "어느 zone에도 속하지 않음"을 표현할 값을 넣을지...

---

### **Topic:** `vision/profile/person`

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
| QoS | 0 |
| Retain | false |
| 기타 |  |

---