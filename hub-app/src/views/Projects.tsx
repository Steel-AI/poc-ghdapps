import { useState } from 'react';
import { useProjectStats } from '../lib/stats';
import { useHub } from '../lib/context';
import { href } from '../lib/route';
import { PROJECT_KINDS, type Project } from '../lib/hub';
import { Seg } from '../components/bits';
import { fmtDate, matches, plural } from '../lib/format';

export function ProjectActions({ p }: { p: Project }) {
  const { approveProject, dismissProject, reactivateProject, busy } = useHub();
  const [confirm, setConfirm] = useState(false);
  const b = busy.has(p.id);
  if (p.status === 'archived') return <button className="btn" disabled={b} onClick={(e) => { e.stopPropagation(); reactivateProject(p.id); }}>Restore</button>;
  if (p.status !== 'suggested') return null;
  return (
    <span style={{ display: 'inline-flex', gap: 6 }} onClick={(e) => e.stopPropagation()}>
      <button className="btn good" disabled={b} onClick={() => approveProject(p.id)}>Approve</button>
      {confirm
        ? <>
          <button className="btn danger" disabled={b} onClick={() => dismissProject(p.id)}>Confirm dismiss</button>
          <button className="btn" onClick={() => setConfirm(false)}>Cancel</button>
        </>
        : <button className="btn" onClick={() => setConfirm(true)}>Dismiss</button>}
    </span>
  );
}

export function ProjectCard({ p, compact = false }: { p: Project; compact?: boolean }) {
  const { go } = useHub();
  const s = useProjectStats().get(p.id) ?? { open: 0, done: 0, high: 0, q: 0, i: 0, r: 0 };
  const total = s.open + s.done;
  return (
    <section className={`proj ${p.status}`} onClick={() => go({ view: 'project', id: p.id })} style={{ cursor: 'pointer' }}>
      <div className="proj-head">
        <div className="proj-title">
          <h3><a href={href({ view: 'project', id: p.id })} style={{ color: 'inherit', textDecoration: 'none' }}>{p.name}</a></h3>
          {p.kind ? <span className="chip kind">{p.kind}</span> : null}
          {p.status !== 'active' ? <span className={`chip ${p.status === 'suggested' ? 'proj suggested' : 'other'}`}>{p.status}</span> : null}
          <div className="actions"><ProjectActions p={p} /></div>
        </div>
        {!compact && p.description ? <div className="desc">{p.description}</div> : null}
        {p.status === 'suggested' ? <div className="why">Proposed from the recordings. Approve to make it an active project, or dismiss it to archive it.</div> : null}
        <div className="rollup">
          <span><span className="n">{s.open}</span> open</span>
          {total ? <span className="bar" title={`${s.done} of ${total} done`}><span style={{ width: `${(100 * s.done) / total}%` }} /></span> : null}
          {s.high ? <span className="chip high">{s.high} high</span> : null}
          <span><span className="n">{s.q}</span> {s.q === 1 ? 'question' : 'questions'}</span>
          <span><span className="n">{s.i}</span> {s.i === 1 ? 'insight' : 'insights'}</span>
          <span>{plural(s.r, 'recording')}</span>
          {p.lastActivity ? <span>last activity {fmtDate(p.lastActivity)}</span> : null}
        </div>
      </div>
    </section>
  );
}

type StatusFilter = 'active' | 'suggested' | 'archived' | 'all';

export function Projects({ q }: { q: string }) {
  const { data, route, go } = useHub();
  const status = (['active', 'suggested', 'archived', 'all'].includes(route.id ?? '') ? route.id : 'active') as StatusFilter;
  const [kind, setKind] = useState('all');
  const [adding, setAdding] = useState(false);
  if (!data) return null;
  const count = (s: StatusFilter) => data.projects.filter((p) => s === 'all' || p.status === s).length;
  const list = data.projects
    .filter((p) => status === 'all' || p.status === status)
    .filter((p) => kind === 'all' || p.kind === kind)
    .filter((p) => matches(q, p.name, p.description, p.keywords))
    .sort((a, b) => (b.lastActivity ?? '').localeCompare(a.lastActivity ?? ''));
  const kinds = PROJECT_KINDS.filter((k) => data.projects.some((p) => p.kind === k));
  return (
    <>
      <div className="tasks-head">
        <span style={{ marginRight: 'auto' }} />
        <button className="btn primary" onClick={() => setAdding(!adding)} aria-expanded={adding}>{adding ? 'Cancel' : 'New project'}</button>
      </div>
      {adding ? <NewProjectForm onDone={() => setAdding(false)} /> : null}
      <Seg label="Status" value={status} onChange={(v) => go({ view: 'projects', id: v })}
        options={(['active', 'suggested', 'archived', 'all'] as StatusFilter[]).map((v) => ({ v, l: v[0].toUpperCase() + v.slice(1), k: count(v) }))} />
      <Seg label="Kind" value={kind} onChange={setKind}
        options={[{ v: 'all', l: 'All' }, ...kinds.map((k) => ({ v: k, l: k, k: data.projects.filter((p) => p.kind === k && (status === 'all' || p.status === status)).length }))]} />
      {list.length
        ? <div className="proj-grid">{list.map((p) => <ProjectCard key={p.id} p={p} />)}</div>
        : <div className="empty">No projects match.</div>}
    </>
  );
}



function NewProjectForm({ onDone }: { onDone: () => void }) {
  const { newProject, busy, go } = useHub();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState('');
  return (
    <form className="card new-task" onSubmit={async (e) => {
      e.preventDefault();
      if (!name.trim()) return;
      const id = await newProject({ name, description, kind: (kind || undefined) as (typeof PROJECT_KINDS)[number] | undefined });
      if (id) { onDone(); go({ view: 'project', id }); }
    }}>
      <div className="field-row">
        <label className="field" style={{ flex: '2 1 260px' }}><span>Name</span><input autoFocus value={name} onChange={(e) => setName(e.target.value)} required placeholder="Project name" /></label>
        <label className="field"><span>Kind</span>
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">Not set</option>
            {PROJECT_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </label>
      </div>
      <label className="field"><span>Description</span><textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this project about?" /></label>
      <div className="composer-bar">
        <button className="btn primary" type="submit" disabled={!name.trim() || busy.has('new-project')}>Add project</button>
        <button className="btn" type="button" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}
