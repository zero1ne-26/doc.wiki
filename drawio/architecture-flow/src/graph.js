// zer01ne 배포 아키텍처 (Deployment View) (2026-09-25 기준)
//
// 근거: devops/deploy/docker-compose.yml, devops/deploy/orchestration/nginx.conf,
//       OCI VM nginx-proxy(/home/ubuntu/docker-compose, devops 리포 밖),
//       orchestration-server/internal/{mqttx,handlers,config}, hub/README.md, doc.wiki/MQTT_SCHEMA-*.md
//
// 좌표는 전부 수동 배치(부모 기준 상대좌표). 계층(위→아래):
//   ① Clients → ② Ingress → ③ Application · ⑤ External(오른쪽 열) → ④ Platform → ⑥ Field Devices

// ── 엣지 종류 ────────────────────────────────────────────────────────────────
export const EDGE_KINDS = {
  http: { label: 'HTTP / REST', color: 'var(--e-http)' },
  mqtt: { label: 'MQTT', color: 'var(--e-mqtt)' },
  data: { label: '데이터 (DB · S3 · SQS)', color: 'var(--e-data)' },
  tele: { label: '텔레메트리 · 로그 · CD', color: 'var(--e-tele)' },
};

// ── 노드 종류 (카드 색) ─────────────────────────────────────────────────────
export const NODE_KINDS = {
  actor: '사람',
  ingress: '프록시',
  core: '코어 서비스',
  module: '서버 모듈',
  app: '앱',
  job: '배치',
  broker: '브로커',
  store: '저장소',
  oss: '통합',
  obs: '관측',
  host: '호스트 서비스',
  ext: '외부 SaaS',
  device: '현장 디바이스',
  net: '네트워크',
};

const FULL_W = 2360;
const MAIN_W = 2020;

// ── 계층 · 그룹 ─────────────────────────────────────────────────────────────
const layers = [
  { id: 'L1', title: '① Clients', x: 0, y: 0, w: FULL_W, h: 170 },
  { id: 'L2', title: '② Ingress', x: 0, y: 210, w: FULL_W, h: 270 },
  { id: 'L3', title: '③ Application — mac-studio · Docker Compose (network: edge)', x: 0, y: 520, w: MAIN_W, h: 480 },
  { id: 'L4', title: '④ Platform Services — mac-studio', x: 0, y: 1040, w: MAIN_W, h: 420 },
  { id: 'L5', title: '⑤ External SaaS', x: MAIN_W + 40, y: 520, w: FULL_W - MAIN_W - 40, h: 940 },
  { id: 'L6', title: '⑥ Field Devices — 전시장', x: 0, y: 1500, w: FULL_W, h: 260 },
];

const groups = [
  { id: 'G_oci', parent: 'L2', title: 'OCI VM · 146.56.38.67 · 공개 진입점', x: 40, y: 50, w: 560, h: 190 },
  { id: 'server', parent: 'L3', title: 'orchestration-server', sub: 'Go 1.25 · Gin · :8080 · ghcr.io/zero1ne-26', x: 300, y: 50, w: 1150, h: 400, core: true },
  { id: 'G_host', parent: 'L2', title: 'mac-studio 호스트 서비스 (compose 밖)', x: 1540, y: 50, w: 790, h: 190 },
  { id: 'G_msg', parent: 'L4', title: 'Messaging', x: 40, y: 50, w: 270, h: 340 },
  { id: 'G_data', parent: 'L4', title: 'Data', x: 340, y: 50, w: 500, h: 340 },
  { id: 'G_integ', parent: 'L4', title: 'Integrations', x: 1720, y: 50, w: 270, h: 340 },
  { id: 'G_obs', parent: 'L4', title: 'Observability', x: 870, y: 50, w: 820, h: 340 },
];

