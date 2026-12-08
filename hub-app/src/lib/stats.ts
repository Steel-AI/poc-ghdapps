import { useMemo } from 'react';
import { useHub } from './context';

export function useProjectStats() {
  const { data } = useHub();
  return useMemo(() => {
    const m = new Map<string, { open: number; done: number; high: number; q: number; i: number; r: number }>();
    const get = (id?: string) => {
      if (!id) return undefined;
      if (!m.has(id)) m.set(id, { open: 0, done: 0, high: 0, q: 0, i: 0, r: 0 });
      return m.get(id)!;
    };
    data?.tasks.forEach((t) => { const s = get(t.projectId); if (!s) return; if (t.status === 'done') s.done++; else { s.open++; if (t.priority === 'high') s.high++; } });
    data?.questions.forEach((q) => { const s = get(q.projectId); if (s && q.status === 'open') s.q++; });
    data?.insights.forEach((i) => { const s = get(i.projectId); if (s) s.i++; });
    data?.links.forEach((l) => { const s = get(l.projectId); if (s) s.r++; });
    return m;
  }, [data]);
}
