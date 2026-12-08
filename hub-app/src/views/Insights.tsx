import { useMemo, useState } from 'react';
import { useHub } from '../lib/context';
import { href } from '../lib/route';
import { CONFIDENCES, type Insight } from '../lib/hub';
import { matches } from '../lib/format';
import { InsightCard } from '../components/InsightCard';

type Group = 'project' | 'theme' | 'none';
type Conf = 'all' | (typeof CONFIDENCES)[number];
const TOP_THEMES = 10;

function Section({ id, title, link, items, q, showProject, onTheme }: {
  id: string; title: string; link?: string; items: Insight[]; q: string; showProject: boolean; onTheme: (t: string) => void;
}) {
  const [n, setN] = useState(4);
  const [collapsed, setCollapsed] = useState(false);
  return (
    <section className="ins-section" aria-labelledby={`h-${id}`}>
      <header className="ins-section-head">
        <h3 id={`h-${id}`}>{link ? <a href={link}>{title}</a> : title}</h3>
        <span className="count">{items.length}</span>
        <button className="ghost-btn" onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed}>{collapsed ? 'Show' : 'Hide'}</button>
      </header>
      {collapsed ? null : (
        <>
          <div className="ins-list">{items.slice(0, n).map((i) => <InsightCard key={i.id} i={i} q={q} showProject={showProject} onTheme={onTheme} />)}</div>
          {items.length > n ? (
            <button className="more-btn" onClick={() => setN(n + 10)}>
              Show {Math.min(10, items.length - n)} more <span className="count">of {items.length - n}</span>
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}

export function Insights({ q }: { q: string }) {
  const { data, project } = useHub();
  const [theme, setTheme] = useState<string | null>(null);
  const [conf, setConf] = useState<Conf>('all');
  const [group, setGroup] = useState<Group>('project');
  const [showAllThemes, setShowAllThemes] = useState(false);

  const themes = useMemo(() => {
    const m = new Map<string, number>();
    data?.insights.forEach((i) => i.themes.forEach((t) => m.set(t, (m.get(t) ?? 0) + 1)));
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [data]);

  if (!data) return null;
  const list = data.insights
    .filter((i) => (!theme || i.themes.includes(theme)) && (conf === 'all' || i.confidence === conf) && matches(q, i.text, i.context, i.themes))
    .sort((a, b) => (b.sourceDate ?? '').localeCompare(a.sourceDate ?? ''));
  const filtered = !!theme || conf !== 'all';
  const clear = () => { setTheme(null); setConf('all'); };

  let sections: { id: string; title: string; link?: string; items: Insight[] }[] = [];
  if (group === 'project') {
    const m = new Map<string, Insight[]>();
    list.forEach((i) => { const k = i.projectId ?? ''; m.set(k, [...(m.get(k) ?? []), i]); });
    sections = [...m.entries()]
      .sort((a, b) => (a[0] === '' ? 1 : b[0] === '' ? -1 : b[1].length - a[1].length))
      .map(([k, items]) => {
        const p = project(k);
        return { id: k || 'none', title: p?.name ?? 'No project', link: p ? href({ view: 'project', id: p.id }) : undefined, items };
      });
  } else if (group === 'theme') {
    const m = new Map<string, Insight[]>();
    list.forEach((i) => (i.themes.length ? i.themes : ['No theme']).forEach((t) => {
      if (theme && t !== theme) return;
      m.set(t, [...(m.get(t) ?? []), i]);
    }));
    sections = [...m.entries()].sort((a, b) => b[1].length - a[1].length).map(([t, items]) => ({ id: 'th-' + t, title: t, items }));
  }

  const visibleThemes = showAllThemes ? themes : themes.slice(0, TOP_THEMES);
  const confCount = (c: Conf) => data.insights.filter((i) => (c === 'all' || i.confidence === c) && (!theme || i.themes.includes(theme))).length;

  return (
    <div className="ins-page">
      <div className="ins-toolbar">
        <div className="facet" role="group" aria-label="Theme">
          <span className="facet-label">Theme</span>
          <div className="facet-chips">
            <button className="facet-chip" aria-pressed={!theme} onClick={() => setTheme(null)}>All <span className="count">{data.insights.length}</span></button>
            {visibleThemes.map(([t, n]) => (
              <button key={t} className="facet-chip" aria-pressed={theme === t} onClick={() => setTheme(theme === t ? null : t)} title={t}>
                <span className="label">{t}</span> <span className="count">{n}</span>
              </button>
            ))}
            {themes.length > TOP_THEMES ? (
              <button className="ghost-btn" onClick={() => setShowAllThemes(!showAllThemes)}>
                {showAllThemes ? 'Fewer themes' : `${themes.length - TOP_THEMES} more themes`}
              </button>
            ) : null}
          </div>
        </div>
        <div className="ins-controls">
          <div className="segmented" role="radiogroup" aria-label="Project match confidence">
            {(['all', ...CONFIDENCES] as Conf[]).map((c) => (
              <button key={c} role="radio" aria-checked={conf === c} onClick={() => setConf(c)}>
                {c === 'all' ? 'Any match' : c} <span className="count">{confCount(c)}</span>
              </button>
            ))}
          </div>
          <div className="segmented" role="radiogroup" aria-label="Group by">
            {([['project', 'By project'], ['theme', 'By theme'], ['none', 'Timeline']] as [Group, string][]).map(([g, l]) => (
              <button key={g} role="radio" aria-checked={group === g} onClick={() => setGroup(g)}>{l}</button>
            ))}
          </div>
        </div>
        <div className="ins-summary" aria-live="polite">
          <span className="count">{list.length}</span> {list.length === 1 ? 'insight' : 'insights'}
          {theme ? <> in <b>{theme}</b></> : null}
          {filtered ? <button className="ghost-btn" onClick={clear}>Clear filters</button> : null}
        </div>
      </div>

      {!list.length ? (
        <div className="empty">
          No insights match{q ? ` "${q}"` : ''}.
          {filtered ? <div style={{ marginTop: 10 }}><button className="btn" onClick={clear}>Clear filters</button></div> : null}
        </div>
      ) : group === 'none' ? (
        <Section id="all" title="Most recent first" items={list} q={q} showProject onTheme={setTheme} />
      ) : (
        sections.map((s) => (
          <Section key={`${group}-${s.id}-${theme}-${conf}`} {...s} q={q} showProject={group !== 'project'} onTheme={setTheme} />
        ))
      )}
    </div>
  );
}
