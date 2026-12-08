import { useMemo, useState } from 'react';
import { useHub } from '../lib/context';
import { href } from '../lib/route';
import { RECORDING_KINDS } from '../lib/hub';
import { Seg, Limited, TaskRow, QuestionRow, InsightRow, Eyebrow } from '../components/bits';
import { fmtDate, matches, plural } from '../lib/format';

function useCounts() {
  const { data } = useHub();
  return useMemo(() => {
    const m = new Map<string, { t: number; q: number; i: number }>();
    const get = (id?: string) => { if (!id) return; if (!m.has(id)) m.set(id, { t: 0, q: 0, i: 0 }); return m.get(id)!; };
    data?.tasks.forEach((x) => { const c = get(x.sourceId); if (c) c.t++; });
    data?.questions.forEach((x) => { const c = get(x.sourceId); if (c) c.q++; });
    data?.insights.forEach((x) => { const c = get(x.sourceId); if (c) c.i++; });
    return m;
  }, [data]);
}

export function Recordings({ q }: { q: string }) {
  const { data } = useHub();
  const counts = useCounts();
  const [kind, setKind] = useState('all');
  if (!data) return null;
  const list = data.recordings
    .filter((r) => (kind === 'all' || r.kind === kind) && matches(q, r.title, r.summary, r.participants))
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  return (
    <>
      <Seg label="Kind" value={kind} onChange={setKind} options={[
        { v: 'all', l: 'All', k: data.recordings.length },
        ...RECORDING_KINDS.map((k) => ({ v: k as string, l: k, k: data.recordings.filter((r) => r.kind === k).length })).filter((o) => o.k),
      ]} />
      <Limited items={list} empty="No recordings match." render={(r) => {
        const c = counts.get(r.id) ?? { t: 0, q: 0, i: 0 };
        return (
          <a key={r.id} className="rec-row" href={href({ view: 'recording', id: r.id })} style={{ textDecoration: 'none', color: 'inherit' }}>
            <div className="when">{fmtDate(r.date)}{r.durationMin ? <div>{r.durationMin} min</div> : null}</div>
            <div>
              <div className="t">{r.title}</div>
              <div className="meta">
                {r.kind ? <span className="chip kind">{r.kind}</span> : null}
                <span>{r.participants.join(', ')}</span>
              </div>
              <div className="meta mono">{plural(c.t, 'task')} · {plural(c.q, 'question')} · {plural(c.i, 'insight')}</div>
            </div>
          </a>
        );
      }} />
    </>
  );
}

export function RecordingDetail() {
  const { data, route, recording, project } = useHub();
  const r = recording(route.id);
  if (!data) return null;
  if (!r) return <div className="empty">Recording not found. <a href={href({ view: 'recordings' })}>Back to recordings</a></div>;
  const tasks = data.tasks.filter((t) => t.sourceId === r.id);
  const closed = data.tasks.filter((t) => t.closedById === r.id);
  const seen = data.tasks.filter((t) => t.lastSeenId === r.id && t.sourceId !== r.id);
  const questions = data.questions.filter((x) => x.sourceId === r.id);
  const insights = data.insights.filter((x) => x.sourceId === r.id);
  const updates = data.updates.filter((u) => u.recordingId === r.id);
  const projects = data.links.filter((l) => l.recordingId === r.id).map((l) => project(l.projectId)).filter((p) => !!p);

  return (
    <>
      <div className="crumb"><a href={href({ view: 'recordings' })}>Recordings</a> / {fmtDate(r.date)}</div>
      <div className="ppage-head">
        <div className="line">
          <span className="mono">{fmtDate(r.date)}</span>
          {r.kind ? <span className="chip kind">{r.kind}</span> : null}
          {r.durationMin ? <span>{r.durationMin} min</span> : null}
        </div>
        {r.participants.length ? (
          <div className="people">{r.participants.map((p) => <span key={p} className="person"><i />{p}</span>)}</div>
        ) : null}
        {projects.length ? (
          <div className="related-projs">Projects:
            {projects.map((p) => <a key={p!.id} className={`chip proj link ${p!.status === 'suggested' ? 'suggested' : ''}`} style={{ textDecoration: 'none' }} href={href({ view: 'project', id: p!.id })}>{p!.name}</a>)}
          </div>
        ) : null}
      </div>
      <Eyebrow>Summary</Eyebrow>
      <div className="summary">{r.summary || 'No summary.'}</div>

      {updates.length ? <>
        <Eyebrow>Project updates · {updates.length}</Eyebrow>
        <div className="timeline">
          {updates.map((u) => (
            <div key={u.id} className="tl">
              <div className="when">{project(u.projectId) ? <a href={href({ view: 'project', id: u.projectId })}>{project(u.projectId)!.name}</a> : null}</div>
              <div className="body">{u.text}</div>
            </div>
          ))}
        </div>
      </> : null}

      <Eyebrow>Tasks from this recording · {tasks.length}</Eyebrow>
      <Limited items={tasks} render={(t) => <TaskRow key={t.id} t={t} />} empty="No tasks." />
      {closed.length ? <>
        <Eyebrow>Tasks closed in this recording · {closed.length}</Eyebrow>
        <div className="list">{closed.map((t) => <TaskRow key={t.id} t={t} />)}</div>
      </> : null}
      {seen.length ? <>
        <Eyebrow>Tasks mentioned again · {seen.length}</Eyebrow>
        <div className="list">{seen.map((t) => <TaskRow key={t.id} t={t} />)}</div>
      </> : null}
      <Eyebrow>Questions · {questions.length}</Eyebrow>
      <Limited items={questions} render={(x) => <QuestionRow key={x.id} q={x} />} empty="No questions." />
      <Eyebrow>Insights · {insights.length}</Eyebrow>
      <Limited items={insights} render={(x) => <InsightRow key={x.id} i={x} />} empty="No insights." />
    </>
  );
}

