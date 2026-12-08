import { useHub } from '../lib/context';
import { href } from '../lib/route';
import { TaskRow, QuestionRow, Eyebrow } from '../components/bits';
import { fmtDate, plural, todayIso } from '../lib/format';
import { ProjectCard } from './Projects';

export function Home() {
  const { data } = useHub();
  if (!data) return null;
  const today = todayIso();
  const open = data.tasks.filter((t) => t.status === 'open');
  const high = open.filter((t) => t.priority === 'high').sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'));
  const overdue = open.filter((t) => t.due && t.due < today);
  const unanswered = data.questions.filter((q) => q.status === 'open').sort((a, b) => (b.sourceDate ?? '').localeCompare(a.sourceDate ?? ''));
  const suggested = data.projects.filter((p) => p.status === 'suggested');
  const recent = [...data.recordings].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).slice(0, 6);

  return (
    <>
      <div className="stats six">
        <Stat n={open.length} l="open tasks" to={href({ view: 'tasks' })} />
        <Stat n={high.length} l="open, high priority" to={href({ view: 'tasks' })} tone={high.length ? 'red' : ''} />
        <Stat n={overdue.length} l="overdue" to={href({ view: 'tasks' })} tone={overdue.length ? 'amber' : ''} />
        <Stat n={unanswered.length} l="unanswered questions" to={href({ view: 'questions' })} />
        <Stat n={suggested.length} l="projects to approve" to={href({ view: 'projects', id: 'suggested' })} tone={suggested.length ? 'amber' : ''} />
        <Stat n={data.recordings.length} l="recordings" to={href({ view: 'recordings' })} />
      </div>

      <div className="brain-grid" style={{ marginTop: 24 }}>
        <div>
          <Eyebrow act={{ label: 'All tasks', to: href({ view: 'tasks' }) }}>Open, high priority · {high.length}</Eyebrow>
          {high.length ? <div className="list">{high.map((t) => <TaskRow key={t.id} t={t} />)}</div> : <div className="empty">No high-priority tasks open.</div>}

          <Eyebrow act={{ label: 'All questions', to: href({ view: 'questions' }) }}>Unanswered questions · {unanswered.length}</Eyebrow>
          <div className="list">{unanswered.slice(0, 6).map((q) => <QuestionRow key={q.id} q={q} />)}</div>
        </div>
        <div>
          <Eyebrow act={{ label: 'All projects', to: href({ view: 'projects' }) }}>Suggested projects to approve · {suggested.length}</Eyebrow>
          {suggested.length
            ? suggested.map((p) => <ProjectCard key={p.id} p={p} compact />)
            : <div className="empty">Nothing waiting for approval.</div>}

          <Eyebrow act={{ label: 'All recordings', to: href({ view: 'recordings' }) }}>Recent recordings</Eyebrow>
          {recent.map((r) => (
            <a key={r.id} className="tr-card" href={href({ view: 'recording', id: r.id })} style={{ display: 'block', textDecoration: 'none', color: 'inherit' }}>
              <h3>{r.title}</h3>
              <div className="who">
                <span className="mono">{fmtDate(r.date)}</span>
                {r.kind ? <span className="chip kind">{r.kind}</span> : null}
                {r.durationMin ? <span>{r.durationMin} min</span> : null}
                <span>{plural(r.participants.length, 'participant')}</span>
              </div>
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

