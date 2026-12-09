import { useState, type ReactNode } from 'react';
import { useHub } from '../lib/context';
import { href } from '../lib/route';
import type { Task, Question, Insight, Related } from '../lib/hub';
import { fmtDate, todayIso, plural } from '../lib/format';
import { TaskThread } from './TaskThread';
import { InsightCard } from './InsightCard';
import { Avatar } from './Avatar';
import { EditText, EditSelect, EditDate } from './Edit';

const recentlyClosed = new Map<string, number>();

const CHECK = (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
);

export function ProjChip({ id }: { id?: string }) {
  const { project } = useHub();
  const p = project(id);
  if (!p) return <span className="chip other">Inbox</span>;
  return (
    <a className={`chip proj link ${p.status === 'suggested' ? 'suggested' : ''}`} href={href({ view: 'project', id: p.id })} style={{ textDecoration: 'none' }}>
      {p.name}
    </a>
  );
}

export function ConfChip({ c }: { c?: string }) {
  if (!c) return null;
  return <span className={`chip conf-${c}`} title="Project match confidence">{c} match</span>;
}

export function Src({ id, date, label = 'from' }: { id?: string; date?: string; label?: string }) {
  const { recording } = useHub();
  const r = recording(id);
  if (!r) return null;
  return (
    <span className="src">
      {label} <a href={href({ view: 'recording', id: r.id })}>{r.title}</a>
      {date || r.date ? <> · {fmtDate(date || r.date)}</> : null}
    </span>
  );
}

function RelatedList({ items }: { items: Related[] }) {
  if (!items.length) return null;
  return (
    <div className="related">
      {items.map((r, i) => (
        <div key={i}><span className="mono">{r.id}</span>{r.why ? <span className="why"> · {r.why}</span> : null}</div>
      ))}
    </div>
  );
}

export function TaskRow({ t, showProject = true }: { t: Task; showProject?: boolean }) {
  const { toggleTask, busy, data, person, edit } = useHub();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [thread, setThread] = useState(false);
  // A closed task re-mounts in the Done column, so "just closed" is remembered outside the component.
  const [justDone] = useState(() => recentlyClosed.has(t.id) && recentlyClosed.get(t.id)! > performance.now() - 1500);
  const nUpdates = data?.taskUpdates.filter((u) => u.taskId === t.id).length ?? 0;
  const owner = person(t.ownerPersonId);
  const done = t.status === 'done';
  const today = todayIso();
  const overdue = !done && t.due && t.due < today;
  return (
    <div className={`row ${done ? 'done' : ''} ${t.priority === 'high' && !done ? 'prio-high' : ''} ${open ? 'open-detail' : ''}`}>
      <button className={`check ${justDone && done ? 'just-done' : ''}`} onClick={() => { if (!done) recentlyClosed.set(t.id, performance.now()); toggleTask(t); }} disabled={busy.has(t.id)}
        aria-label={done ? 'Reopen task' : 'Mark task done'} aria-pressed={done} title={done ? 'Reopen' : 'Close'}>
        {CHECK}
      </button>
      <div>
        <div className="text"><EditText label="Task" value={t.text} required onSave={(v) => edit('task', t.id, { text: v })} /></div>
        <div className="meta">
          {owner
            ? <a className={`chip link ${owner.isMe ? 'mine' : 'other'}`} style={{ textDecoration: 'none' }} href={href({ view: 'person', id: owner.id })}><Avatar name={owner.name} entraId={owner.entraId} size="xs" />{owner.isMe ? 'Me' : t.owner}</a>
            : t.owner ? <span className="chip other">{t.owner}</span> : null}
          {t.priority === 'high' && !done ? <span className="chip high">high</span> : null}
          {t.due ? <span className={`chip ${overdue ? 'overdue' : done ? 'age' : 'due'}`}>due {fmtDate(t.due, false)}</span> : null}
          {showProject ? <ProjChip id={t.projectId} /> : null}
          <Src id={t.sourceId} date={t.sourceDate} />
          {t.evidence || t.related.length ? (
            <button className="expander" onClick={() => setOpen(!open)}>{open ? 'hide' : 'why'}</button>
          ) : null}
          <button className="expander" onClick={() => setEditing(!editing)} aria-expanded={editing}>{editing ? 'done editing' : 'edit'}</button>
          <button className="expander" onClick={() => setThread(!thread)} aria-expanded={thread}>
            {thread ? 'hide updates' : nUpdates ? plural(nUpdates, 'update') : 'add update'}
          </button>
        </div>
        {t.evidence ? <div className="evidence">“{t.evidence}”</div> : null}
        {open ? <RelatedList items={t.related} /> : null}
        {done ? (
          <div className="closed-by">
            {CHECK}
            <div>
              Closed{t.closedAt ? ` ${fmtDate(t.closedAt)}` : ''}{t.closedByKind ? ` (${t.closedByKind})` : ''}
              {t.closedById ? <> · <Src id={t.closedById} label="in" /></> : null}
              {t.closedByEvidence ? <div className="q">{t.closedByEvidence}</div> : null}
            </div>
          </div>
        ) : null}
        {!done && t.lastSeenId ? <div className="meta"><Src id={t.lastSeenId} label="last mentioned in" /></div> : null}
        {editing ? <TaskFields t={t} /> : null}
        {thread ? <TaskThread t={t} /> : null}
      </div>
    </div>
  );
}

