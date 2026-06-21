# 가전기기 API 제어 지원 현황

> 최종 수정일: 2026-06-21
> 조사 기준: 공식 API, IoT 플랫폼 및 비공식 연동 지원 여부

---

## 1. 냉장고

### 주요 확인 항목

---

## 2. 공기청정기

### 주요 확인 항목

---

## 3. TV

### 주요 확인 항목

1. 냉장고 온도 조절
2. 냉동고 온도 조절

---

## 4. 스타일러

### 주요 확인 항목

1. stylerOperationMode(행정 동작) -> START(행정 시작), STOP(행정 멈춤), POWER_OFF(제품 끔), WAKE_UP(Wake up)
2. timer(스타일링 종료 예약 시간)


### 참조 

* [제어 가능 목록](https://smartsolution.developer.lge.com/ko/apiManage/device_profile#tag/styler)

---

## 5. AI 스피커

### 주요 확인 항목

---

## 6. 온습도 센서

### 주요 확인 항목

---

## 7. 스마트 플러그

### 주요 확인 항목

---

## 연동 방식 분류

| 연동 방식 | 설명 |
|---|---|
| REST API | HTTP 요청을 통한 상태 조회 및 제어 |
| WebSocket | 실시간 양방향 통신 |
| Webhook | 기기 상태 변경 이벤트 수신 |
| MQTT | 메시지 브로커 기반 통신 |
| Matter | Matter 표준을 이용한 연동 |
| SmartThings | Samsung SmartThings API 연동 |
| LG ThinQ | LG ThinQ 플랫폼 연동 |
| HomeKit | Apple HomeKit 연동 |
| Home Assistant | Home Assistant Integration 연동 |
| Local API | 내부 네트워크에서 기기 직접 제어 |
| 비공식 API | 앱 통신 또는 커뮤니티 라이브러리를 이용한 연동 |

---