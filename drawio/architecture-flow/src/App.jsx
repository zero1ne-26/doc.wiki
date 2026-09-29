import { useMemo, useState, useCallback } from 'react';
import {
  ReactFlow, Background, Controls, MiniMap, Handle, Position, MarkerType, Panel, BaseEdge, getSmoothStepPath,
} from '@xyflow/react';
import { buildGraph, EDGE_KINDS, NODE_KINDS, TITLE_OF } from './graph.js';

const SIDES = { t: Position.Top, b: Position.Bottom, l: Position.Left, r: Position.Right };

// 네 방향 모두 source(id: t|b|l|r) + target(id: t-in …) 핸들
function Handles() {
  return Object.entries(SIDES).flatMap(([id, pos]) => [
    <Handle key={id} id={id} type="source" position={pos} className="h" />,
    <Handle key={`${id}-in`} id={`${id}-in`} type="target" position={pos} className="h" />,
  ]);
}

function LayerNode({ data }) {
  return <div className="layer"><span>{data.title}</span></div>;
}

function BoxNode({ data, selected }) {
  return (
    <div className={`box ${data.core ? 'box-core' : ''} ${selected ? 'sel' : ''} ${data.dim ? 'dim' : ''}`}>
      <Handles />
      <div className="box-title">{data.title}</div>
      {data.sub && <div className="box-sub">{data.sub}</div>}
    </div>
  );
}

function CardNode({ data, selected }) {
  return (
    <div className={`card k-${data.kind} ${selected ? 'sel' : ''} ${data.dim ? 'dim' : ''}`}>
      <Handles />
      <div className="card-kind">{NODE_KINDS[data.kind]}</div>
      <div className="card-title">{data.title}</div>
      {data.sub && <div className="card-sub">{data.sub}</div>}
    </div>
  );
}

const nodeTypes = { layer: LayerNode, box: BoxNode, card: CardNode };

// 직교 폴리라인을 모서리 둥글게 SVG path 로
function roundedPath(pts, r = 8) {
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]];
    const r1 = Math.min(r, Math.hypot(b.x - a.x, b.y - a.y) / 2, Math.hypot(c.x - b.x, c.y - b.y) / 2);
    const u = (p, q) => { const l = Math.hypot(q.x - p.x, q.y - p.y) || 1; return { x: (q.x - p.x) / l, y: (q.y - p.y) / l }; };
    const ua = u(b, a); const uc = u(b, c);
    d += ` L ${b.x + ua.x * r1} ${b.y + ua.y * r1} Q ${b.x} ${b.y} ${b.x + uc.x * r1} ${b.y + uc.y * r1}`;
  }
  const last = pts[pts.length - 1];
  return `${d} L ${last.x} ${last.y}`;
}

// smoothstep + 꺾임 위치 지정(cx·cy) 또는 경유점(pts) 경로
function FlexEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, style, markerEnd, markerStart,
  label, labelStyle, labelShowBg, labelBgStyle, labelBgPadding, labelBgBorderRadius }) {
  let path; let labelX; let labelY;
  if (data?.pts) {
    const pts = [{ x: sourceX, y: sourceY }];
    for (const p of data.pts) {
      const prev = pts[pts.length - 1];
      pts.push({ x: p.x ?? prev.x, y: p.y ?? prev.y });
    }
    const cur = pts[pts.length - 1];
    const horizontalIn = targetPosition === Position.Left || targetPosition === Position.Right;
    pts.push(horizontalIn ? { x: cur.x, y: targetY } : { x: targetX, y: cur.y });
    pts.push({ x: targetX, y: targetY });
    path = roundedPath(pts);
    // 라벨은 data.ls 번째 구간(없으면 가장 긴 구간) 가운데
    let best = 0; let bi = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      if (l > best) { best = l; bi = i; }
    }
    if (data.ls != null) bi = data.ls;
    labelX = (pts[bi].x + pts[bi + 1].x) / 2;
    labelY = (pts[bi].y + pts[bi + 1].y) / 2;
  } else {
    [path, labelX, labelY] = getSmoothStepPath({
      sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition,
      borderRadius: 8, centerX: data?.cx, centerY: data?.cy,
    });
  }
  return (
    <BaseEdge id={id} path={path} style={style} markerEnd={markerEnd} markerStart={markerStart}
      label={label} labelX={labelX} labelY={labelY} labelStyle={labelStyle} labelShowBg={labelShowBg}
      labelBgStyle={labelBgStyle} labelBgPadding={labelBgPadding} labelBgBorderRadius={labelBgBorderRadius} />
  );
}

const edgeTypes = { flex: FlexEdge };