export function QuestionRow({ q, showProject = true }: { q: Question; showProject?: boolean }) {
  const { answer, reopen, busy, edit } = useHub();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const answered = q.status === 'answered';
  return (
    <div className={`q-row ${answered ? 'answered' : ''}`}>
      <div>
        <div className="text"><EditText label="Question" value={q.text} required onSave={(v) => edit('question', q.id, { text: v })} /></div>
        {q.why ? <div className="why">{q.why}</div> : null}
        <div className="meta">
          {showProject ? <ProjChip id={q.projectId} /> : null}
          <Src id={q.sourceId} date={q.sourceDate} />
        </div>
        {answered ? <div className="answer-text"><EditText multiline label="Answer" value={q.answer} placeholder="Add the answer" onSave={(v) => edit('question', q.id, { answer: v })} /></div> : null}
        {editing ? (
          <div className="answer">
            <textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Your answer" aria-label="Answer" />
            <div style={{ marginTop: 6, display: 'flex', gap: 8 }}>
              <button className="btn primary" disabled={!text.trim() || busy.has(q.id)}
                onClick={async () => { await answer(q, text.trim()); setEditing(false); setText(''); }}>Save answer</button>
              <button className="btn" onClick={() => setEditing(false)}>Cancel</button>
            </div>
          </div>
        ) : null}
      </div>
      <div>
        {answered
          ? <button className="btn" disabled={busy.has(q.id)} onClick={() => reopen(q)}>Reopen</button>
          : !editing && <button className="btn" onClick={() => setEditing(true)}>Answer</button>}
      </div>
    </div>
  );
}

export function InsightRow({ i, showProject = true }: { i: Insight; showProject?: boolean }) {
  return <InsightCard i={i} showProject={showProject} />;
}

export function Seg<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { v: T; l: string; k?: number }[]; onChange: (v: T) => void;
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      <span className="lbl">{label}</span>
      {options.map((o) => (
        <button key={o.v} aria-pressed={value === o.v} onClick={() => onChange(o.v)}>
          {o.l}{o.k !== undefined ? <span className="k">{o.k}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Eyebrow({ children, act }: { children: ReactNode; act?: { label: string; to: string } }) {
  return (
    <div className="eyebrow">
      {children}
      {act ? <a className="act" href={act.to}>{act.label}</a> : null}
    </div>
  );
}

export function Limited<T>({ items, render, step = 50, empty }: { items: T[]; render: (x: T) => ReactNode; step?: number; empty?: string }) {
  const [n, setN] = useState(step);
  if (!items.length) return <div className="empty">{empty ?? 'Nothing here.'}</div>;
  return (
    <>
      <div className="list">{items.slice(0, n).map(render)}</div>
      {items.length > n ? (
        <div className="more"><button className="btn" onClick={() => setN(n + step)}>Show more ({items.length - n} left)</button></div>
      ) : null}
    </>
  );
}





function TaskFields({ t }: { t: Task }) {
  const { data, edit, toggleTask } = useHub();
  if (!data) return null;
  const people = [...data.people].sort((a, b) => (b.isMe ? 1 : 0) - (a.isMe ? 1 : 0) || a.name.localeCompare(b.name));
  const projects = data.projects.filter((p) => p.status !== 'archived' || p.id === t.projectId).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="edit-panel">
      <EditSelect label="Owner" value={t.ownerPersonId ?? ''}
        options={[{ v: '', l: 'Nobody' }, ...people.map((p) => ({ v: p.id, l: p.isMe ? `${p.name} (me)` : p.name }))]}
        onSave={(v) => {
          const p = data.people.find((x) => x.id === v);
          return edit('task', t.id, { ownerPersonId: v || undefined, owner: p ? p.name : '' });
        }} />
      <EditDate label="Due" value={t.due} onSave={(v) => edit('task', t.id, { due: v || undefined })} />
      <EditSelect label="Priority" value={t.priority} options={[{ v: 'normal', l: 'Normal' }, { v: 'high', l: 'High' }]} onSave={(v) => edit('task', t.id, { priority: v })} />
      <EditSelect label="Status" value={t.status} options={[{ v: 'open', l: 'Open' }, { v: 'done', l: 'Done' }]} onSave={(v) => (v === t.status ? Promise.resolve(true) : toggleTask(t))} />
      <EditSelect label="Project" value={t.projectId ?? ''} options={[{ v: '', l: 'Inbox' }, ...projects.map((p) => ({ v: p.id, l: p.name }))]}
        onSave={(v) => edit('task', t.id, { projectId: v || undefined })} />
    </div>
  );
}
