import { useHub } from '../lib/context';
import { href } from '../lib/route';
import { TaskRow, QuestionRow, Eyebrow } from '../components/bits';
import { InsightCard } from '../components/InsightCard';
import { fmtDate, plural, todayIso, daysSince } from '../lib/format';
import { ProjectCard } from './Projects';
import { BrainGraph } from './BrainGraph';
import { BrainTimeline } from './BrainTimeline';
import { Brief } from './BrainBrief';
import { FilesPanel } from '../components/Files';
import { threads } from '../lib/brain';
import { useMemo } from 'react';

type Tab = 'brief' | 'review' | 'graph' | 'timeline' | 'files';
const TABS: [Tab, string][] = [['brief', 'Brief'], ['review', 'Review'], ['graph', 'Map'], ['timeline', 'Timeline'], ['files', 'Files']];

// Picks n items that stay stable for the whole day and change the next day.
function dailyPick<T>(items: T[], n: number, seed: string): T[] {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) | 0;
  const out: T[] = [];
  const pool = [...items];
  while (out.length < n && pool.length) {
    h = (h * 1103515245 + 12345) & 0x7fffffff;
    out.push(pool.splice(h % pool.length, 1)[0]);
  }
  return out;
}

export function Home() {
  const { data, route, go } = useHub();
  const hot = useMemo(() => (data ? threads(data).filter((t) => !t.quiet).map((t) => t.project) : []), [data]);
  if (!data) return null;
  const tab = (TABS.some(([t]) => t === route.id) ? route.id : 'brief') as Tab;
  return (
    <>
      <div className="tabs brain-tabs" role="tablist" style={{ marginTop: 0 }}>
        {TABS.map(([t, l]) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => go({ view: 'home', id: t === 'brief' ? undefined : t })}>{l}</button>
        ))}
      </div>
      {tab === 'graph' ? <BrainGraph /> : tab === 'timeline' ? <BrainTimeline /> : tab === 'files' ? <FilesPanel threads={hot} /> : tab === 'review' ? <Today /> : <Brief />}
    </>
  );
}

