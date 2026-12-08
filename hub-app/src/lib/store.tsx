import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  loadHub, setProjectStatus, setTaskDone, answerQuestion, reopenQuestion,
  type HubData,
} from './hub';
import { Ctx, type Hub } from './context';
import { parseHash, href, type Route } from './route';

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
  }), [data]);

  const run = useCallback(async (key: string, fn: () => Promise<void>, ok: string) => {
    setBusy((b) => new Set(b).add(key));
    try {
      await fn();
      setToast(ok);
    } catch (e) {
      setToast('Could not save: ' + String((e as Error)?.message ?? e));
    } finally {
      setBusy((b) => { const n = new Set(b); n.delete(key); return n; });
    }
  }, []);

  const patch = <K extends 'projects' | 'tasks' | 'questions'>(k: K, id: string, change: Partial<HubData[K][number]>) =>
    setData((d) => d && { ...d, [k]: (d[k] as { id: string }[]).map((x) => (x.id === id ? { ...x, ...change } : x)) });

  const value: Hub = {
    data, error, route, toast, busy,
    go: (r) => { window.location.hash = href(r); },
    project: (id) => (id ? maps.p.get(id) : undefined),
    recording: (id) => (id ? maps.r.get(id) : undefined),
    approveProject: (id) => run(id, async () => { await setProjectStatus(id, 'active'); patch('projects', id, { status: 'active' }); }, 'Project approved'),
    dismissProject: (id) => run(id, async () => { await setProjectStatus(id, 'archived'); patch('projects', id, { status: 'archived' }); }, 'Project dismissed (archived)'),
    reactivateProject: (id) => run(id, async () => { await setProjectStatus(id, 'active'); patch('projects', id, { status: 'active' }); }, 'Project restored'),
    toggleTask: (t) => run(t.id, async () => { patch('tasks', t.id, await setTaskDone(t.id, t.status !== 'done')); }, t.status === 'done' ? 'Task reopened' : 'Task closed'),
    answer: (q, text) => run(q.id, async () => { await answerQuestion(q.id, text); patch('questions', q.id, { status: 'answered', answer: text }); }, 'Answer saved'),
    reopen: (q) => run(q.id, async () => { await reopenQuestion(q.id); patch('questions', q.id, { status: 'open', answer: '' }); }, 'Question reopened'),
    reload: () => { setData(undefined); setError(undefined); setTick((n) => n + 1); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

