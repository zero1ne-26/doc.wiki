# **Vision MQTT 스키마**

> 이 문서는 Vision 팀이 작성합니다.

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

세션의 주체(페르소나를 시작한 사람)의 위치를 발행합니다. 페르소나의 주체가 아닌 등록되지 않은 다른 방문객(같이 전시를 보는 사람 등)은 추적하지 않습니다.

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

세션의 주체(페르소나를 시작한 사람)의 표정을 실시간으로 분석하여 발행합니다.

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

## **QoS / 기타 설정**

| **항목** | **내용** |
| --- | --- |
| QoS | 0 |
| Retain | false |
| 기타 |  |

---