import { useMemo, useRef, useState, type PointerEvent as RPointerEvent, type WheelEvent as RWheelEvent } from 'react';
import { useHub } from '../lib/context';
import { href } from '../lib/route';
import type { HubData } from '../lib/hub';
import { fmtDate, plural } from '../lib/format';
import { Avatar } from '../components/Avatar';
import { usePhoto } from '../lib/usePhoto';

type Kind = 'project' | 'person' | 'recording';
interface GNode { id: string; kind: Kind; label: string; weight: number; x: number; y: number; vx: number; vy: number }
interface GEdge { a: string; b: string; w: number }

const W = 900, H = 600;
const R: Record<Kind, number> = { project: 9, person: 6, recording: 4 };

function build(data: HubData, showRecordings: boolean) {
  const nodes = new Map<string, GNode>();
  const edges = new Map<string, GEdge>();
  const add = (id: string, kind: Kind, label: string) => {
    if (!nodes.has(id)) nodes.set(id, { id, kind, label, weight: 0, x: 0, y: 0, vx: 0, vy: 0 });
    return nodes.get(id)!;
  };
  const link = (a: string, b: string) => {
    const k = a < b ? `${a}|${b}` : `${b}|${a}`;
    const e = edges.get(k);
    if (e) e.w++; else edges.set(k, { a, b, w: 1 });
    nodes.get(a)!.weight++; nodes.get(b)!.weight++;
  };
  const projects = new Map(data.projects.filter((p) => p.status !== 'archived').map((p) => [p.id, p]));
  const people = new Map(data.people.filter((p) => !p.isMe).map((p) => [p.id, p]));
  projects.forEach((p) => add('p:' + p.id, 'project', p.name));
  const recProjects = new Map<string, string[]>();
  data.links.forEach((l) => { if (projects.has(l.projectId)) recProjects.set(l.recordingId, [...(recProjects.get(l.recordingId) ?? []), l.projectId]); });

  if (showRecordings) {
    data.recordings.forEach((r) => add('r:' + r.id, 'recording', r.title));
    recProjects.forEach((ps, rid) => ps.forEach((pid) => link('r:' + rid, 'p:' + pid)));
    data.attendance.forEach((a) => {
      const p = people.get(a.personId);
      if (!p) return;
      add('pe:' + p.id, 'person', p.name);
      link('pe:' + p.id, 'r:' + a.recordingId);
    });
  } else {
    // Without recordings, a person links to each project discussed in a meeting they attended (weighted by meetings).
    data.attendance.forEach((a) => {
      const p = people.get(a.personId);
      if (!p) return;
      (recProjects.get(a.recordingId) ?? []).forEach((pid) => { add('pe:' + p.id, 'person', p.name); link('pe:' + p.id, 'p:' + pid); });
    });
  }
  data.members.forEach((m) => {
    const p = m.personId ? people.get(m.personId) : undefined;
    if (p && m.projectId && projects.has(m.projectId)) { add('pe:' + p.id, 'person', p.name); link('pe:' + p.id, 'p:' + m.projectId); }
  });
  return { nodes: [...nodes.values()], edges: [...edges.values()] };
}

// Deterministic force layout, computed once per graph shape.
function layout(nodes: GNode[], edges: GEdge[]) {
  const idx = new Map(nodes.map((n, i) => [n.id, i]));
  nodes.forEach((n, i) => {
    const a = i * 2.399963; const r = 18 * Math.sqrt(i + 1);
    n.x = W / 2 + r * Math.cos(a); n.y = H / 2 + r * Math.sin(a); n.vx = 0; n.vy = 0;
  });
  const N = nodes.length;
  for (let it = 0; it < 320; it++) {
    const alpha = 1 - it / 320;
    for (let i = 0; i < N; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < N; j++) {
        const b = nodes[j];
        let dx = a.x - b.x, dy = a.y - b.y;
        let d2 = dx * dx + dy * dy;
        if (d2 < 0.01) { dx = 0.1; dy = 0.1; d2 = 0.02; }
        const f = (2600 * alpha) / d2;
        a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
      }
    }
    edges.forEach((e) => {
      const a = nodes[idx.get(e.a)!], b = nodes[idx.get(e.b)!];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const target = a.kind === 'project' && b.kind === 'project' ? 160 : 85;
      const k = (0.04 * Math.min(3, e.w) * (d - target)) / d;
      a.vx += dx * k; a.vy += dy * k; b.vx -= dx * k; b.vy -= dy * k;
    });
    nodes.forEach((n) => {
      n.vx += (W / 2 - n.x) * 0.004; n.vy += (H / 2 - n.y) * 0.004;
      n.vx *= 0.55; n.vy *= 0.55;
      n.x += Math.max(-30, Math.min(30, n.vx)); n.y += Math.max(-30, Math.min(30, n.vy));
    });
  }
}