// ── 노드 ────────────────────────────────────────────────────────────────────
// sub: 카드에 보이는 짧은 설명 / detail: 클릭 시 패널 / src: 근거 파일
const nodes = [
  // ① Clients
  { id: 'admin', parent: 'L1', kind: 'actor', x: 560, y: 55, title: '운영자 / 개발자', sub: '백오피스 · Grafana · Jaeger · Dozzle',
    detail: ['외부: OCI 8443(HTTPS)/8090 → 로그인 게이트 경유', 'tailnet · LAN: mac-studio:8090 직접 (인증 없음)'] },
  { id: 'tablet', parent: 'L1', kind: 'actor', x: 1320, y: 55, title: '방문객 태블릿', sub: '브라우저 → tablet-fe',
    detail: ['전시장 LAN: mac-studio :80 직접', '외부: OCI :8080 → mac-studio:80 (HTML 요청만 로그인 게이트)'] },

  // ② Ingress
  { id: 'proxy', parent: 'G_oci', kind: 'ingress', x: 20, y: 50, w: 250, title: 'nginx-proxy', sub: '8090 HTTP · 8443 HTTPS (mkcert)\n8080 → tablet · /car1 /car2 /minio\n/penpot (게이트 없음)',
    detail: ['OCI /home/ubuntu/docker-compose (docker-compose v1, devops 리포 밖)', '443은 k3s traefik 점유 → HTTPS는 8443', 'jscoule.site 는 공개 DNS 없음 → mkcert 인증서', 'extra_hosts: creator-mac-studio.tail69930a.ts.net = 100.114.2.89'] },
  { id: 'gate', parent: 'G_oci', kind: 'ingress', x: 300, y: 50, w: 240, title: '로그인 게이트', sub: 'auth_request → /api/admin/auth/me\n/goadmin /jaeger /dozzle · tablet HTML',
    detail: ['2026-08-29부터 게이트는 OCI 에만 있음 (edge nginx 의 auth_request 제거)', 'tablet(8080) 블록은 Accept: text/html 만 418 → @tablet_html_auth'] },
  { id: 'tailnet', parent: 'L2', kind: 'net', x: 700, y: 110, w: 220, title: 'Tailscale tailnet', sub: 'OCI → mac-studio:8090 · :80\n100.114.2.89' },
  { id: 'edge', parent: 'L2', kind: 'ingress', x: 1040, y: 70, w: 420, title: 'orchestration-nginx (edge)', sub: ':8090 → /admin /admin2 /api /ws /docs /asyncapi\n            /s3 /jaeger /dozzle /grafana · /mqtt-ws→9001\n:80 → tablet-fe (+ /s3)',
    detail: ['nginx:1.27-alpine · devops/deploy/orchestration/nginx.conf (orchestration-server/nginx.conf 사본은 미반영)', 'proxy_pass 대상은 기동 시 1회 DNS resolve → 서비스 재생성 후 502 나면 nginx restart', '/production/*.html 은 레거시 정적 파일'],
    src: 'devops/deploy/orchestration/nginx.conf' },

  // ③ Application
  { id: 'backoffice', parent: 'L3', kind: 'app', x: 40, y: 60, w: 230, title: 'orchestration-backoffice', sub: 'React 19 + Vite SPA\n/admin (구) · /admin2 (v2)',
    detail: ['src/react/admin/ SPA (production/*.html + v4/*-admin.js 는 레거시)', '/admin2 에 전 화면 이식 완료, /admin 과 api.ts 공유'] },
  { id: 'cron', parent: 'L3', kind: 'job', x: 40, y: 300, w: 230, title: 'expire-sessions', sub: '배치 · SESSION_TTL_HOURS\n비활성 세션 종료', src: 'orchestration-server/cmd/expire-sessions' },
  { id: 'tabletfe', parent: 'L3', kind: 'app', x: 1490, y: 60, w: 220, title: 'tablet-fe', sub: '태블릿 프론트 :3000\n/api/{orchestration,cctv}/stream',
    detail: ['edge :80(→8081) 뒤, image tablet-fe:latest (로컬 빌드)'] },

  // orchestration-server 모듈 (5 × 2) — 외부 SaaS 로 나가는 모듈은 오른쪽, DB·S3·SQS 로 가는 모듈은 아래 줄
  ...[
    ['rest', 'REST API', '/api · /docs · /asyncapi\n/dashboard · /intro · /memos', 'internal/handlers'],
    ['ws', 'WebSocket Hub', '/ws/mqtt\n브라우저 ↔ MQTT 중계', 'internal/server'],
    ['mqttx', 'mqttx', '세션 · 태스크 · 이벤트 · 페르소나\n도착 자동화 · 반려로봇 행동', 'internal/mqttx'],
    ['auth', 'adminauth', '세션 · Naver/GitHub OAuth\nIP 차단 · 감사 로그', 'internal/adminauth'],
    ['llm', 'llm', 'OpenAI · Claude · Gemini · Ollama\nfailover + Whisper STT', 'internal/llm'],
    ['db', 'db · migrate', 'sqlc · pgx · goose\n기동 시 마이그레이션', 'internal/db'],
    ['storage', 'storage', 'S3 업로드\n페르소나 이미지 · 음성', 'internal/storage'],
    ['devq', 'devicequeue', 'SQS FIFO / memory\nSPOT · 팔 · REX · Hub 직렬화', 'internal/devicequeue'],
    ['ha', 'ha · equipment', 'Home Assistant 클라이언트\nLG 가전 운전 모드', 'internal/ha'],
    ['tel', 'telemetry · logger', 'OTel · otelsql · Discord\nmqtt.request/handled/publish 로그', 'internal/telemetry'],
  ].map(([id, title, sub, src], i) => ({
    id, parent: 'server', kind: 'module', x: 20 + (i % 5) * 225, y: 80 + Math.floor(i / 5) * 160, w: 210, title, sub,
    src: `orchestration-server/${src}`,
  })),

  { id: 'penpot', parent: 'G_host', kind: 'host', x: 20, y: 60, w: 220, title: 'Penpot', sub: ':9002 · 디자인 툴', detail: ['OCI /penpot/ → mac-studio:9002 (게이트 없음)'] },
  { id: 'minio', parent: 'G_host', kind: 'host', x: 275, y: 60, w: 220, title: 'MinIO', sub: ':9100', detail: ['OCI :8080/minio/ → mac-studio:9100'] },
  { id: 'carapp', parent: 'G_host', kind: 'host', x: 530, y: 60, w: 220, title: '미래차 앱 car1 · car2', sub: ':8100 · :8102 (8101 내부용)', detail: ['OCI :8080/car1 → :8100, /car2 → :8102'] },

  // ④ Platform
  { id: 'mosquitto', parent: 'G_msg', kind: 'broker', x: 20, y: 90, w: 230, title: 'Mosquitto 2.0', sub: '1883 MQTT · 9001 WebSocket\nACL: oc · fe-viewer · hub …',
    detail: ['fe-viewer 계정은 cctv/# · robot/# 읽기 전용 (발행은 조용히 버려짐)', '디바이스 흉내 발행은 oc(BE_MQTT_*) 계정'], src: 'devops/deploy/mosquitto' },
  { id: 'postgres', parent: 'G_data', kind: 'store', x: 20, y: 50, w: 220, title: 'PostgreSQL 15+', sub: '호스트 DB · BE_DATABASE_URL',
    detail: ['compose 밖 — DATABASE_URL 로만 연결', 'updated_at 트리거 없음(쿼리별 수동)'] },
  { id: 's3', parent: 'G_data', kind: 'store', x: 260, y: 50, w: 220, title: 'ministack S3', sub: ':4566 · persona-images\nvoice-recordings' },
  { id: 'sqs', parent: 'G_data', kind: 'store', x: 20, y: 200, w: 220, title: 'ministack SQS FIFO', sub: 'device-commands.fifo', detail: ['비우면 서버 내 메모리 큐로 대체'] },
  { id: 'homeassistant', parent: 'G_integ', kind: 'oss', x: 20, y: 50, w: 230, title: 'Home Assistant 2026.1', sub: ':8123 · LG ThinQ 통합' },
  { id: 'cctv', parent: 'G_integ', kind: 'oss', x: 20, y: 200, w: 230, title: 'cctv-relay (go2rtc 1.9)', sub: 'RTSP → WebRTC 8555 · 1984' },
  { id: 'jaeger', parent: 'G_obs', kind: 'obs', x: 20, y: 50, w: 240, title: 'Jaeger v2', sub: 'OTLP 4317/4318 · UI /jaeger' },
  { id: 'prometheus', parent: 'G_obs', kind: 'obs', x: 290, y: 50, w: 240, title: 'Prometheus v3', sub: 'SPM spanmetrics\n← Jaeger :8889 scrape' },
  { id: 'dozzle', parent: 'G_obs', kind: 'obs', x: 560, y: 50, w: 240, title: 'Dozzle · /dozzle', sub: 'docker.sock → 로그 실시간 tail' },
  { id: 'alloy', parent: 'G_obs', kind: 'obs', x: 20, y: 200, w: 240, title: 'Grafana Alloy', sub: 'docker.sock → 전 컨테이너 로그 수집' },
  { id: 'loki', parent: 'G_obs', kind: 'obs', x: 290, y: 200, w: 240, title: 'Loki 3.5', sub: '로그 저장 · 30일\n← Alloy push · Grafana LogQL' },
  { id: 'grafana', parent: 'G_obs', kind: 'obs', x: 560, y: 200, w: 240, title: 'Grafana 11 · /grafana/', sub: '세션 타임라인 대시보드',
    detail: ['익명 Viewer 허용(OCI 게이트 뒤), 편집은 admin 로그인', 'grafana/dashboards/session-timeline.json 자동 프로비저닝'] },

  // ⑤ External
  ...[
    ['llmapi', 'LLM API', 'OpenAI · Anthropic · Gemini'],
    ['whisper', 'OpenAI Whisper', '음성 → 텍스트 (STT)'],
    ['oauth', 'Naver · GitHub OAuth', '백오피스 로그인'],
    ['discord', 'Discord Webhook', 'Error 로그 알림'],
    ['thinq', 'LG ThinQ Cloud', '가전 제어'],
    ['ci', 'GitHub Actions · GHCR', 'CI → dispatch → devops CD'],
  ].map(([id, title, sub], i) => ({ id, parent: 'L5', kind: 'ext', x: 20, y: 70 + i * 140, w: 240, title, sub })),

  // ⑥ Field
  ...[
    ['vision', 'Vision', '카메라 트래킹\ncctv/person/zone · emotion · profile'],
    ['spot', 'SPOT 로봇', 'robot/{id}/command · ack\nstate · estop · waypoints'],
    ['arm', '로봇팔', 'robot/{id}/* (mqttx/arm.go)'],
    ['rex', '반려로봇 REX (KAIST)', 'robot/REX/* · CloudEvents'],
    ['car', '미래차', 'future-car/request · ai/mode'],
    ['hubbox', 'Hub 브리지 (Python)', 'diorama/{device}/request\nresponse · status(LWT)'],
    ['tree', 'AI NEURAL TREE', 'Arduino · Hub 에서 USB 시리얼\nTREE_ON/OFF/STATUS'],
    ['camera', 'RTSP 카메라', '전시장 CCTV'],
    ['lg', 'LG ThinQ 가전', 'ThinQ 클라우드 경유'],
  ].map(([id, title, sub], i) => ({ id, parent: 'L6', kind: 'device', x: 20 + i * 260, y: 70, w: 235, title, sub })),
];

