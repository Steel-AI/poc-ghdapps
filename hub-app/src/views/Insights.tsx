import { useState } from 'react';
import { useHub } from '../lib/context';
import { href } from '../lib/route';
import { CONFIDENCES } from '../lib/hub';
import { InsightRow, Seg, Limited } from '../components/bits';
import { matches } from '../lib/format';

type Conf = 'all' | (typeof CONFIDENCES)[number];

export function Insights({ q }: { q: string }) {
  const { data, project } = useHub();
  const [theme, setTheme] = useState('all');
  const [conf, setConf] = useState<Conf>('all');
  const [group, setGroup] = useState(true);
  if (!data) return null;

  const themeCounts = new Map<string, number>();
  data.insights.forEach((i) => i.themes.forEach((t) => themeCounts.set(t, (themeCounts.get(t) ?? 0) + 1)));
  const themes = [...themeCounts.entries()].sort((a, b) => b[1] - a[1]);

  const list = data.insights
    .filter((i) => (theme === 'all' || i.themes.includes(theme)) && (conf === 'all' || i.confidence === conf) && matches(q, i.text, i.context, i.themes))
    .sort((a, b) => (b.sourceDate ?? '').localeCompare(a.sourceDate ?? ''));

  const groups = new Map<string, typeof list>();
  list.forEach((i) => { const k = i.projectId ?? ''; groups.set(k, [...(groups.get(k) ?? []), i]); });
  const ordered = [...groups.entries()].sort((a, b) => (a[0] === '' ? 1 : b[0] === '' ? -1 : b[1].length - a[1].length));

  return (
    <>
      <div className="filters">
        <label>Theme
          <select value={theme} onChange={(e) => setTheme(e.target.value)}>
            <option value="all">All themes ({data.insights.length})</option>
            {themes.map(([t, n]) => <option key={t} value={t}>{t} ({n})</option>)}
          </select>
        </label>
        <label><input type="checkbox" checked={group} onChange={(e) => setGroup(e.target.checked)} /> Group by project</label>
        <span className="note" style={{ padding: 0 }}>{list.length} shown</span>
      </div>
      <Seg label="Match confidence" value={conf} onChange={setConf} options={[
        { v: 'all', l: 'Any' },
        ...CONFIDENCES.map((c) => ({ v: c as Conf, l: c[0].toUpperCase() + c.slice(1), k: data.insights.filter((i) => i.confidence === c).length })),
      ]} />
      {!group
        ? <Limited items={list} render={(i) => <InsightRow key={i.id} i={i} />} empty="No insights match." />
        : !list.length ? <div className="empty">No insights match.</div>
        : ordered.map(([pid, items]) => {
          const p = project(pid);
          return (
            <section key={pid || 'inbox'}>
              <div className="group-head">
                {p ? <a href={href({ view: 'project', id: p.id })} className="linklike" style={{ textDecoration: 'none' }}>{p.name}</a> : <span>No project</span>}
                <span className="k">{items.length}</span>
              </div>
              <Limited items={items} step={5} render={(i) => <InsightRow key={i.id} i={i} showProject={false} />} />
            </section>
          );
        })}
    </>
  );
}

