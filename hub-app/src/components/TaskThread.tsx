import { useState } from 'react';
import { useHub } from '../lib/context';
import { href } from '../lib/route';
import type { Task, TaskUpdate } from '../lib/hub';
import { fmtDateTime } from '../lib/format';

const KIND_CLASS: Record<string, string> = { comment: 'other', progress: 'due', 'closed evidence': 'closed' };

export function UpdateItem({ u, showTask = false }: { u: TaskUpdate; showTask?: boolean }) {
  const { person, recording, data } = useHub();
  const author = person(u.authorId);
  const rec = recording(u.recordingId);
  const task = showTask ? data?.tasks.find((t) => t.id === u.taskId) : undefined;
  return (
    <div className="tl">
      <div className="when">
        <b>{fmtDateTime(u.occurredOn)}</b>
        <span className={`chip ${KIND_CLASS[u.kind] ?? 'other'}`}>{u.kind}</span>
        {author ? <a href={href({ view: 'person', id: author.id })}>{author.name}</a> : null}
        {u.source !== 'app' ? <span>via {u.source}</span> : null}
        {rec ? <a href={href({ view: 'recording', id: rec.id })}>{rec.title}</a> : null}
      </div>
      {task ? <div className="upd-task">on <b>{task.text}</b></div> : null}
      <div className="body">{u.text}</div>
    </div>
  );
}

export function TaskThread({ t }: { t: Task }) {
  const { data, addUpdate, toggleTask, busy } = useHub();
  const [text, setText] = useState('');
  const [kind, setKind] = useState<'comment' | 'progress'>('comment');
  const updates = (data?.taskUpdates ?? []).filter((u) => u.taskId === t.id)
    .sort((a, b) => (a.occurredOn ?? '').localeCompare(b.occurredOn ?? ''));
  const saving = busy.has('upd:' + t.id) || busy.has(t.id);
  const submit = async (close: boolean) => {
    const body = text.trim();
    if (!body) return;
    const ok = await addUpdate(t, body, close ? 'closed evidence' : kind);
    if (ok) { setText(''); if (close) await toggleTask(t); }
  };
  return (
    <div className="thread">
      {updates.length ? <div className="timeline">{updates.map((u) => <UpdateItem key={u.id} u={u} />)}</div>
        : <div className="note">No updates yet.</div>}
      <div className="composer">
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a comment or progress update"
          aria-label="New update" onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(false); }} />
        <div className="composer-bar">
          <div className="seg" role="group" aria-label="Update kind" style={{ margin: 0 }}>
            {(['comment', 'progress'] as const).map((k) => (
              <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{k}</button>
            ))}
          </div>
          <button className="btn primary" disabled={!text.trim() || saving} onClick={() => submit(false)}>Add update</button>
          {t.status === 'open'
            ? <button className="btn good" disabled={!text.trim() || saving} onClick={() => submit(true)} title="Saves the note as closing evidence, then closes the task">Close with note</button>
            : null}
        </div>
      </div>
    </div>
  );
}