// ── 엣지 ────────────────────────────────────────────────────────────────────
// [source, target, kind, label, opts]  — 핸들 기본은 source 아래(b) → target 위(t)
// opts.s / opts.t 로 핸들 변경: t · b · l · r
// opts.cx / opts.cy: smoothstep 꺾이는 x·y (절대좌표) — 평행선·라벨 겹침 분리용
// opts.ls: pts 경로에서 라벨을 둘 구간 번호 (기본: 가장 긴 구간)
// opts.pts: 경유점 [{x}|{y}, …] — 각 항목이 한 축만 바꾸는 직교 경로 (절대좌표). 자동 경로가 카드를 관통할 때
const edges = [
  ['admin', 'proxy', 'http', 'HTTPS 8443 / 8090', { cy: 135 }],
  ['admin', 'edge', 'http', 'tailnet · LAN 직접 (인증 없음)', { dashed: true, cy: 158 }],
  ['tablet', 'edge', 'http', 'LAN :80', { cy: 135 }],
  ['tablet', 'proxy', 'http', '외부 :8080', { dashed: true, cy: 188 }],
  ['proxy', 'gate', 'http', '', { s: 'r', t: 'l' }],
  ['gate', 'tailnet', 'http', '', { s: 'r', t: 'l' }],
  ['tailnet', 'edge', 'http', '', { s: 'r', t: 'l' }],
  ['tailnet', 'G_host', 'http', '/penpot · /car1 /car2 · /minio (게이트 없음)', { dashed: true, t: 'b' }],

  ['edge', 'backoffice', 'http', '/admin · /admin2 · /'],
  ['edge', 'rest', 'http', '/api · /docs'],
  ['edge', 'ws', 'http', '/ws/mqtt'],
  ['edge', 'tabletfe', 'http', ':80 → :3000'],
  ['edge', 'mosquitto', 'mqtt', '/mqtt-ws → 9001 (브라우저 MQTT)', { s: 'l', t: 'l', pts: [{ x: 990 }, { y: 502 }, { x: -24 }] }],
  ['edge', 'G_obs', 'tele', '/jaeger · /dozzle · /grafana', { s: 'r', t: 't', pts: [{ x: 1477 }, { y: 1006 }], ls: 2 }],

  ['ws', 'mqttx', 'mqtt', '', { s: 'r', t: 'l' }],
  ['mqttx', 'devq', 'http', ''],

  ['mqttx', 'mosquitto', 'mqtt', 'MQTT 1883 · sub orchestration/# robot/+/* cctv/*', { both: true, t: 't', pts: [{ y: 772 }, { x: 284 }, { y: 1150 }] }],
  ['tabletfe', 'cctv', 'http', 'WebRTC', {}],
  ['db', 'postgres', 'data', 'DATABASE_URL'],
  ['cron', 'postgres', 'data', '비활성 세션 종료'],
  ['storage', 's3', 'data', '이미지 · 음성'],
  ['devq', 'sqs', 'data', '명령 직렬화'],
  ['ha', 'homeassistant', 'http', 'REST · HA_TOKEN', { cy: 1030 }],
  ['tel', 'jaeger', 'tele', 'OTLP gRPC 4317'],
  ['jaeger', 'prometheus', 'tele', '', { s: 'r', t: 'l' }],
  ['alloy', 'loki', 'tele', '', { s: 'r', t: 'l' }],
  ['grafana', 'loki', 'tele', '', { s: 'l', t: 'r' }],

  ['llm', 'llmapi', 'http', 'chat · summarize · narration', { s: 'r', t: 'l' }],
  ['llm', 'whisper', 'http', 'STT', { s: 'r', t: 'l' }],
  ['auth', 'oauth', 'http', '로그인', { s: 't', t: 'l', pts: [{ y: 630 }, { x: 1463 }] }],
  ['tel', 'discord', 'tele', 'Error 알림', { s: 'r', t: 'l' }],
  ['homeassistant', 'thinq', 'http', 'ThinQ 통합', { s: 'r', t: 'l' }],
  ['ci', 'server', 'tele', 'GHCR 이미지 · CD', { s: 'l', t: 'r' }],

  ['mosquitto', 'vision', 'mqtt', 'cctv/person/* ↑ · server/session/* ↓', { both: true }],
  ['mosquitto', 'spot', 'mqtt', 'robot/{id}/*', { both: true }],
  ['mosquitto', 'arm', 'mqtt', 'robot/{id}/*', { both: true }],
  ['mosquitto', 'rex', 'mqtt', 'robot/REX/*', { both: true }],
  ['mosquitto', 'car', 'mqtt', 'future-car/*', { both: true }],
  ['mosquitto', 'hubbox', 'mqtt', 'diorama/#', { both: true }],
  ['hubbox', 'tree', 'data', '', { s: 'r', t: 'l' }],
  ['camera', 'cctv', 'http', 'RTSP', { s: 't', t: 'l' }],
  ['thinq', 'lg', 'http', '가전 제어'],
];

