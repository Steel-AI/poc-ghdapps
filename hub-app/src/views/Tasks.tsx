import { useState } from 'react';
import { useHub } from '../lib/context';
import { TaskRow, Seg, Limited } from '../components/bits';
import { matches, todayIso } from '../lib/format';

type Prio = 'all' | 'high' | 'normal';
type Due = 'all' | 'overdue' | 'week' | 'dated' | 'none';

export function Tasks({ q }: { q: string }) {
  const { data } = useHub();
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

  return (
    <>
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


