import { useState } from 'react';
import { useHub } from '../lib/context';
import { TaskRow, Seg, Limited } from '../components/bits';
import { UpdateItem } from '../components/TaskThread';
import { matches, todayIso } from '../lib/format';

type Prio = 'all' | 'high' | 'normal';
type Due = 'all' | 'overdue' | 'week' | 'dated' | 'none';

export function Tasks({ q }: { q: string }) {
  const { data } = useHub();
  const [mode, setMode] = useState<'board' | 'updates'>('board');
  const [adding, setAdding] = useState(false);
  const [owner, setOwner] = useState('all');
  const [prio, setPrio] = useState<Prio>('all');
  const [due, setDue] = useState<Due>('all');
  const [project, setProject] = useState('all');
  if (!data) return null;

  const today = todayIso();
  const weekIso = todayIso(7);
  const owners = [...new Set(data.tasks.map((t) => t.owner).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const projects = data.projects.filter((p) => data.tasks.some((t) => t.projectId === p.id)).sort((a, b) => a.name.localeCompare(b.name));

  const list = data.tasks.filter((t) =>
    (owner === 'all' || t.owner === owner) &&
    (prio === 'all' || t.priority === prio) &&
    (project === 'all' || t.projectId === project) &&
    (due === 'all' ||
      (due === 'overdue' && !!t.due && t.due < today && t.status === 'open') ||
      (due === 'week' && !!t.due && t.due >= today && t.due <= weekIso) ||
      (due === 'dated' && !!t.due) ||
      (due === 'none' && !t.due)) &&
    matches(q, t.text, t.owner, t.evidence));

  const byPriorityThenDue = (a: typeof list[0], b: typeof list[0]) =>
    (a.priority === b.priority ? 0 : a.priority === 'high' ? -1 : 1) || (a.due ?? '9999').localeCompare(b.due ?? '9999') || (b.sourceDate ?? '').localeCompare(a.sourceDate ?? '');
  const open = list.filter((t) => t.status === 'open').sort(byPriorityThenDue);
  const done = list.filter((t) => t.status === 'done').sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''));

  const header = (
    <div className="tasks-head">
      <Seg label="Show" value={mode} onChange={setMode} options={[
        { v: 'board', l: 'Board' }, { v: 'updates', l: 'Recent updates', k: data.taskUpdates.length },
      ]} />
      <button className="btn primary" onClick={() => setAdding(!adding)} aria-expanded={adding}>{adding ? 'Cancel' : 'New task'}</button>
    </div>
  );
  if (mode === 'updates') {
    const feed = [...data.taskUpdates]
      .filter((u) => matches(q, u.text, data.tasks.find((t) => t.id === u.taskId)?.text))
      .sort((a, b) => (b.occurredOn ?? '').localeCompare(a.occurredOn ?? ''));
    return (
      <>
        {header}
        {adding ? <NewTaskForm onDone={() => setAdding(false)} /> : null}
        {feed.length
          ? <div className="timeline">{feed.slice(0, 100).map((u) => <UpdateItem key={u.id} u={u} showTask />)}</div>
          : <div className="empty">No updates yet. Open a task and choose "add update" to start a thread.</div>}
      </>
    );
  }
  return (
    <>
      {header}
      {adding ? <NewTaskForm onDone={() => setAdding(false)} /> : null}
      <div className="filters">
        <label>Owner
          <select value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="all">Everyone</option>
            {owners.map((o) => <option key={o} value={o}>{o} ({data.tasks.filter((t) => t.owner === o && t.status === 'open').length} open)</option>)}
          </select>
        </label>
        <label>Project
          <select value={project} onChange={(e) => setProject(e.target.value)}>
            <option value="all">All projects</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      </div>
      <Seg label="Priority" value={prio} onChange={setPrio} options={[{ v: 'all', l: 'All' }, { v: 'high', l: 'High' }, { v: 'normal', l: 'Normal' }]} />
      <Seg label="Due" value={due} onChange={setDue} options={[
        { v: 'all', l: 'Any' }, { v: 'overdue', l: 'Overdue' }, { v: 'week', l: 'Next 7 days' }, { v: 'dated', l: 'Has a due date' }, { v: 'none', l: 'No due date' },
      ]} />
      <div className="board">
        <div>
          <div className="col-head">Open <span>{open.length}</span></div>
          <Limited items={open} render={(t) => <TaskRow key={t.id} t={t} />} empty="No open tasks match." />
        </div>
        <div>
          <div className="col-head">Done <span>{done.length}</span></div>
          <Limited items={done} render={(t) => <TaskRow key={t.id} t={t} />} empty="No done tasks match." />
        </div>
      </div>
    </>
  );
}



function NewTaskForm({ onDone }: { onDone: () => void }) {
  const { data, me, newTask, busy } = useHub();
  const [text, setText] = useState('');
  const [ownerId, setOwnerId] = useState(me?.id ?? '');
  const [projectId, setProjectId] = useState('');
  const [priority, setPriority] = useState<'high' | 'normal'>('normal');
  const [due, setDue] = useState('');
  if (!data) return null;
  const people = [...data.people].sort((a, b) => (b.isMe ? 1 : 0) - (a.isMe ? 1 : 0) || a.name.localeCompare(b.name));
  const projects = data.projects.filter((p) => p.status !== 'archived').sort((a, b) => a.name.localeCompare(b.name));
  const submit = async () => {
    const owner = data.people.find((p) => p.id === ownerId);
    const ok = await newTask({
      text: text.trim(), ownerPersonId: owner?.id, ownerName: owner ? (owner.isMe ? owner.aliases[0] ?? owner.name : owner.name) : '',
      projectId: projectId || undefined, priority, due: due || undefined,
    });
    if (ok) onDone();
  };
  return (
    <form className="card new-task" onSubmit={(e) => { e.preventDefault(); if (text.trim()) submit(); }}>
      <label className="field"><span>Task</span>
        <textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="What needs doing?" required />
      </label>
      <div className="field-row">
        <label className="field"><span>Owner</span>
          <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
            <option value="">Nobody yet</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.isMe ? `${p.name} (me)` : p.name}</option>)}
          </select>
        </label>
        <label className="field"><span>Project</span>
          <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">Inbox</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="field"><span>Priority</span>
          <select value={priority} onChange={(e) => setPriority(e.target.value as 'high' | 'normal')}>
            <option value="normal">Normal</option><option value="high">High</option>
          </select>
        </label>
        <label className="field"><span>Due</span>
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </label>
      </div>
      <div className="composer-bar">
        <button className="btn primary" type="submit" disabled={!text.trim() || busy.has('new-task')}>Add task</button>
        <button className="btn" type="button" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}
