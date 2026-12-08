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


