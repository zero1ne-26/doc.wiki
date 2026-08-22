# 장소 도착 자동화 (Location Automation) 설계

> 작성일: 2026-08-22 · 상태: **초안 (논의용)**
>
> 사용자가 특정 장소에 도착한 것을 Vision 위치 정보로 감지했을 때, SPOT · 로봇팔 ·
> 반려로봇 · Hub 등에 **어드민이 미리 정의한 명령을 자동으로 내리는** 기능의
> 데이터 모델 · 서버 실행 흐름 · 백오피스 화면 구조 제안.

## 목차

1. [배경과 목표](#1-배경과-목표)
2. [현재 있는 것 (재활용)](#2-현재-있는-것-재활용)
3. [데이터 모델](#3-데이터-모델)
4. [서버 실행 흐름](#4-서버-실행-흐름)
5. [백오피스 화면 구조](#5-백오피스-화면-구조)
6. [정책 결정 사항](#6-정책-결정-사항)
7. [단계별 구현 순서](#7-단계별-구현-순서)
8. [미결 사항](#8-미결-사항)

---

## 1. 배경과 목표

- Vision(카메라 트래킹)은 `vision/position/person`으로 방문객 좌표·`zone_id`를 **계속** 발행한다.
- 서버는 이를 장소(`locations`)로 매핑해 `orchestration/{sessionId}/position`으로 재발행하고,
  장소가 바뀐 순간만 `user_location_history`에 기록한다.
- 현재 "장소 도착 시 자동으로 일어나는 일"은 **돌발 이벤트 발행 1가지**뿐이다.
- 목표: 도착 시 **여러 디바이스(SPOT, 로봇팔, 반려로봇, Hub)에 명령을 순서대로 자동 발행**하고,
  그 규칙을 어드민이 백오피스에서 정의·확인·테스트할 수 있게 한다.

## 2. 현재 있는 것 (재활용)

| 조각 | 위치 | 재활용 포인트 |
|---|---|---|
| **도착 감지** | `internal/mqttx/vision.go` `recordLocationChange()` → `maybePublishArrivalEvent()` | Vision의 연속 좌표를 "장소가 바뀐 순간 1회"로 이미 디바운스. 자동화 훅 포인트는 여기 한 곳 |
| **SPOT 명령 정의 UI** | `task_options` / `event_options`의 `spot_action`, `spot_destination_mode`, `spot_params` + `backoffice/.../components/SpotOptionFields.tsx`, `spotOptions.ts` | "선택지를 고르면 SPOT 명령"이 이미 구현됨. 트리거만 "선택 → 도착"으로 바꾸면 같은 모델 |
| **SPOT 디스패치** | `internal/mqttx/spot.go` `DispatchSpotCommand()`, `SpotQueue` | 세션 → 배정 장소 → `devices.type='spot'` resolve + 큐잉 + ack/plan 릴레이 전부 재사용 |
| **디바이스 ↔ 장소 배정** | `devices` + 장소 배정, `SpotManagement`(waypoint label 매핑) | 로봇팔·반려로봇도 같은 방식으로 `devices.type`만 추가하면 resolve 가능 |
| **Hub 명령 포맷** | [`MQTT_SCHEMA-HUB`](MQTT_SCHEMA-HUB) `physicalai/hub/request` `{session_id, scenario_id, command, target, payload, timestamp}` | 범용 포맷이 이미 확정 |
| **보유 아이템 판정** | `task_options.required_product_id` + 스토어 구매(`store_purchase.go`, `orchestration/{sessionId}/store/owned`) | "이 상품을 가진 세션만" 조건이 선택지 단위로 이미 존재 → 규칙 조건으로 그대로 확장 |
| **테스트 경로** | 사용자 상세 "위치 테스트" 탭 (`POST /admin/users/:id/position/test`) | `recordLocationChange`를 타므로 자동화 규칙도 함께 발화 → 별도 테스트 화면 불필요 |

> ⚠️ [`MQTT_SCHEMA-ROBOT_ARM`](MQTT_SCHEMA-ROBOT_ARM), [`MQTT_SCHEMA-COMPANION_ROBOT`](MQTT_SCHEMA-COMPANION_ROBOT)은
> 아직 **토픽명조차 비어 있는 템플릿**이다. 이 두 디바이스는 스키마 확정 전까지
> "토픽 + payload JSON 자유 입력"으로 받아둔다 (§5.3 참고).

## 3. 데이터 모델

### 3.1 `location_automations` — 장소별 규칙

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | TEXT PK | UUID v7 |
| `location_id` | TEXT FK → locations | 규칙이 붙는 장소 |
| `name` | TEXT | 어드민 표시용 이름 (예: "집 도착 — 반려로봇 인사 + SPOT 추종") |
| `trigger` | TEXT | `arrive` (1차 구현) · `leave` · `dwell` (향후) |
| `dwell_seconds` | INTEGER | `trigger='dwell'`일 때 체류 기준 초 |
| `condition_json` | TEXT(JSON) | `{"has_children": true\|false\|null, "first_visit_only": bool, "persona_ids": [], "required_product_ids": [], "required_products_mode": "all"\|"any"}` — null/빈 값은 "무관" |
| `fire_policy` | TEXT | `once_per_session` (기본) · `every_arrival` |
| `cooldown_seconds` | INTEGER | `every_arrival`일 때 재발화 최소 간격 (기본 30) |
| `is_active` | INTEGER | 0/1 |
| `display_order` | INTEGER | 같은 장소 내 표시 순서 |
| `created_at`, `updated_at` | TIMESTAMP | |

### 3.2 `location_automation_actions` — 규칙 1개 → 순서 있는 액션 N개

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | TEXT PK | |
| `automation_id` | TEXT FK → location_automations (ON DELETE CASCADE) | |
| `device_type` | TEXT | `spot` · `robot_arm` · `companion` · `hub` |
| `action` | TEXT | SPOT: `navigate_to`/`run_scenario`/`follow`/`return_home`/`stop` (기존 `SPOT_ACTIONS`). Hub: `command` 값. 로봇팔/반려로봇: 자유 문자열 |
| `params_json` | TEXT(JSON) | SPOT: 기존 `spot_params`와 동일 구조 (`destination`은 실행 시 동적 계산). Hub: `{target, scenario_id, payload}`. 로봇팔/반려로봇: `{topic, payload}` |
| `delay_ms` | INTEGER | 이전 액션 디스패치 후 대기 시간 (기본 0) |
| `display_order` | INTEGER | 실행 순서 |

### 3.3 `automation_runs` — 실행 로그

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | TEXT PK | |
| `automation_id` | TEXT FK | |
| `user_id` | TEXT | 세션 ID (`users.id`) |
| `location_id` | TEXT | 발화 장소 |
| `fired_at` | TIMESTAMP | Vision 메시지 timestamp 기준 |
| `status` | TEXT | `fired` · `skipped` · `partial` · `failed` |
| `skip_reason` | TEXT | `condition_unmet` · `missing_item` · `already_fired` · `cooldown` · `inactive` |
| `action_results_json` | TEXT(JSON) | `[{device_type, action, status, command_id, error, dispatched_at}]` — ack 릴레이 수신 시 갱신 |

### 3.4 ER 요약

```mermaid
erDiagram
  locations ||--o{ location_automations : has
  location_automations ||--o{ location_automation_actions : contains
  location_automations ||--o{ automation_runs : fired
  users ||--o{ automation_runs : session
  devices }o--o{ locations : assigned
```

## 4. 서버 실행 흐름

```
vision/position/person 수신
  └─ PublishSessionPosition()
       └─ resolveSessionLocationForZone()           (기존)
            └─ recordLocationChange() == true       (기존: 장소가 바뀐 순간만 true)
                 ├─ maybePublishArrivalEvent()      (기존: 돌발 이벤트)
                 └─ runLocationAutomations(session, loc, ts)   ← 신규
                      1. 해당 장소의 활성 규칙을 display_order로 로드
                      2. 규칙별 조건 평가 (has_children / first_visit_only / persona / 보유 아이템)
                           보유 아이템: 세션의 구매 내역(store_purchases)에 required_product_ids가
                           전부(all) 또는 하나라도(any) 있어야 발화. 없으면 skipped: missing_item
                      3. fire_policy · cooldown 검사 (automation_runs 최근 행 조회)
                      4. 액션을 display_order 순으로 goroutine에서 delay_ms 두고 디스패치
                           spot      → DispatchSpotCommand() 재사용 (세션 배정 장소의 spot 디바이스 resolve)
                           hub       → physicalai/hub/request publish
                           robot_arm / companion → params_json.topic 으로 payload publish (스키마 확정 전 임시)
                      5. automation_runs 기록 (skipped 포함), ack/response 릴레이 수신 시 결과 갱신
```

### 4.1 보유 아이템 조건 평가

- 판정 소스는 세션의 스토어 구매 내역 = `orchestration/{sessionId}/store/owned`와 동일한 집합.
- **규칙 단위**(`condition_json.required_product_ids`)와 **액션 단위**(`params_json.required_product_id`,
  선택) 두 층으로 둔다. 규칙 단위는 "아이템 없으면 규칙 전체 스킵", 액션 단위는 "이 액션만 건너뛰고
  나머지는 진행" (예: 간식 아이템 있을 때만 로봇팔 전달, 반려로봇 인사는 항상).
- 구매는 세션 중 언제든 일어나므로 **발화 시점**에 조회한다 (캐시 X). `once_per_session` 규칙이
  아이템 부재로 `missing_item` 스킵된 경우는 "발화한 것"으로 치지 않아, 이후 아이템을 사고
  다시 도착하면 발화된다.

### 4.2 디바이스 resolve 규칙

- 세션에 배정된 장소(`user_locations`)에 매핑된 `devices`(해당 `type`, `is_active=1`) 중 첫 번째.
- 없으면 액션을 `skipped: no device`로 로그에 남기고 **다음 액션은 계속 진행**한다 (한 디바이스 부재가 전체 규칙을 막지 않도록).

### 4.3 SPOT 큐와의 관계

- 자동화에서 나가는 SPOT 명령도 `SpotQueue`를 타므로 수동 명령(태블릿 `spot/command`, 선택지 `spot_action`)과 직렬화된다.
- 우선순위 정책은 §6 참고.

### 4.4 MQTT 토픽 (신규)

| Topic | 방향 | QoS | Retained | 설명 |
|---|---|---|---|---|
| `orchestration/{sessionId}/automation/fired` | S→C | 1 | X | 규칙 발화 알림 `{automation_id, name, location_id, actions:[{device_type, action, command_id, status}]}` — 태블릿이 "로봇이 움직입니다" 같은 안내를 띄우는 용도(선택) |

## 5. 백오피스 화면 구조

```
사이드바
├─ 장소 관리
│   └─ 장소 상세 (/locations/:id)
│       ├─ 기본 정보 / 태스크 / 콘텐츠           (기존)
│       └─ [NEW] 도착 자동화 탭                    ← 규칙의 "주 편집 화면"
│
└─ 로봇 연동   ← 기존 "SPOT 관리" 네비 트리를 이름 바꿔 확장
    ├─ SPOT 장소 관리 (/spot-management)          (기존, waypoint 매핑)
    ├─ [NEW] 자동화 규칙 전체 (/automations)       ← 장소·디바이스 축 read-mostly 목록
    ├─ [NEW] 자동화 실행 로그 (/automations/runs)  ← automation_runs 타임라인
    └─ 테스트 (/spot-test)                         (기존 + SPOT 위치 테스트)
```

**왜 장소 상세를 주 편집 화면으로 두나** — 어드민의 사고 흐름이 "집에 도착하면 →
반려로봇 인사 + SPOT 따라오기"처럼 **장소 중심**이고, 태스크·콘텐츠·돌발 이벤트도 이미
장소 상세에 모여 있어 "이 장소에 오면 무슨 일이 일어나는가"가 한 화면에서 보인다.
전체 목록은 "로봇팔이 어디어디서 움직이지?"를 역조회하는 보조 뷰.

### 5.1 장소 상세 → 도착 자동화 탭

```
┌─ 도착 자동화 ──────────────────────────────────────────── [+ 규칙 추가] ─┐
│                                                                           │
│ ▾ 집 도착 — 반려로봇 인사 + SPOT 추종              [활성 ●]  [시험 발화 ▾] │
│   트리거: 도착 · 조건: 아이 동반 무관 · 발화: 세션당 1회                    │
│   필요 아이템: 없음                                                        │
│   ┌────┬──────────┬──────────────┬───────────────────────┬────────┬──────┐ │
│   │ 순서│ 디바이스  │ 명령         │ 파라미터               │ 지연   │      │ │
│   ├────┼──────────┼──────────────┼───────────────────────┼────────┼──────┤ │
│   │ 1  │ 반려로봇  │ greet        │ {"voice":"hello"}      │ 0 ms   │ ↑↓ 🗑 │ │
│   │ 2  │ SPOT     │ follow       │ mode=start             │ 1500ms │ ↑↓ 🗑 │ │
│   └────┴──────────┴──────────────┴───────────────────────┴────────┴──────┘ │
│   [+ 액션 추가]                                                            │
│                                                                           │
│ ▸ 집 도착 (아이 동반) — 로봇팔 간식 전달          [활성 ○]  [시험 발화 ▾] │
│   필요 아이템: 🛒 간식 세트 (all)                                          │
└───────────────────────────────────────────────────────────────────────────┘
```

- 규칙 카드: 이름 · 트리거 · 조건 요약 · **필요 아이템 칩**(스토어 상품 다중 선택, all/any) · 발화 정책 · 활성 토글 · **시험 발화**(활성 세션 선택 → 해당 세션으로 즉시 실행, `automation_runs`에 `manual=true`로 기록)
- 액션 테이블: 순서 변경(↑↓), 삭제, 행 클릭 시 인라인/모달 편집
- 마지막 실행 결과 배지 (최근 run의 status) — 로그 화면으로 링크

### 5.2 자동화 규칙 전체 (/automations)

| 컬럼 | 설명 |
|---|---|
| 장소 | 클릭 → 장소 상세 자동화 탭 |
| 규칙명 | |
| 트리거 / 조건 | 요약 (필요 아이템 포함) |
| 액션 | 디바이스 칩 나열 (`SPOT` `반려로봇` …) |
| 활성 | 토글 (여기서도 바로 on/off) |
| 최근 발화 | 시각 + 상태 배지 |

필터: 장소 · 디바이스 타입 · 활성 여부.

### 5.3 액션 편집 폼 (디바이스 타입별 분기)

| 디바이스 | 입력 | 비고 |
|---|---|---|
| SPOT | `SpotOptionFields` **그대로 재사용** (`spot_action` / `spot_destination_mode` / scenario·variables·follow mode) | `navigate_to`의 destination은 지금과 동일하게 세션 장소 → waypoint label로 동적 계산 |
| Hub | `command`, `target`, `scenario_id`, `payload`(JSON) | `physicalai/hub/request` 포맷 확정됨 |
| 로봇팔 · 반려로봇 | **토픽 문자열 + payload JSON 자유 입력** + ⚠️ "스키마 미확정" 배지 | 스키마 확정되면 드롭다운/타입드 폼으로 교체. `session_id`는 서버가 자동 주입 |

공통: `delay_ms` 숫자 입력, 순서, **필요 아이템(선택)** — 이 액션만 해당 상품 보유 시 실행.

### 5.4 자동화 실행 로그 (/automations/runs)

```
시각        세션(페르소나)   장소    규칙                      상태      액션 결과
13:36:23    지호 (abc123)    집      집 도착 — 반려로봇+SPOT   fired     반려로봇 ✓ · SPOT ACCEPTED→SUCCESS
13:35:50    지호 (abc123)    마트    마트 도착 — 로봇팔        skipped   no device (robot_arm)
13:34:10    수아 (def456)    집      집 도착 (아이) — 간식     skipped   missing_item (간식 세트)
13:20:01    수아 (def456)    집      집 도착 — 반려로봇+SPOT   skipped   already_fired (once_per_session)
```

- 필터: 세션 · 장소 · 규칙 · 상태 · 기간
- 행 펼치면 `action_results_json` 원문 + 발행한 MQTT payload
- 사용자 상세(`/task-completions/:sessionUuid`)에도 "자동화" 탭으로 같은 데이터를 세션 필터 고정으로 노출

## 6. 정책 결정 사항

| # | 이슈 | 제안 |
|---|---|---|
| 1 | **수동 vs 자동 SPOT 명령 충돌** — 도착 규칙이 `follow`를 보낸 직후 사용자가 태블릿에서 `navigate_to`를 고르면? | **수동(사용자 선택) > 자동.** 자동 명령은 `stop` 외엔 진행 중 명령을 끊지 않고 큐 뒤에 붙는다. 역으로 수동 명령은 대기 중인 자동 명령을 건너뛸 수 있게 `SpotQueue`에 `source` 필드 추가 |
| 2 | **`every_arrival` 폭주** — Vision이 집↔마트 경계에서 깜빡이면 도착이 연달아 찍힘 | 규칙별 `cooldown_seconds` 기본 30초. `once_per_session`을 기본값으로 |
| 3 | **디바이스 부재** — 세션 장소에 해당 타입 디바이스가 없을 때 | 조용히 스킵하지 않고 `automation_runs`에 `skipped: no device`로 남김. 규칙 카드에 경고 배지 |
| 4 | **`zone_id='home'` 특례** — 집은 라운드로빈 없이 마지막 인스턴스로 고정(기존) | 자동화도 동일 인스턴스 기준으로 `first_visit_only` 판단. 집-아침/집-저녁이 같은 규칙을 공유하려면 장소 인스턴스마다 규칙을 따로 두거나, 향후 "zone 단위 규칙" 옵션 검토 |
| 5 | **세션 종료 시** | 세션 종료(`end-session`) 시 해당 세션의 대기 중 자동 액션(delay 중인 goroutine) 취소 |
| 6 | **아이템 조건과 `once_per_session`** | `missing_item` 스킵은 발화로 치지 않음 → 구매 후 재도착 시 발화. 시험 발화는 아이템 조건을 **무시할지** 토글 제공 |
| 7 | **서버 재기동** | delay 중이던 액션은 유실 허용 (전시 현장 특성상 수 초 단위라 영속화 불필요) |

## 7. 단계별 구현 순서

1. **마이그레이션 + sqlc** — §3 테이블 3개 (`-- +goose Up` 지시자 필수)
2. **서버 실행 엔진** — `internal/mqttx/automation.go`: `runLocationAutomations()` + `recordLocationChange` 훅. SPOT만 먼저, 로봇팔/반려로봇/Hub는 generic publish
3. **Admin REST** — `/admin/locations/:id/automations` CRUD, `/admin/automations`, `/admin/automations/runs`, `POST /admin/automations/:id/fire?user_id=` (시험 발화)
4. **백오피스** — 장소 상세 "도착 자동화" 탭 (SpotOptionFields 재사용) → 전체 목록 → 실행 로그
5. **문서** — `MQTT_SCHEMA-ORCHESTRATION_SERVER`에 `automation/fired` 토픽, 이 문서 상태를 "확정"으로
6. (스키마 확정 후) 로봇팔·반려로봇 타입드 폼 교체

## 8. 미결 사항

- [ ] 로봇팔 · 반려로봇 MQTT 스키마 (각 팀 작성 대기) — 확정 전까지 JSON 자유 입력
- [ ] `leave` / `dwell` 트리거 실제 수요 확인 — Vision이 "프레임에서 사라지면 발행 안 함" 특성이라 `leave`는 타임아웃 기반이 되어야 함
- [ ] `orchestration/{sessionId}/automation/fired`를 태블릿이 실제로 쓸지 (FE 팀 확인)
- [ ] 장소 인스턴스 단위 규칙 vs zone 단위 규칙 (§6-4)
- [ ] 아이템 "소모" 여부 — 로봇팔이 간식을 전달하면 보유 목록에서 차감해야 하는지 (현재 `store/owned`는 누적 보유만 표현)
