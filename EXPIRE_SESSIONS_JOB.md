# expire-sessions 배치 잡 — 빌드 & 배포 가이드

> `orchestration-server`의 비활성 세션(24시간 이상 `last_activity_at` 갱신 없음)을
> 자동 종료(`users.ended_at` 세팅)하는 K8s CronJob.
>
> 소스: `orchestration-server/cmd/expire-sessions`, `Dockerfile.expire-sessions`
> 차트: `devops/charts/job`

---

## 1. 배경

`orchestration-server`는 세션(=사용자, `users` 테이블) 활성 상태를 두 가지 방식으로 관리한다.

| 방식 | 위치 | 주기 | 비고 |
|------|------|------|------|
| 인메모리 정리 루프 | `internal/mqttx/session_store.go` `SessionStore.StartCleanup` | 1분 | 서버 프로세스가 떠 있는 동안만 동작 |
| K8s CronJob (이 문서) | `cmd/expire-sessions` | 스케줄 설정값 (기본 매시 13분) | 서버 재시작 직후 공백 구간, 인메모리 상태 유실 등을 커버하는 이중 안전망 |

두 메커니즘 모두 같은 규칙을 쓴다: `ended_at IS NULL AND last_activity_at < now - TTL` 인 사용자를 `ended_at = now`로 종료 처리.

> **주의:** `ended_at`을 세팅해도 MQTT 핸들러(`task/start`, `task/complete`, `task/skip` 등)는
> 현재 `ended_at`을 체크하지 않는다. 디바이스가 만료된 세션 ID로 계속 발행하면 서버는
> 여전히 처리한다 — 별도 이슈로 트래킹 중, 아직 미해결.

---

## 2. 빌드 (CI)

`orchestration-server/.github/workflows/ci.yml`의 `expire-sessions-docker-build` 잡이
`main`/`master`/`develop` 브랜치 푸시마다 자동으로:

1. `Dockerfile.expire-sessions`로 이미지 빌드
2. `ghcr.io/<repository_owner>/orchestration-server-expire-sessions:latest`로 태깅
3. GHCR에 푸시 (버전 태그 없음, latest 단일 태그 — 용량 절약을 위해 backend/backoffice 이미지와 동일한 정책)

수동으로 로컬 빌드하려면:

```bash
cd orchestration-server
docker build -f Dockerfile.expire-sessions -t orchestration-server-expire-sessions:local .
```

---

## 3. 배포 (Helm)

차트: `devops/charts/job` — 상시 서비스(`infra`, `backoffice`)와 분리된 배치 전용 chart.
기본값은 `expireSessions.enabled: false`이므로 필요한 클러스터에서만 명시적으로 켠다.

### 3.1 DB 접속 정보

이 배치는 **클러스터 내부 `infra` chart의 DB를 보지 않는다.** 외부(운영) DB 주소를
직접 넘겨야 한다. 두 가지 방법:

**A. 이미 존재하는 Secret 참조 (권장 — values에 평문 노출 없음)**

```bash
kubectl create secret generic expire-sessions-db \
  --from-literal=database-url='postgres://user:pass@external-db.example.com:5432/orchestration?sslmode=require'

helm install job ./charts/job \
  --set expireSessions.enabled=true \
  --set database.existingSecret.name=expire-sessions-db \
  --set database.existingSecret.key=database-url
```

**B. URL 값을 바로 넘겨서 chart가 Secret 생성**

```bash
helm install job ./charts/job \
  --set expireSessions.enabled=true \
  --set database.url='postgres://user:pass@external-db.example.com:5432/orchestration?sslmode=require'
```

### 3.2 설정값 (values.yaml 발췌)

| 키 | 기본값 | 설명 |
|----|--------|------|
| `expireSessions.enabled` | `false` | CronJob 생성 여부 |
| `expireSessions.image.repository` | `ghcr.io/zero1ne-26/orchestration-server-expire-sessions` | 이미지 |
| `expireSessions.image.tag` | `latest` | 태그 |
| `expireSessions.schedule` | `"13 * * * *"` | 매시 13분 (정각 부하 회피) |
| `expireSessions.sessionTtlHours` | `24` | 비활성 허용 시간 |
| `expireSessions.concurrencyPolicy` | `Forbid` | 이전 실행이 안 끝났으면 새 실행 스킵 |
| `expireSessions.activeDeadlineSeconds` | `120` | 잡이 이 시간 넘게 돌면 강제 종료 |
| `expireSessions.backoffLimit` | `2` | 실패 시 재시도 횟수 |
| `database.url` / `database.existingSecret.*` | `""` | 위 3.1 참고 |

값을 바꾸고 싶으면 `--set key=value`를 추가하거나 `-f my-values.yaml`로 오버라이드한다.

---

## 4. 배포 후 확인

```bash
# CronJob 등록 확인
kubectl get cronjob

# 스케줄을 기다리지 않고 즉시 1회 실행해보기
kubectl create job --from=cronjob/expire-sessions manual-test-run

# 실행 로그 확인 (JSON 구조화 로그, expired 필드로 처리 건수 확인)
kubectl logs job/manual-test-run

# 과거 실행 이력 (successfulJobsHistoryLimit/failedJobsHistoryLimit 만큼 보관)
kubectl get jobs -l app.kubernetes.io/name=expire-sessions
```

정상 종료 시 로그 예:

```json
{"level":"INFO","msg":"expire-sessions done","expired":3,"ttl_hours":24,"cutoff":"2026-08-07T13:13:00Z"}
```

---

## 5. 업그레이드 / 제거

```bash
helm upgrade job ./charts/job --reuse-values --set expireSessions.schedule="0 */2 * * *"
helm uninstall job
```