export function BrainGraph() {
  const { data, project, person, recording } = useHub();
  const [showRecordings, setShowRecordings] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [local, setLocal] = useState(false);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const drag = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);

  const g = useMemo(() => {
    if (!data) return { nodes: [], edges: [] };
    const b = build(data, showRecordings);
    layout(b.nodes, b.edges);
    return b;
  }, [data, showRecordings]);

  const neighbours = useMemo(() => {
    const m = new Map<string, Set<string>>();
    g.edges.forEach((e) => {
      if (!m.has(e.a)) m.set(e.a, new Set()); if (!m.has(e.b)) m.set(e.b, new Set());
      m.get(e.a)!.add(e.b); m.get(e.b)!.add(e.a);
    });
    return m;
  }, [g]);

  if (!data) return null;
  const sel = selected ? g.nodes.find((n) => n.id === selected) : undefined;
  const near = new Set<string>(sel ? [sel.id, ...(neighbours.get(sel.id) ?? [])] : []);
  const visible = (id: string) => !local || !sel || near.has(id);
  const maxW = Math.max(1, ...g.nodes.map((n) => n.weight));
  const radius = (n: GNode) => R[n.kind] + (n.kind === 'recording' ? 0 : Math.sqrt(n.weight / maxW) * 9);
  const labelled = (n: GNode) => n.kind === 'project' || near.has(n.id) || (n.kind === 'person' && n.weight / maxW > 0.25);

  const onWheel = (e: RWheelEvent) => {
    const k = Math.max(0.4, Math.min(3, view.k * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
    setView({ ...view, k });
  };
  const onDown = (e: RPointerEvent<SVGSVGElement>) => {
    if ((e.target as Element).closest('g.node')) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
  };
  const onMove = (e: RPointerEvent) => {
    if (!drag.current) return;
    setView({ ...view, x: drag.current.vx + (e.clientX - drag.current.x) / view.k, y: drag.current.vy + (e.clientY - drag.current.y) / view.k });
  };

  return (
    <div className="graph-wrap">
      <div className="graph-bar">
        <label><input type="checkbox" checked={showRecordings} onChange={(e) => { setShowRecordings(e.target.checked); setSelected(null); }} /> Show recordings</label>
        <label><input type="checkbox" checked={local} disabled={!sel} onChange={(e) => setLocal(e.target.checked)} /> Only the selection and its neighbours</label>
        <button className="ghost-btn" onClick={() => setView({ x: 0, y: 0, k: 1 })}>Reset view</button>
        <div className="legend">
          <span><i style={{ background: 'var(--s-proj)' }} />project</span>
          <span><i className="di" style={{ background: 'var(--s-person)' }} />person</span>
          {showRecordings ? <span><i className="sq" style={{ background: 'var(--s-rec)' }} />recording</span> : null}
        </div>
      </div>
      <div className="graph-body">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Graph of projects and people"
          onWheel={onWheel} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => { drag.current = null; }}
          onClick={(e) => { if (!(e.target as Element).closest('g.node')) setSelected(null); }}>
          <g transform={`translate(${W / 2} ${H / 2}) scale(${view.k}) translate(${-W / 2 + view.x} ${-H / 2 + view.y})`}>
            {g.edges.filter((e) => visible(e.a) && visible(e.b)).map((e) => {
              const a = g.nodes.find((n) => n.id === e.a)!, b = g.nodes.find((n) => n.id === e.b)!;
              const hot = sel && (e.a === sel.id || e.b === sel.id);
              return <line key={e.a + e.b} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={`edge ${hot ? 'hot' : ''} ${sel && !hot ? 'dim' : ''}`} strokeWidth={Math.min(3, 0.6 + e.w * 0.35)} />;
            })}
            {g.nodes.filter((n) => visible(n.id)).map((n) => {
              const r = radius(n);
              const dim = sel && !near.has(n.id);
              return (
                <g key={n.id} className={`node ${n.kind} ${selected === n.id ? 'sel' : ''} ${dim ? 'dim' : ''}`} transform={`translate(${n.x} ${n.y})`}
                  onClick={() => setSelected(selected === n.id ? null : n.id)} role="button" tabIndex={0} aria-label={`${n.kind}: ${n.label}`}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelected(n.id); } }}>
                  {n.kind === 'person' ? <PersonGlyph entraId={person(n.id.slice(3))?.entraId} r={r} />
                    : n.kind === 'recording' ? <rect x={-r} y={-r} width={r * 2} height={r * 2} rx={1} />
                    : <circle r={r} />}
                  {labelled(n) ? <text className={n.kind === 'project' ? 'hub' : 'lbl'} y={-r - 5} textAnchor="middle">{n.label.length > 34 ? n.label.slice(0, 32) + '…' : n.label}</text> : null}
                  <title>{n.label}</title>
                </g>
              );
            })}
          </g>
        </svg>
        <aside className="graph-side" aria-live="polite">
          {sel ? backlinks(sel.id) : (
            <div className="note">
              Select a project or person to see everything linked to it. Scroll to zoom and drag to pan.
              <div style={{ marginTop: 8 }}>{plural(g.nodes.length, 'node')}, {plural(g.edges.length, 'link')}.</div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );

  function backlinks(id: string) {
    const [kind, raw] = id.split(':') as ['p' | 'pe' | 'r', string];
    if (!data) return null;
    if (kind === 'p') {
      const p = project(raw)!;
      const tasks = data.tasks.filter((t) => t.projectId === raw && t.status === 'open');
      const qs = data.questions.filter((q) => q.projectId === raw && q.status === 'open');
      const ins = data.insights.filter((i) => i.projectId === raw).length;
      const ups = data.updates.filter((u) => u.projectId === raw).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).slice(0, 2);
      const ppl = [...(neighbours.get(id) ?? [])].filter((x) => x.startsWith('pe:')).map((x) => person(x.slice(3))).filter((x) => !!x);
      return (
        <div className="backlinks">
          <div className="bl-kind">Project</div>
          <h4><a href={href({ view: 'project', id: raw })}>{p.name}</a></h4>
          <div className="bl-stats">{plural(tasks.length, 'open task')} · {plural(qs.length, 'open question')} · {plural(ins, 'insight')}</div>
          {ups.length ? <><div className="bl-h">Latest updates</div>{ups.map((u) => <div key={u.id} className="bl-item"><span className="mono">{fmtDate(u.date, false)}</span> {u.text}</div>)}</> : null}
          {tasks.length ? <><div className="bl-h">Open tasks</div>{tasks.slice(0, 5).map((t) => <div key={t.id} className="bl-item">{t.text}</div>)}</> : null}
          {ppl.length ? <><div className="bl-h">People</div><div className="bl-chips">{ppl.map((x) => <a key={x!.id} className="chip person" href={href({ view: 'person', id: x!.id })}>{x!.name}</a>)}</div></> : null}
        </div>
      );
    }
    if (kind === 'pe') {
      const p = person(raw)!;
      const projs = [...(neighbours.get(id) ?? [])].filter((x) => x.startsWith('p:')).map((x) => project(x.slice(2))).filter((x) => !!x);
      const tasks = data.tasks.filter((t) => t.ownerPersonId === raw && t.status === 'open');
      const owed = data.commitments.filter((c) => c.personId === raw && c.status === 'open');
      const meetings = data.attendance.filter((a) => a.personId === raw).length;
      return (
        <div className="backlinks">
          <div className="bl-kind">Person</div>
          <h4 className="bl-person"><Avatar name={p.name} entraId={p.entraId} size="sm" /><a href={href({ view: 'person', id: raw })}>{p.name}</a></h4>
          <div className="bl-stats">{plural(meetings, 'meeting')} · last met {fmtDate(p.lastInteraction) || 'never'}</div>
          {owed.length ? <><div className="bl-h">Open commitments</div>{owed.map((c) => <div key={c.id} className="bl-item">{c.text}</div>)}</> : null}
          {tasks.length ? <><div className="bl-h">Their open tasks</div>{tasks.slice(0, 5).map((t) => <div key={t.id} className="bl-item">{t.text}</div>)}</> : null}
          {projs.length ? <><div className="bl-h">Projects</div><div className="bl-chips">{projs.map((x) => <a key={x!.id} className="chip proj" href={href({ view: 'project', id: x!.id })}>{x!.name}</a>)}</div></> : null}
        </div>
      );
    }
    const r = recording(raw)!;
    const n = (arr: { sourceId?: string }[]) => arr.filter((x) => x.sourceId === raw).length;
    return (
      <div className="backlinks">
        <div className="bl-kind">Recording · {fmtDate(r.date)}</div>
        <h4><a href={href({ view: 'recording', id: raw })}>{r.title}</a></h4>
        <div className="bl-stats">{plural(n(data.tasks), 'task')} · {plural(n(data.questions), 'question')} · {plural(n(data.insights), 'insight')}</div>
        <div className="bl-item clamp4">{r.summary}</div>
      </div>
    );
  }
}

// People show their Entra photo in a circle; without one they keep the diamond marker.
function PersonGlyph({ entraId, r }: { entraId?: string; r: number }) {
  const url = usePhoto(entraId);
  const size = Math.max(r * 2.2, 14);
  if (!url) return <rect x={-r * 0.8} y={-r * 0.8} width={r * 1.6} height={r * 1.6} transform="rotate(45)" rx={1.5} />;
  const clip = `clip-${entraId}`;
  return (
    <>
      <clipPath id={clip}><circle r={size / 2} /></clipPath>
      <circle r={size / 2 + 1.5} className="photo-ring" />
      <image href={url} x={-size / 2} y={-size / 2} width={size} height={size} clipPath={`url(#${clip})`} preserveAspectRatio="xMidYMid slice" />
    </>
  );
}
