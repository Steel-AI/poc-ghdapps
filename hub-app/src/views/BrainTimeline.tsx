import { useMemo, useState } from 'react';
import { useHub } from '../lib/context';
import { href } from '../lib/route';
import { fmtDate, plural, todayIso } from '../lib/format';
import { TaskRow } from '../components/bits';
import { UpdateItem } from '../components/TaskThread';

const WEEKS = 30;
const DAY_MS = 86400000;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const localDay = (s?: string) => {
  if (!s) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  return isNaN(d.getTime()) ? undefined : iso(d);
};

export function BrainTimeline() {
  const { data, project } = useHub();
  const days = useMemo(() => {
    const m = new Map<string, { rec: number; created: number; closed: number; updates: number }>();
    const bump = (d: string | undefined, k: 'rec' | 'created' | 'closed' | 'updates') => {
      if (!d) return;
      const v = m.get(d) ?? { rec: 0, created: 0, closed: 0, updates: 0 };
      v[k]++; m.set(d, v);
    };
    data?.recordings.forEach((r) => bump(r.date, 'rec'));
    data?.tasks.forEach((t) => { bump(t.sourceDate, 'created'); if (t.status === 'done') bump(localDay(t.closedAt), 'closed'); });
    data?.taskUpdates.forEach((u) => bump(localDay(u.occurredOn), 'updates'));
    data?.updates.forEach((u) => bump(u.date, 'updates'));
    return m;
  }, [data]);

  const latest = useMemo(() => [...days.keys()].filter((d) => d <= todayIso()).sort().pop(), [days]);
  const [picked, setPicked] = useState<string | undefined>();
  const day = picked ?? latest;
  if (!data) return null;

  // Columns are weeks, rows Monday to Sunday, ending this week.
  const end = new Date(); end.setHours(0, 0, 0, 0);
  const start = new Date(end.getTime() - ((WEEKS - 1) * 7 + ((end.getDay() + 6) % 7)) * DAY_MS);
  const cells: { d: string; total: number; inRange: boolean }[][] = [];
  for (let w = 0; w < WEEKS; w++) {
    const col = [];
    for (let r = 0; r < 7; r++) {
      const dt = new Date(start.getTime() + (w * 7 + r) * DAY_MS);
      const d = iso(dt);
      const v = days.get(d);
      col.push({ d, total: v ? v.rec * 3 + v.created + v.closed * 2 + v.updates : 0, inRange: dt <= end });
    }
    cells.push(col);
  }
  const max = Math.max(1, ...cells.flat().map((c) => c.total));
  const level = (t: number) => (t === 0 ? 0 : Math.min(4, Math.ceil((t / max) * 4)));
  const months = cells.map((col, i) => {
    const first = col[0].d.slice(5, 7);
    const prev = i > 0 ? cells[i - 1][0].d.slice(5, 7) : '';
    return first !== prev ? fmtDate(col[0].d, false).split(' ')[1] : '';
  });
  const activeDays = cells.flat().filter((c) => c.total > 0).length;

  const recs = data.recordings.filter((r) => r.date === day);
  const created = data.tasks.filter((t) => t.sourceDate === day);
  const closed = data.tasks.filter((t) => t.status === 'done' && localDay(t.closedAt) === day);
  const tUpdates = data.taskUpdates.filter((u) => localDay(u.occurredOn) === day);
  const pUpdates = data.updates.filter((u) => u.date === day);
  const counts = day ? days.get(day) : undefined;

  return (
    <>
      <div className="card heat-card">
        <div className="heat-head">
          <h4>Activity, last {WEEKS} weeks</h4>
          <span className="hint" style={{ margin: 0 }}>{plural(activeDays, 'active day')}. Select a day to open its journal.</span>
        </div>
        <div className="heat" role="grid" aria-label="Activity by day">
          <div className="heat-months" aria-hidden="true">{months.map((m, i) => <span key={i}>{m}</span>)}</div>
          <div className="heat-grid">
            {cells.map((col, w) => (
              <div key={w} className="heat-col" role="row">
                {col.map((c) => (
                  <button key={c.d} role="gridcell" className={`heat-cell l${level(c.total)} ${c.d === day ? 'sel' : ''}`} disabled={!c.inRange}
                    aria-label={`${fmtDate(c.d)}: ${c.total ? 'activity' : 'no activity'}`} aria-pressed={c.d === day}
                    title={fmtDate(c.d)} onClick={() => setPicked(c.d)} />
                ))}
              </div>
            ))}
          </div>
          <div className="heat-legend" aria-hidden="true">Less {[0, 1, 2, 3, 4].map((l) => <i key={l} className={`heat-cell l${l}`} />)} More</div>
        </div>
      </div>

      {day ? (
        <div className="journal">
          <div className="journal-head">
            <h3>{fmtDate(day)}</h3>
            {counts ? (
              <span className="mono muted">
                {plural(counts.rec, 'recording')} · {plural(counts.created, 'new task')} · {counts.closed} closed · {plural(counts.updates, 'update')}
              </span>
            ) : <span className="muted">Nothing recorded.</span>}
          </div>
          {recs.map((r) => (
            <a key={r.id} className="tr-card" href={href({ view: 'recording', id: r.id })} style={{ display: 'block', textDecoration: 'none', color: 'inherit' }}>
              <h3>{r.title}</h3>
              <div className="who">{r.kind ? <span className="chip kind">{r.kind}</span> : null}<span>{r.participants.join(', ')}</span></div>
              <div className="sum clamp3">{r.summary}</div>
            </a>
          ))}
          {pUpdates.length ? <><div className="eyebrow">Project updates · {pUpdates.length}</div>
            <div className="timeline">{pUpdates.map((u) => (
              <div key={u.id} className="tl"><div className="when"><b>{project(u.projectId)?.name}</b></div><div className="body">{u.text}</div></div>
            ))}</div></> : null}
          {closed.length ? <><div className="eyebrow">Closed · {closed.length}</div><div className="list">{closed.map((t) => <TaskRow key={t.id} t={t} />)}</div></> : null}
          {created.length ? <><div className="eyebrow">New tasks · {created.length}</div><div className="list">{created.slice(0, 12).map((t) => <TaskRow key={t.id} t={t} />)}</div></> : null}
          {tUpdates.length ? <><div className="eyebrow">Task updates · {tUpdates.length}</div><div className="timeline">{tUpdates.map((u) => <UpdateItem key={u.id} u={u} showTask />)}</div></> : null}
        </div>
      ) : null}
    </>
  );
}
