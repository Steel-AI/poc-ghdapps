import { useMemo } from 'react';
import { href } from '../lib/route';
import { WEEKS, type Thread } from '../lib/brain';
import { fmtDate } from '../lib/format';

const W = 600, H = 36, MID = H / 2;

// Smooth closed band around the centre line: Catmull-Rom through the weekly amplitudes, mirrored.
function band(weeks: number[], max: number) {
  const n = weeks.length;
  const xs = weeks.map((_, i) => (i / (n - 1)) * W);
  const amp = weeks.map((v) => (v > 0 ? 2.2 + Math.sqrt(v / max) * (MID - 3) : 0.6));
  const curve = (sign: 1 | -1, reverse: boolean) => {
    const pts = xs.map((x, i) => [x, MID - sign * amp[i]] as const);
    const p = reverse ? [...pts].reverse() : pts;
    let d = '';
    for (let i = 0; i < p.length - 1; i++) {
      const p0 = p[Math.max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(p.length - 1, i + 2)];
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += `C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    return { start: p[0], d };
  };
  const top = curve(1, false), bottom = curve(-1, true);
  return `M${top.start[0]},${top.start[1]}${top.d}L${bottom.start[0]},${bottom.start[1]}${bottom.d}Z`;
}

export function River({ items, now = new Date() }: { items: Thread[]; now?: Date }) {
  const max = useMemo(() => Math.max(1, ...items.flatMap((t) => t.weeks)), [items]);
  const months = useMemo(() => {
    const start = new Date(now); start.setDate(start.getDate() - (WEEKS - 1) * 7);
    const out: { i: number; l: string }[] = [];
    let prev = -1;
    for (let i = 0; i < WEEKS; i++) {
      const d = new Date(start); d.setDate(d.getDate() + i * 7);
      // Skip a label too close to the previous one or to the "now" marker.
      if (d.getMonth() !== prev) { prev = d.getMonth(); if ((!out.length || i - out[out.length - 1].i >= 3) && i <= WEEKS - 3) out.push({ i, l: d.toLocaleString('en-GB', { month: 'short' }) }); }
    }
    return out;
  }, [now]);
  return (
    <div className="river" role="list" aria-label="Project momentum, last 12 weeks">
      <div className="river-axis" aria-hidden="true">
        <span />
        <div className="river-months">{months.map((m) => <span key={m.i} style={{ left: `${(m.i / (WEEKS - 1)) * 100}%` }}>{m.l}</span>)}<span className="now" style={{ left: '100%' }}>now</span></div>
        <span />
      </div>
      {items.map((t, k) => (
        <a key={t.project.id} role="listitem" className={`lane ${t.quiet ? 'quiet' : ''} ${k < 3 && !t.quiet ? 'hot' : ''}`} href={href({ view: 'project', id: t.project.id })}
          title={`${t.project.name}: ${Math.round(t.total)} activity points in 12 weeks${t.last ? `, last ${fmtDate(t.last)}` : ''}`}>
          <span className="lane-name">{t.project.name}</span>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
            <line x1="0" x2={W} y1={MID} y2={MID} className="lane-axis" />
            <path d={band(t.weeks, max)} className="lane-band" />
          </svg>
          <span className="lane-meta">
            {t.quiet ? <span className="quiet-tag">going quiet</span>
              : <><b>{t.open}</b> open · {t.people} {t.people === 1 ? 'person' : 'people'}</>}
          </span>
        </a>
      ))}
    </div>
  );
}
