import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  loadHub, setProjectStatus, setTaskDone, answerQuestion, reopenQuestion, addTaskUpdate, createTask,
  createCommitment, setCommitmentStatus, addProjectMember, removeProjectMember, linkPersonToEntra, confirmEntraLink, saveEdit, createProject, pinFile, unpinFile, type EditKind,
  type HubData,
} from './hub';
import { Ctx, type Hub } from './context';
import { parseHash, href, type Route } from './route';

type ListKey = 'projects' | 'tasks' | 'questions' | 'insights' | 'people' | 'commitments' | 'taskUpdates' | 'members' | 'fileLinks';
const LIST: Record<EditKind, ListKey> = { project: 'projects', task: 'tasks', question: 'questions', insight: 'insights', person: 'people', commitment: 'commitments' };

export function HubProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<HubData>();
  const [error, setError] = useState<string>();
  const [route, setRoute] = useState<Route>(parseHash);
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    loadHub().then((d) => live && setData(d)).catch((e) => live && setError(String(e?.message ?? e)));
    return () => { live = false; };
  }, [tick]);

  useEffect(() => {
    const on = () => { setRoute(parseHash()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const maps = useMemo(() => ({
    p: new Map(data?.projects.map((x) => [x.id, x])),
    r: new Map(data?.recordings.map((x) => [x.id, x])),
    pe: new Map(data?.people.map((x) => [x.id, x])),
    me: data?.people.find((x) => x.isMe),
  }), [data]);

  const run = useCallback(async (key: string, fn: () => Promise<void>, ok: string) => {
    setBusy((b) => new Set(b).add(key));
    try {
      await fn();
      setToast(ok);
      return true;
    } catch (e) {
      setToast('Could not save: ' + String((e as Error)?.message ?? e));
      return false;
    } finally {
      setBusy((b) => { const n = new Set(b); n.delete(key); return n; });
    }
  }, []);

  const patch = <K extends ListKey>(k: K, id: string, change: Partial<HubData[K][number]>) =>
    setData((d) => d && { ...d, [k]: (d[k] as { id: string }[]).map((x) => (x.id === id ? { ...x, ...change } : x)) });
  const add = <K extends ListKey>(k: K, item: HubData[K][number]) =>
    setData((d) => d && { ...d, [k]: [item, ...(d[k] as unknown[])] });
  const drop = (k: ListKey, id: string) =>
    setData((d) => d && { ...d, [k]: (d[k] as { id: string }[]).filter((x) => x.id !== id) });

  // Optimistic edit: apply locally, save, and put the old values back if the save fails.
  const edit = async (kind: EditKind, id: string, change: Record<string, unknown>) => {
    const key = LIST[kind];
    const before = (data?.[key] as { id: string }[] | undefined)?.find((x) => x.id === id) as Record<string, unknown> | undefined;
    if (!before) return false;
    const undo = Object.fromEntries(Object.keys(change).map((k) => [k, before[k]]));
    patch(key, id, change as never);
    try {
      await saveEdit(kind, id, change);
      return true;
    } catch (e) {
      patch(key, id, undo as never);
      setToast('Could not save: ' + String((e as Error)?.message ?? e));
      return false;
    }
  };

  const value: Hub = {
    edit,
    pin: (f, to, suggested = false) => run('pin:' + f.itemId, async () => { add('fileLinks', await pinFile(f, to, suggested)); }, 'File pinned'),
    unpin: (id) => run(id, async () => { await unpinFile(id); drop('fileLinks', id); }, 'File unpinned'),
    newProject: async (p) => {
      let id: string | null = null;
      await run('new-project', async () => { const rec = await createProject(p); id = rec.id; add('projects', rec); }, 'Project added');
      return id;
    },
    data, error, route, toast, busy, me: maps.me,
    go: (r) => { window.location.hash = href(r); },
    project: (id) => (id ? maps.p.get(id) : undefined),
    recording: (id) => (id ? maps.r.get(id) : undefined),
    person: (id) => (id ? maps.pe.get(id) : undefined),
    approveProject: (id) => run(id, async () => { await setProjectStatus(id, 'active'); patch('projects', id, { status: 'active' }); }, 'Project approved'),
    dismissProject: (id) => run(id, async () => { await setProjectStatus(id, 'archived'); patch('projects', id, { status: 'archived' }); }, 'Project dismissed (archived)'),
    reactivateProject: (id) => run(id, async () => { await setProjectStatus(id, 'active'); patch('projects', id, { status: 'active' }); }, 'Project restored'),
    toggleTask: (t) => run(t.id, async () => { patch('tasks', t.id, await setTaskDone(t.id, t.status !== 'done')); }, t.status === 'done' ? 'Task reopened' : 'Task closed'),
    answer: (q, text) => run(q.id, async () => { await answerQuestion(q.id, text); patch('questions', q.id, { status: 'answered', answer: text }); }, 'Answer saved'),
    reopen: (q) => run(q.id, async () => { await reopenQuestion(q.id); patch('questions', q.id, { status: 'open', answer: '' }); }, 'Question reopened'),
    addUpdate: (t, text, kind) => run('upd:' + t.id, async () => { add('taskUpdates', await addTaskUpdate(t.id, text, kind, maps.me?.id)); }, 'Update added'),
    newTask: (t) => run('new-task', async () => { add('tasks', await createTask(t)); }, 'Task added'),
    editPerson: (p, e) => edit('person', p.id, e as Record<string, unknown>),
    addCommitment: (c) => run('new-commitment', async () => { add('commitments', await createCommitment(c)); }, 'Commitment added'),
    setCommitment: (c, status) => run(c.id, async () => { patch('commitments', c.id, await setCommitmentStatus(c.id, status)); }, status === 'open' ? 'Commitment reopened' : `Commitment marked ${status}`),
    addMember: (p, projectId, role) => run('member:' + p.id, async () => {
      add('members', await addProjectMember(p.id, p.name, projectId, maps.p.get(projectId)?.name ?? '', role));
    }, 'Project role added'),
    linkEntra: (p, u) => run(p.id, async () => { patch('people', p.id, await linkPersonToEntra(p, u)); }, u ? `Linked to ${u.name}` : 'Unlinked from Entra'),
    confirmEntra: (p) => run(p.id, async () => { patch('people', p.id, await confirmEntraLink(p)); }, 'Link confirmed'),
    removeMember: (id) => run(id, async () => { await removeProjectMember(id); drop('members', id); }, 'Project role removed'),
    reload: () => { setData(undefined); setError(undefined); setTick((n) => n + 1); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
