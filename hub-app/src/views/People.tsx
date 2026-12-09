import { useMemo, useState } from 'react';
import { useHub } from '../lib/context';
import { href } from '../lib/route';
import type { Person, Commitment } from '../lib/hub';
import { Seg, Eyebrow, TaskRow, Limited } from '../components/bits';
import { fmtDate, matches, plural, daysSince, todayIso } from '../lib/format';
import { Avatar } from '../components/Avatar';
import { PinnedFiles } from '../components/Files';
import { EntraLink } from '../components/EntraLink';
import { EditText, EditSelect, EditDate } from '../components/Edit';

const lines = (s: string) => s.split('\n').map((x) => x.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);

function Recency({ date }: { date?: string }) {
  const d = daysSince(date);
  if (d === undefined) return <span className="chip age">never met</span>;
  const tone = d > 60 ? 'red' : d > 30 ? 'amber' : '';
  return <span className={`chip age ${tone}`} title={fmtDate(date)}>{d === 0 ? 'today' : `${d}d ago`}</span>;
}

function usePersonIndex() {
  const { data } = useHub();
  return useMemo(() => {
    const m = new Map<string, { meetings: number; openTasks: number; owed: number; owing: number }>();
    const get = (id?: string) => { if (!id) return; if (!m.has(id)) m.set(id, { meetings: 0, openTasks: 0, owed: 0, owing: 0 }); return m.get(id)!; };
    data?.attendance.forEach((a) => { const s = get(a.personId); if (s) s.meetings++; });
    data?.tasks.forEach((t) => { const s = get(t.ownerPersonId); if (s && t.status === 'open') s.openTasks++; });
    data?.commitments.forEach((c) => { const s = get(c.personId); if (!s || c.status !== 'open') return; if (c.direction === 'i owe them') s.owed++; else s.owing++; });
    return m;
  }, [data]);
}

type Sort = 'recent' | 'meetings' | 'name' | 'stale';

