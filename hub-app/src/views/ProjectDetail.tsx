import { useHub } from '../lib/context';
import { href } from '../lib/route';
import { TaskRow, QuestionRow, InsightRow, Limited } from '../components/bits';
import { fmtDate, plural } from '../lib/format';
import { ProjectActions } from './Projects';
import { PinnedFiles } from '../components/Files';
import { EditText, EditSelect } from '../components/Edit';
import { PROJECT_KINDS } from '../lib/hub';

type Tab = 'updates' | 'tasks' | 'questions' | 'insights' | 'recordings' | 'files';

export function ProjectDetail() {
  const { data, route, project, recording, go, edit } = useHub();
  const p = project(route.id);
  if (!data) return null;
  if (!p) return <div className="empty">Project not found. <a href={href({ view: 'projects' })}>Back to projects</a></div>;

  const updates = data.updates.filter((u) => u.projectId === p.id).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  const tasks = data.tasks.filter((t) => t.projectId === p.id);
  const openTasks = tasks.filter((t) => t.status === 'open').sort((a, b) => (a.priority === 'high' ? -1 : 0) - (b.priority === 'high' ? -1 : 0));
  const doneTasks = tasks.filter((t) => t.status === 'done');
  const questions = data.questions.filter((q) => q.projectId === p.id);
  const openQ = questions.filter((q) => q.status === 'open');
  const insights = data.insights.filter((i) => i.projectId === p.id).sort((a, b) => (b.sourceDate ?? '').localeCompare(a.sourceDate ?? ''));
  const recs = data.links.filter((l) => l.projectId === p.id).map((l) => recording(l.recordingId)).filter((r) => !!r)
    .sort((a, b) => (b!.date ?? '').localeCompare(a!.date ?? ''));
  const tab = (['updates', 'tasks', 'questions', 'insights', 'recordings', 'files'].includes(route.tab ?? '') ? route.tab : 'updates') as Tab;
  const tabs: { v: Tab; l: string; k: number }[] = [
    { v: 'updates', l: 'Updates', k: updates.length },
    { v: 'tasks', l: 'Tasks', k: openTasks.length },
    { v: 'questions', l: 'Questions', k: openQ.length },
    { v: 'insights', l: 'Insights', k: insights.length },
    { v: 'recordings', l: 'Recordings', k: recs.length },
    { v: 'files', l: 'Files', k: data.fileLinks.filter((f) => f.projectId === p.id).length },
  ];
  const related = p.related.map((r) => ({ ...r, p: data.projects.find((x) => x.hubId === r.id) })).filter((r) => r.p);

  return (
    <>
      <div className="crumb"><a href={href({ view: 'projects' })}>Projects</a> / {p.name}</div>
      <div className="ppage-head">
        <div className="line">
          {p.kind ? <span className="chip kind">{p.kind}</span> : null}
          <span className={`chip ${p.status === 'suggested' ? 'proj suggested' : p.status === 'archived' ? 'other' : 'closed'}`}>{p.status}</span>
          {p.lastActivity ? <span>last activity {fmtDate(p.lastActivity)}</span> : null}
          <span>{plural(openTasks.length, 'open task')} · {plural(openQ.length, 'open question')}</span>
        </div>
        <div className="desc"><EditText multiline label="Description" value={p.description} placeholder="Add a description" onSave={(v) => edit('project', p.id, { description: v })} /></div>
        <div className="oos"><span className="oos-label">Out of scope</span>
          <EditText multiline label="Out of scope" value={p.outOfScope} placeholder="What this project won't cover" onSave={(v) => edit('project', p.id, { outOfScope: v })} /></div>
        <div className="edit-panel inline">
          <EditSelect label="Kind" value={p.kind ?? ''} options={[{ v: '', l: 'Not set' }, ...PROJECT_KINDS.map((k) => ({ v: k, l: k }))]}
            onSave={(v) => (v ? edit('project', p.id, { kind: v }) : Promise.resolve(true))} />
          <EditSelect label="Status" value={p.status} options={['active', 'suggested', 'archived'].map((s) => ({ v: s, l: s }))}
            onSave={(v) => edit('project', p.id, { status: v })} />
        </div>
        {p.keywords.length ? <div className="related-projs">{p.keywords.map((k) => <span key={k} className="chip other">{k}</span>)}</div> : null}
        {related.length ? (
          <div className="related-projs">Related:
            {related.map((r) => <a key={r.id} className="chip proj link" style={{ textDecoration: 'none' }} title={r.why} href={href({ view: 'project', id: r.p!.id })}>{r.p!.name}</a>)}
          </div>
        ) : null}
        <div className="actions"><ProjectActions p={p} /></div>
      </div>

      <div className="tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.v} role="tab" aria-selected={tab === t.v} onClick={() => go({ view: 'project', id: p.id, tab: t.v })}>
            {t.l}<span className="k">{t.k}</span>
          </button>
        ))}
      </div>

      {tab === 'updates' && (updates.length ? (
        <div className="timeline">
          {updates.map((u) => {
            const r = recording(u.recordingId);
            return (
              <div key={u.id} className="tl">
                <div className="when"><b>{fmtDate(u.date)}</b>{r ? <a href={href({ view: 'recording', id: r.id })}>{r.title}</a> : null}</div>
                <div className="body">{u.text}</div>
              </div>
            );
          })}
        </div>
      ) : <div className="empty">No updates yet.</div>)}

      {tab === 'tasks' && (
        <>
          <Limited items={openTasks} render={(t) => <TaskRow key={t.id} t={t} showProject={false} />} empty="No open tasks." />
          {doneTasks.length ? (
            <details className="closed-group">
              <summary>Done · {doneTasks.length}</summary>
              <div className="list">{doneTasks.map((t) => <TaskRow key={t.id} t={t} showProject={false} />)}</div>
            </details>
          ) : null}
        </>
      )}

      {tab === 'questions' && (
        <>
          <Limited items={openQ} render={(q) => <QuestionRow key={q.id} q={q} showProject={false} />} empty="No open questions." />
          {questions.length > openQ.length ? (
            <details className="closed-group">
              <summary>Answered · {questions.length - openQ.length}</summary>
              <div className="list">{questions.filter((q) => q.status !== 'open').map((q) => <QuestionRow key={q.id} q={q} showProject={false} />)}</div>
            </details>
          ) : null}
        </>
      )}

      {tab === 'insights' && <Limited items={insights} render={(i) => <InsightRow key={i.id} i={i} showProject={false} />} empty="No insights." />}

      {tab === 'files' && <PinnedFiles projectId={p.id} />}

      {tab === 'recordings' && (
        <Limited items={recs} empty="No recordings linked." render={(r) => (
          <a key={r!.id} className="rec-row" href={href({ view: 'recording', id: r!.id })} style={{ textDecoration: 'none', color: 'inherit' }}>
            <div className="when">{fmtDate(r!.date)}</div>
            <div><div className="t">{r!.title}</div><div className="meta">{r!.kind ? <span className="chip kind">{r!.kind}</span> : null}<span>{r!.participants.join(', ')}</span></div></div>
          </a>
        )} />
      )}
    </>
  );
}

