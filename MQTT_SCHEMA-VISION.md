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
| RESPONSE | `cctv/person/profile` | Vision → 서버 | 현재 추적 중인 사람의 외형 설명 (세션당 1회) |
| RESPONSE | `cctv/item/state` | Vision → 서버 | CCTV 내 미리 설정된 영역내 물건의 위치 여부 상태 (초당 1회) |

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

세션의 주체가 위치한 zone을 발행합니다.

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
- 얼굴이 잡히지 않으면 발행되지 않습니다.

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

세션의 주체의 겉모습을 VLM 이 줄글로 설명해 발행합니다. 세션 당 한 번 발행됩니다.

#### **Payload**

```json
{
  "session_id": "abc123",
  "description": "20대 초반으로 보이는 여성으로, 검은 머리를 뒤로 묶었다. 흰색 후드티에 검은색 바지, 흰색과 검은색이 섞인 운동화를 신었다. 안경이나 모자는 쓰지 않았고 가방은 없다."
}
```

| **필드** | **타입** | **필수** | **설명** |
| --- | --- | --- | --- |
| `session_id` | string | Y | 세션 id |
| `description` | string | Y | 외형 설명 |

---

## **QoS / 기타 설정**

| **항목** | **내용** |
| --- | --- |
| QoS | 1 |
| Retain | false |
| 기타 |  |

---

## **Item find**
find specific item in cctv using trained network. 

### **Topic:** `cctv/item/state`

cctv로 home table 에 있는 물건을 식별하고, 영역 밖에 있는지 확인합니다. 

#### **Payload**

```json
{
  "I1": 1,
  "I2": 1,
  "I3": 1,
  "I4": 1,
  "I5": 1,
}
```


| **필드** | **타입** | **필수** | **설명** |
| --- | --- | --- | --- |
| `I1` | char | Y | item 1 states, 0x01 in zone, 0x02 out of zone, 0x03 Null |
| `I2` | char | Y | item 2 states, 0x01 in zone, 0x02 out of zone, 0x03 Null |
| `I3` | char | Y | item 3 states, 0x01 in zone, 0x02 out of zone, 0x03 Null |
| `I4` | char | Y | item 4 states, 0x01 in zone, 0x02 out of zone, 0x03 Null |
| `I5` | char | Y | item 5 states, 0x01 in zone, 0x02 out of zone, 0x03 Null |

- item 1 : 도시락통
- item 2 : 유치원가방
- item 3 : 우산
- item 4 : 사원증
- item 5 : 텀블러

---