export function People({ q }: { q: string }) {
  const { data } = useHub();
  const idx = usePersonIndex();
  const [sort, setSort] = useState<Sort>('recent');
  const [org, setOrg] = useState('all');
  const [unlinked, setUnlinked] = useState(false);
  if (!data) return null;
  const orgs = [...new Set(data.people.map((p) => p.organisation).filter(Boolean))].sort();
  const list = data.people
    .filter((p) => !p.isMe && (!unlinked || !p.entraId) && (org === 'all' || (org === 'none' ? !p.organisation : p.organisation === org)) &&
      matches(q, p.name, p.title, p.organisation, p.aliases, p.funFacts, p.notes))
    .sort((a, b) => {
      const ia = idx.get(a.id), ib = idx.get(b.id);
      if (sort === 'name') return a.name.localeCompare(b.name);
      if (sort === 'meetings') return (ib?.meetings ?? 0) - (ia?.meetings ?? 0) || a.name.localeCompare(b.name);
      if (sort === 'stale') return (a.lastInteraction ?? '').localeCompare(b.lastInteraction ?? '');
      return (b.lastInteraction ?? '').localeCompare(a.lastInteraction ?? '');
    });
  const owedTotal = data.commitments.filter((c) => c.status === 'open' && c.direction === 'i owe them').length;
  return (
    <>
      {owedTotal ? <div className="banner">{plural(owedTotal, 'open commitment')} you made to people. They show on each person's page.</div> : null}
      <Seg label="Sort" value={sort} onChange={setSort} options={[
        { v: 'recent', l: 'Recently met' }, { v: 'meetings', l: 'Most meetings' }, { v: 'stale', l: 'Longest since' }, { v: 'name', l: 'Name' },
      ]} />
      <div className="filters">
        <label>Organisation
          <select value={org} onChange={(e) => setOrg(e.target.value)}>
            <option value="all">Everyone</option>
            {orgs.map((o) => <option key={o} value={o}>{o}</option>)}
            <option value="none">Not set</option>
          </select>
        </label>
        <label><input type="checkbox" checked={unlinked} onChange={(e) => setUnlinked(e.target.checked)} /> Not linked to Entra only ({data.people.filter((p) => !p.isMe && !p.entraId).length})</label>
        <span className="note" style={{ padding: 0 }}>{list.length} {list.length === 1 ? 'person' : 'people'}</span>
      </div>
      {list.length ? (
        <div className="people-grid">
          {list.map((p) => {
            const s = idx.get(p.id) ?? { meetings: 0, openTasks: 0, owed: 0, owing: 0 };
            return (
              <a key={p.id} className="person-card" href={href({ view: 'person', id: p.id })}>
                <div className="pc-top">
                  <Avatar name={p.name} entraId={p.entraId} />
                  <div className="pc-name">
                    <div className="t">{p.name}</div>
                    <div className="sub">{[p.title, p.organisation].filter(Boolean).join(' · ') || '\u00a0'}</div>
                  </div>
                  <Recency date={p.lastInteraction} />
                </div>
                <div className="rollup">
                  <span><span className="n">{s.meetings}</span> {s.meetings === 1 ? 'meeting' : 'meetings'}</span>
                  {s.openTasks ? <span><span className="n">{s.openTasks}</span> open tasks</span> : null}
                  {s.owed ? <span className="chip due">you owe {s.owed}</span> : null}
                  {s.owing ? <span className="chip mine">owes you {s.owing}</span> : null}
                  {p.funFacts ? <span className="chip theme">fun facts</span> : null}
                  {!p.entraId ? <span className="chip age" title={p.entraNote}>{p.entraMatch === 'external' ? 'external' : 'not linked'}</span> : null}
                  {p.entraMatch === 'linked (best guess)' ? <span className="guess-mark" title={p.entraNote}>best guess</span> : null}
                </div>
              </a>
            );
          })}
        </div>
      ) : <div className="empty">No people match.</div>}
    </>
  );
}


function EditableList({ title, hint, value, onSave, placeholder }: {
  title: string; hint: string; value: string; onSave: (v: string) => Promise<boolean>; saving?: boolean; placeholder: string;
}) {
  const items = lines(value);
  return (
    <div className="card">
      <h4>{title}</h4>
      <div className="hint">{hint} Click to edit; Ctrl+Enter or click away to save, Esc to cancel.</div>
      <EditText multiline label={title} value={value} onSave={onSave} placeholder={placeholder.split('\n')[0]} className="block"
        display={<ul className="bul">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>} />
    </div>
  );
}

function CommitmentRow({ c }: { c: Commitment }) {
  const { setCommitment, busy, project, data, edit } = useHub();
  const [open, setOpen] = useState(false);
  const task = c.taskId ? data?.tasks.find((t) => t.id === c.taskId) : undefined;
  const p = project(c.projectId);
  const overdue = c.status === 'open' && c.due && c.due < todayIso();
  return (
    <div className={`row ${c.status !== 'open' ? 'done' : ''}`} style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
      <div>
        <div className="text"><EditText label="Commitment" value={c.text} required onSave={(v) => edit('commitment', c.id, { text: v })} /></div>
        <div className="meta">
          <span className={`chip ${c.direction === 'i owe them' ? 'due' : 'mine'}`}>{c.direction === 'i owe them' ? 'I owe them' : 'they owe me'}</span>
          {c.due ? <span className={`chip ${overdue ? 'overdue' : 'age'}`}>due {fmtDate(c.due, false)}</span> : null}
          {c.status !== 'open' ? <span className="chip closed">{c.status}</span> : null}
          {p ? <a className="chip proj link" style={{ textDecoration: 'none' }} href={href({ view: 'project', id: p.id })}>{p.name}</a> : null}
          {task ? <span className="src">task: {task.text}</span> : null}
          {c.madeOn ? <span className="src">made {fmtDate(c.madeOn)}</span> : null}
          <button className="expander" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? 'done editing' : 'edit'}</button>
        </div>
        {open ? (
          <div className="edit-panel">
            <EditSelect label="Person" value={c.personId ?? ''} onSave={(v) => edit('commitment', c.id, { personId: v || undefined })}
              options={[...(data?.people ?? [])].sort((x, y) => x.name.localeCompare(y.name)).map((x) => ({ v: x.id, l: x.name }))} />
            <EditDate label="Due" value={c.due} onSave={(v) => edit('commitment', c.id, { due: v || undefined })} />
            <EditSelect label="Who owes it" value={c.direction} onSave={(v) => edit('commitment', c.id, { direction: v })}
              options={[{ v: 'i owe them', l: 'I owe them' }, { v: 'they owe me', l: 'They owe me' }]} />
            <EditSelect label="Status" value={c.status} onSave={(v) => setCommitment(c, v as 'open' | 'done' | 'dropped')}
              options={[{ v: 'open', l: 'Open' }, { v: 'done', l: 'Done' }, { v: 'dropped', l: 'Dropped' }]} />
          </div>
        ) : null}
      </div>
      <div style={{ display: 'flex', gap: 6 }}>
        {c.status === 'open' ? <>
          <button className="btn good" disabled={busy.has(c.id)} onClick={() => setCommitment(c, 'done')}>Done</button>
          <button className="btn" disabled={busy.has(c.id)} onClick={() => setCommitment(c, 'dropped')}>Drop</button>
        </> : <button className="btn" disabled={busy.has(c.id)} onClick={() => setCommitment(c, 'open')}>Reopen</button>}
      </div>
    </div>
  );
}