// ── React Flow 형태로 변환 ──────────────────────────────────────────────────
export function buildGraph() {
  const rfNodes = [];
  for (const l of layers) {
    rfNodes.push({
      id: l.id, type: 'layer', position: { x: l.x, y: l.y },
      data: { title: l.title }, style: { width: l.w, height: l.h },
      selectable: false, draggable: false, zIndex: -2,
    });
  }
  for (const g of groups) {
    rfNodes.push({
      id: g.id, type: 'box', parentId: g.parent, position: { x: g.x, y: g.y },
      data: { title: g.title, sub: g.sub, core: g.core, detail: g.detail },
      style: { width: g.w, height: g.h }, zIndex: -1,
      selectable: !!g.core,
    });
  }
  for (const n of nodes) {
    rfNodes.push({
      id: n.id, type: 'card', parentId: n.parent, extent: 'parent', position: { x: n.x, y: n.y },
      data: { kind: n.kind, title: n.title, sub: n.sub, detail: n.detail, src: n.src },
      style: { width: n.w ?? 220 }, zIndex: 10,
    });
  }

  const rfEdges = edges.map(([source, target, kind, label, o = {}], i) => ({
    id: `e${i}-${source}-${target}`,
    source, target,
    sourceHandle: o.s ?? 'b',
    targetHandle: `${o.t ?? 't'}-in`,
    type: 'flex',
    label: label || undefined,
    data: { kind, dashed: !!o.dashed, both: !!o.both, cx: o.cx, cy: o.cy, pts: o.pts, ls: o.ls },
  }));

  return { nodes: rfNodes, edges: rfEdges };
}

export const TITLE_OF = Object.fromEntries([
  ...nodes.map((n) => [n.id, n.title]),
  ...groups.map((g) => [g.id, g.title]),
]);