function Today() {
  const { data, me } = useHub();
  if (!data) return null;
  const today = todayIso();
  const week = todayIso(7);
  const open = data.tasks.filter((t) => t.status === 'open');
  const mineFirst = (a: typeof open[0], b: typeof open[0]) =>
    (a.ownerPersonId === me?.id ? 0 : 1) - (b.ownerPersonId === me?.id ? 0 : 1) || (a.due ?? '').localeCompare(b.due ?? '');
  const overdue = open.filter((t) => t.due && t.due < today).sort(mineFirst);
  const dueSoon = open.filter((t) => t.due && t.due >= today && t.due <= week).sort(mineFirst);
  const high = open.filter((t) => t.priority === 'high' && !(t.due && t.due <= week)).sort(mineFirst);
  const unanswered = data.questions.filter((q) => q.status === 'open');
  const stale = unanswered.filter((q) => (daysSince(q.sourceDate) ?? 0) > 30).sort((a, b) => (a.sourceDate ?? '').localeCompare(b.sourceDate ?? ''));
  const suggested = data.projects.filter((p) => p.status === 'suggested');
  const recent = [...data.recordings].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).slice(0, 4);
  const owe = data.commitments.filter((c) => c.status === 'open' && c.direction === 'i owe them').sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'));
  const meetings = new Map<string, number>();
  data.attendance.forEach((a) => meetings.set(a.personId, (meetings.get(a.personId) ?? 0) + 1));
  const reconnect = data.people.filter((p) => !p.isMe && (meetings.get(p.id) ?? 0) >= 2 && p.lastInteraction)
    .sort((a, b) => (a.lastInteraction ?? '').localeCompare(b.lastInteraction ?? '')).slice(0, 4);
  const resurfaced = dailyPick(data.insights.filter((i) => (daysSince(i.sourceDate) ?? 0) > 14), 3, today);

  return (
    <>
      <div className="stats six">
        <Stat n={open.length} l="open tasks" to={href({ view: 'tasks' })} />
        <Stat n={overdue.length} l="overdue" to={href({ view: 'tasks' })} tone={overdue.length ? 'red' : ''} />
        <Stat n={dueSoon.length} l="due in 7 days" to={href({ view: 'tasks' })} tone={dueSoon.length ? 'amber' : ''} />
        <Stat n={unanswered.length} l="unanswered questions" to={href({ view: 'questions' })} />
        <Stat n={owe.length} l="commitments I owe" to={href({ view: 'people' })} tone={owe.length ? 'amber' : ''} />
        <Stat n={suggested.length} l="projects to approve" to={href({ view: 'projects', id: 'suggested' })} tone={suggested.length ? 'amber' : ''} />
      </div>

      <div className="brain-grid" style={{ marginTop: 24 }}>
        <div>
          {overdue.length || dueSoon.length ? <>
            <Eyebrow act={{ label: 'All tasks', to: href({ view: 'tasks' }) }}>Overdue and due this week · {overdue.length + dueSoon.length}</Eyebrow>
            <div className="list">{[...overdue, ...dueSoon].slice(0, 6).map((t) => <TaskRow key={t.id} t={t} />)}</div>
          </> : null}
          <Eyebrow act={{ label: 'All tasks', to: href({ view: 'tasks' }) }}>Open, high priority · {high.length}</Eyebrow>
          {high.length ? <div className="list">{high.slice(0, 5).map((t) => <TaskRow key={t.id} t={t} />)}</div> : <div className="empty">No high-priority tasks open.</div>}

          <Eyebrow act={{ label: 'All questions', to: href({ view: 'questions' }) }}>Gone quiet: questions open over 30 days · {stale.length}</Eyebrow>
          {stale.length ? <div className="list">{stale.slice(0, 4).map((q) => <QuestionRow key={q.id} q={q} />)}</div> : <div className="note">Nothing stale.</div>}
        </div>
        <div>
          <Eyebrow act={{ label: 'All insights', to: href({ view: 'insights' }) }}>Resurfaced insights</Eyebrow>
          <div className="hint" style={{ margin: '-4px 0 8px', fontSize: 12.5, color: 'var(--muted)' }}>Three older insights, rotated daily so good ideas don't get buried.</div>
          <div className="ins-list">{resurfaced.map((i) => <InsightCard key={i.id} i={i} />)}</div>

          {owe.length ? <>
            <Eyebrow act={{ label: 'People', to: href({ view: 'people' }) }}>Commitments I owe · {owe.length}</Eyebrow>
            <div className="list">{owe.slice(0, 5).map((c) => {
              const p = data.people.find((x) => x.id === c.personId);
              return (
                <div key={c.id} className="row" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}>
                  <div><div className="text">{c.text}</div>
                    <div className="meta">{p ? <a className="chip person" href={href({ view: 'person', id: p.id })} style={{ textDecoration: 'none' }}>{p.name}</a> : null}
                      {c.due ? <span className={`chip ${c.due < today ? 'overdue' : 'due'}`}>due {fmtDate(c.due, false)}</span> : null}</div>
                  </div>
                </div>
              );
            })}</div>
          </> : null}

          <Eyebrow act={{ label: 'People', to: href({ view: 'people' }) }}>Time to reconnect</Eyebrow>
          {reconnect.length ? <div className="list">{reconnect.map((p) => (
            <a key={p.id} className="rec-row" href={href({ view: 'person', id: p.id })} style={{ textDecoration: 'none', color: 'inherit', gridTemplateColumns: 'minmax(0,1fr) auto' }}>
              <div><div className="t">{p.name}</div><div className="meta">{plural(meetings.get(p.id) ?? 0, 'meeting')} · {[p.title, p.organisation].filter(Boolean).join(' · ')}</div></div>
              <div className="when">{daysSince(p.lastInteraction)}d</div>
            </a>
          ))}</div> : <div className="note">Nobody overdue a catch-up.</div>}

          <Eyebrow act={{ label: 'All projects', to: href({ view: 'projects', id: 'suggested' }) }}>Suggested projects to approve · {suggested.length}</Eyebrow>
          {suggested.length ? suggested.slice(0, 3).map((p) => <ProjectCard key={p.id} p={p} compact />) : <div className="note">Nothing waiting for approval.</div>}

          <Eyebrow act={{ label: 'All recordings', to: href({ view: 'recordings' }) }}>Recent recordings</Eyebrow>
          {recent.map((r) => (
            <a key={r.id} className="tr-card" href={href({ view: 'recording', id: r.id })} style={{ display: 'block', textDecoration: 'none', color: 'inherit' }}>
              <h3>{r.title}</h3>
              <div className="who"><span className="mono">{fmtDate(r.date)}</span>{r.kind ? <span className="chip kind">{r.kind}</span> : null}<span>{plural(r.participants.length, 'participant')}</span></div>
            </a>
          ))}
        </div>
      </div>
    </>
  );
}

function Stat({ n, l, to, tone = '' }: { n: number; l: string; to: string; tone?: string }) {
  return (
    <div className={`stat ${tone}`}>
      <a href={to} style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
        <div className="n">{n}</div>
        <div className="l">{l}</div>
      </a>
    </div>
  );
}