function NewCommitmentForm({ p, onDone }: { p: Person; onDone: () => void }) {
  const { data, addCommitment, busy } = useHub();
  const [text, setText] = useState('');
  const [direction, setDirection] = useState<'i owe them' | 'they owe me'>('i owe them');
  const [due, setDue] = useState('');
  const [projectId, setProjectId] = useState('');
  const projects = (data?.projects ?? []).filter((x) => x.status !== 'archived').sort((a, b) => a.name.localeCompare(b.name));
  return (
    <form className="new-task" onSubmit={async (e) => {
      e.preventDefault();
      if (text.trim() && await addCommitment({ text: text.trim(), personId: p.id, direction, due: due || undefined, projectId: projectId || undefined })) onDone();
    }}>
      <label className="field"><span>Commitment</span>
        <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={`For example: send ${p.name.split(' ')[0]} the onboarding deck`} required />
      </label>
      <div className="field-row">
        <label className="field"><span>Who owes it</span>
          <select value={direction} onChange={(e) => setDirection(e.target.value as 'i owe them' | 'they owe me')}>
            <option value="i owe them">I owe them</option><option value="they owe me">They owe me</option>
          </select>
        </label>
        <label className="field"><span>Due</span><input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>
        <label className="field"><span>Project</span>
          <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">None</option>
            {projects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </label>
      </div>
      <div className="composer-bar">
        <button className="btn primary" type="submit" disabled={!text.trim() || busy.has('new-commitment')}>Add commitment</button>
        <button className="btn" type="button" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}

export function PersonDetail() {
  const { data, route, person, project, recording, editPerson, addMember, removeMember, busy, edit } = useHub();
  const [addingC, setAddingC] = useState(false);
  const [allTips, setAllTips] = useState(false);
  const [roleProject, setRoleProject] = useState('');
  const [role, setRole] = useState('');
  const p = person(route.id);
  if (!data) return null;
  if (!p) return <div className="empty">Person not found. <a href={href({ view: 'people' })}>Back to people</a></div>;

  const recIds = new Set(data.attendance.filter((a) => a.personId === p.id).map((a) => a.recordingId));
  const meetings = [...recIds].map((id) => recording(id)).filter((r) => !!r).sort((a, b) => (b!.date ?? '').localeCompare(a!.date ?? ''));
  const commitments = data.commitments.filter((c) => c.personId === p.id)
    .sort((a, b) => (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1) || (a.due ?? '9999').localeCompare(b.due ?? '9999'));
  const openC = commitments.filter((c) => c.status === 'open');
  const tasks = data.tasks.filter((t) => t.ownerPersonId === p.id && t.status === 'open');
  const members = data.members.filter((m) => m.personId === p.id);
  const sharedProjects = new Map<string, number>();
  data.links.filter((l) => recIds.has(l.recordingId)).forEach((l) => sharedProjects.set(l.projectId, (sharedProjects.get(l.projectId) ?? 0) + 1));
  const inferred = [...sharedProjects.entries()].filter(([pid]) => !members.some((m) => m.projectId === pid))
    .sort((a, b) => b[1] - a[1]).map(([pid, n]) => ({ p: project(pid), n })).filter((x) => x.p);

  // Suggested talking points come from open loops: commitments, their open tasks and the latest update on projects you share.
  const suggestions: { text: string; to?: string }[] = [];
  const facts = lines(p.funFacts);
  if (facts.length) suggestions.push({ text: `Small talk: ${facts[Math.abs(hash(p.id + todayIso())) % facts.length]}` });
  openC.filter((c) => c.direction === 'i owe them').forEach((c) => suggestions.push({ text: `You promised: ${c.text}${c.due ? ` (due ${fmtDate(c.due, false)})` : ''}` }));
  openC.filter((c) => c.direction === 'they owe me').forEach((c) => suggestions.push({ text: `Check in on: ${c.text}` }));
  tasks.slice(0, 3).forEach((t) => suggestions.push({ text: `Ask how it's going: ${t.text}` }));
  inferred.slice(0, 2).forEach(({ p: pr }) => {
    const last = data.updates.filter((u) => u.projectId === pr!.id).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))[0];
    if (last) suggestions.push({ text: `${pr!.name}: ${last.text.length > 160 ? last.text.slice(0, 157).replace(/\s+\S*$/, '') + '…' : last.text}`, to: href({ view: 'project', id: pr!.id }) });
  });
  const TIP_LIMIT = 6;
  const shownTips = allTips ? suggestions : suggestions.slice(0, TIP_LIMIT);

  const projects = data.projects.filter((x) => x.status !== 'archived').sort((a, b) => a.name.localeCompare(b.name));
  const d = daysSince(p.lastInteraction);

  return (
    <>
      <div className="crumb"><a href={href({ view: 'people' })}>People</a> / {p.name}</div>
      <div className="ppage-head">
        <div className="person-head">
          <Avatar name={p.name} entraId={p.entraId} size="lg" />
          <div>
            <div className="line hd">
              <span className="hd-item"><EditText label="Role or title" value={p.title} placeholder="Add role" onSave={(v) => edit('person', p.id, { title: v })} /></span>
              <span className="hd-item"><EditText label="Organisation" value={p.organisation} placeholder="Add organisation" onSave={(v) => edit('person', p.id, { organisation: v })} /></span>
              <span className="hd-item"><EditText label="Email" value={p.email} placeholder="Add email" onSave={(v) => edit('person', p.id, { email: v })} /></span>
            </div>
            <div className="line">
              <Recency date={p.lastInteraction} />
              <span>{d !== undefined ? `last met ${fmtDate(p.lastInteraction)}` : 'no meetings recorded'}</span>
              <span>· {plural(meetings.length, 'meeting')} together</span>
              {p.aliases.length ? <span>· also called {p.aliases.join(', ')}</span> : null}
            </div>
          </div>
        </div>
        <EntraLink p={p} />
      </div>

      <div className="two-col" style={{ marginTop: 20 }}>
        <div>
          <div className="card talking">
            <h4>Talking points for next chat</h4>
            <div className="hint">Your own notes first, then suggestions from open loops and shared projects.</div>
            {lines(p.talkingPoints).length ? <ul className="bul">{lines(p.talkingPoints).map((x, i) => <li key={i}>{x}</li>)}</ul> : null}
            {suggestions.length
              ? <>
                <ul className="bul suggested">{shownTips.map((s, i) => <li key={i}>{s.to ? <a href={s.to}>{s.text}</a> : s.text}</li>)}</ul>
                {suggestions.length > TIP_LIMIT
                  ? <button className="expander" onClick={() => setAllTips(!allTips)} aria-expanded={allTips}>{allTips ? 'Show fewer' : `Show ${suggestions.length - TIP_LIMIT} more`}</button>
                  : null}
              </>
              : !lines(p.talkingPoints).length ? <div className="note">Nothing open with {p.name.split(' ')[0]}. Add a fun fact or a commitment to get suggestions.</div> : null}
          </div>

          <Eyebrow>Commitments · {openC.length} open</Eyebrow>
          {addingC ? <NewCommitmentForm p={p} onDone={() => setAddingC(false)} />
            : <div className="composer-bar" style={{ marginTop: 0, marginBottom: 8 }}><button className="btn" onClick={() => setAddingC(true)}>Add commitment</button></div>}
          {commitments.length ? <div className="list">{commitments.map((c) => <CommitmentRow key={c.id} c={c} />)}</div>
            : <div className="note">No commitments recorded.</div>}

          <Eyebrow>Their open tasks · {tasks.length}</Eyebrow>
          <Limited items={tasks} step={5} render={(t) => <TaskRow key={t.id} t={t} />} empty="None." />

          <Eyebrow>Recent meetings together · {meetings.length}</Eyebrow>
          {meetings.length ? (
            <div className="list">
              {meetings.slice(0, 8).map((r) => (
                <a key={r!.id} className="rec-row" href={href({ view: 'recording', id: r!.id })} style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div className="when">{fmtDate(r!.date)}</div>
                  <div><div className="t">{r!.title}</div><div className="meta clamp2">{r!.summary}</div></div>
                </a>
              ))}
            </div>
          ) : <div className="note">No recorded meetings.</div>}
        </div>

        <div>
          <EditableList title="Fun facts" hint="Small-talk material. One per line." value={p.funFacts} saving={busy.has(p.id)}
            placeholder={'Training for a half marathon\nHas two kids\nSupports the Leafs'} onSave={(v) => editPerson(p, { funFacts: v })} />
          <div style={{ height: 14 }} />
          <EditableList title="My talking points" hint="Things to raise next time. One per line." value={p.talkingPoints} saving={busy.has(p.id)}
            placeholder="Ask about the Teams rollout" onSave={(v) => editPerson(p, { talkingPoints: v })} />
          <div style={{ height: 14 }} />
          <div className="card">
            <h4>Role in my projects</h4>
            <div className="hint">Roles you set, and projects you've discussed together.</div>
            {members.map((m) => {
              const pr = project(m.projectId);
              return (
                <div key={m.id} className="member">
                  {pr ? <a href={href({ view: 'project', id: pr.id })}>{pr.name}</a> : <span>Unknown project</span>}
                  <span className="chip other">{m.role || 'member'}</span>
                  <button className="expander" disabled={busy.has(m.id)} onClick={() => removeMember(m.id)} aria-label={`Remove role on ${pr?.name}`}>remove</button>
                </div>
              );
            })}
            {inferred.length ? (
              <div className="related-projs" style={{ marginTop: 8 }}>Discussed:
                {inferred.slice(0, 8).map(({ p: pr, n }) => (
                  <a key={pr!.id} className="chip proj link" style={{ textDecoration: 'none' }} href={href({ view: 'project', id: pr!.id })} title={plural(n, 'shared meeting')}>{pr!.name}</a>
                ))}
              </div>
            ) : null}
            <form className="field-row" style={{ marginTop: 10 }} onSubmit={async (e) => {
              e.preventDefault();
              if (roleProject && await addMember(p, roleProject, role.trim())) { setRole(''); setRoleProject(''); }
            }}>
              <label className="field"><span>Project</span>
                <select value={roleProject} onChange={(e) => setRoleProject(e.target.value)}>
                  <option value="">Choose…</option>
                  {projects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </label>
              <label className="field"><span>Role</span><input value={role} onChange={(e) => setRole(e.target.value)} placeholder="Sponsor, lead, SME…" /></label>
              <div className="field" style={{ flex: '0 0 auto', justifyContent: 'flex-end' }}>
                <button className="btn" type="submit" disabled={!roleProject || busy.has('member:' + p.id)}>Add role</button>
              </div>
            </form>
          </div>
          <div style={{ height: 14 }} />
          <div className="card"><h4>Files</h4><div className="hint">OneDrive files pinned to {p.name.split(' ')[0]}.</div><PinnedFiles personId={p.id} /></div>
          <div style={{ height: 14 }} />
          <EditableList title="Notes" hint="Anything else worth remembering." value={p.notes} saving={busy.has(p.id)}
            placeholder="Context, preferences, history" onSave={(v) => editPerson(p, { notes: v })} />
        </div>
      </div>
    </>
  );
}

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}
