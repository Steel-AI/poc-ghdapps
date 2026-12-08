import { useState } from 'react';
import { useHub } from '../lib/context';
import { QuestionRow, Seg, Limited } from '../components/bits';
import { matches } from '../lib/format';

type Status = 'open' | 'answered' | 'all';

export function Questions({ q }: { q: string }) {
  const { data } = useHub();
  const [status, setStatus] = useState<Status>('open');
  const [project, setProject] = useState('all');
  if (!data) return null;
  const projects = data.projects.filter((p) => data.questions.some((x) => x.projectId === p.id)).sort((a, b) => a.name.localeCompare(b.name));
  const base = data.questions.filter((x) =>
    (project === 'all' || (project === 'inbox' ? !x.projectId : x.projectId === project)) && matches(q, x.text, x.why, x.answer));
  const list = base.filter((x) => status === 'all' || x.status === status)
    .sort((a, b) => (b.sourceDate ?? '').localeCompare(a.sourceDate ?? ''));
  return (
    <>
      <Seg label="Status" value={status} onChange={setStatus} options={[
        { v: 'open', l: 'Open', k: base.filter((x) => x.status === 'open').length },
        { v: 'answered', l: 'Answered', k: base.filter((x) => x.status === 'answered').length },
        { v: 'all', l: 'All', k: base.length },
      ]} />
      <div className="filters">
        <label>Project
          <select value={project} onChange={(e) => setProject(e.target.value)}>
            <option value="all">All projects</option>
            <option value="inbox">Inbox (no project)</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      </div>
      <Limited items={list} render={(x) => <QuestionRow key={x.id} q={x} />} empty="No questions match." />
    </>
  );
}