export default function App() {
  const base = useMemo(buildGraph, []);
  const [nodes, setNodes] = useState(base.nodes);
  const [selected, setSelected] = useState(null);
  const [kinds, setKinds] = useState({ http: true, mqtt: true, data: true, tele: true });
  const [showLabels, setShowLabels] = useState(true);

  const onNodesChange = useCallback((changes) => {
    setNodes((ns) => {
      const byId = new Map(ns.map((n) => [n.id, n]));
      for (const c of changes) {
        if (c.type === 'position' && c.position && byId.has(c.id)) byId.set(c.id, { ...byId.get(c.id), position: c.position });
        if (c.type === 'dimensions' && c.dimensions && byId.has(c.id)) byId.set(c.id, { ...byId.get(c.id), measured: c.dimensions });
      }
      return ns.map((n) => byId.get(n.id));
    });
  }, []);

  // 선택 노드와 연결된 노드 집합 (부모 그룹에 붙은 엣지도 포함)
  const related = useMemo(() => {
    if (!selected) return null;
    const set = new Set([selected]);
    for (const e of base.edges) {
      if (!kinds[e.data.kind]) continue;
      if (e.source === selected) set.add(e.target);
      if (e.target === selected) set.add(e.source);
    }
    return set;
  }, [selected, base.edges, kinds]);

  const viewNodes = useMemo(() => nodes.map((n) => {
    if (n.type === 'layer') return n;
    const dim = related ? !related.has(n.id) && !(n.type === 'box' && [...related].some((id) => nodes.find((m) => m.id === id)?.parentId === n.id)) : false;
    return { ...n, selected: n.id === selected, data: { ...n.data, dim } };
  }), [nodes, related, selected]);

  const viewEdges = useMemo(() => base.edges.filter((e) => kinds[e.data.kind]).map((e) => {
    const color = EDGE_KINDS[e.data.kind].color;
    const hot = selected && (e.source === selected || e.target === selected);
    const dim = selected && !hot;
    return {
      ...e,
      label: showLabels || hot ? e.label : undefined,
      animated: e.data.kind === 'mqtt' && !dim,
      zIndex: hot ? 1 : 0,
      className: `ed ed-${e.data.kind} ${dim ? 'dim' : ''} ${hot ? 'hot' : ''}`,
      style: {
        stroke: color,
        strokeWidth: hot ? 3 : e.data.kind === 'tele' ? 1.5 : 2,
        strokeDasharray: e.data.dashed ? '6 5' : e.data.kind === 'data' ? '5 4' : e.data.kind === 'tele' ? '2 4' : undefined,
      },
      labelStyle: { fill: color, fontWeight: 600, fontSize: 11 },
      labelBgStyle: { fill: 'var(--label-bg)' },
      labelBgPadding: [4, 2],
      labelBgBorderRadius: 4,
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 16, height: 16 },
      markerStart: e.data.both ? { type: MarkerType.ArrowClosed, color, width: 16, height: 16 } : undefined,
    };
  }), [base.edges, kinds, showLabels, selected]);

  const sel = selected && nodes.find((n) => n.id === selected);
  const selEdges = selected ? base.edges.filter((e) => e.source === selected || e.target === selected) : [];

  return (
    <div className="wrap">
      <ReactFlow
        nodes={viewNodes}
        edges={viewEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        zIndexMode="manual"
        onNodesChange={onNodesChange}
        onNodeClick={(_, n) => n.type !== 'layer' && setSelected(n.id === selected ? null : n.id)}
        onPaneClick={() => setSelected(null)}
        colorMode="system"
        fitView
        fitViewOptions={{ padding: 0.04 }}
        minZoom={0.15}
        maxZoom={2.5}
        nodesConnectable={false}
        nodesDraggable={false}
        elevateNodesOnSelect={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={24} size={1} color="var(--grid)" />
        <Controls showInteractive={false} />
        <MiniMap pannable zoomable nodeColor={(n) => (n.type === 'layer' ? 'var(--mm-layer)' : n.type === 'box' ? 'var(--mm-box)' : 'var(--mm-card)')} />

        <Panel position="top-left" className="panel head">
          <h1>zer01ne 배포 아키텍처</h1>
          <p>Deployment View · 2026-09-25 기준 · 노드 클릭 → 연결 강조</p>
          <div className="legend">
            {Object.entries(EDGE_KINDS).map(([k, v]) => (
              <label key={k} className={kinds[k] ? '' : 'off'}>
                <input type="checkbox" checked={kinds[k]} onChange={() => setKinds((s) => ({ ...s, [k]: !s[k] }))} />
                <svg width="28" height="8"><line x1="0" y1="4" x2="28" y2="4" stroke={v.color} strokeWidth="2.5"
                  strokeDasharray={k === 'data' ? '5 4' : k === 'tele' ? '2 4' : undefined} /></svg>
                {v.label}
              </label>
            ))}
            <label>
              <input type="checkbox" checked={showLabels} onChange={() => setShowLabels((v) => !v)} />
              엣지 라벨
            </label>
          </div>
        </Panel>

        {sel && (
          <Panel position="top-right" className="panel detail">
            <button className="x" onClick={() => setSelected(null)} aria-label="닫기">×</button>
            <div className="card-kind">{sel.type === 'box' ? '그룹' : NODE_KINDS[sel.data.kind]}</div>
            <h2>{sel.data.title}</h2>
            {sel.data.sub && <p className="pre">{sel.data.sub}</p>}
            {sel.data.detail && <ul>{sel.data.detail.map((d) => <li key={d}>{d}</li>)}</ul>}
            {sel.data.src && <p className="src">📁 {sel.data.src}</p>}
            {selEdges.length > 0 && (
              <>
                <h3>연결 {selEdges.length}</h3>
                <ul className="links">
                  {selEdges.map((e) => {
                    const out = e.source === selected;
                    const other = out ? e.target : e.source;
                    return (
                      <li key={e.id}>
                        <span className="dot" style={{ background: EDGE_KINDS[e.data.kind].color }} />
                        <span>{e.data.both ? '⇄' : out ? '→' : '←'}</span>
                        <button className="lnk" onClick={() => setSelected(other)}>{TITLE_OF[other] ?? other}</button>
                        {e.label && <em>{e.label}</em>}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </Panel>
        )}
      </ReactFlow>
    </div>
  );
}
