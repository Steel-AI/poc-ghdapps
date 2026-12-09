import { useState, type ReactNode } from 'react';
import { href } from '../lib/route';
import { useHub } from '../lib/context';
import type { Insight } from '../lib/hub';
import { fmtDate } from '../lib/format';
import { EditText } from './Edit';

const CONF_LEVEL: Record<string, number> = { high: 3, medium: 2, low: 1 };

export function Highlight({ text, q }: { text: string; q?: string }) {
  const words = (q ?? '').toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return <>{text}</>;
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'ig');
  const parts: ReactNode[] = text.split(re).map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p));
  return <>{parts}</>;
}

export function ConfMeter({ c }: { c?: string }) {
  if (!c) return null;
  const n = CONF_LEVEL[c] ?? 0;
  return (
    <span className={`conf-meter conf-${c}`} title={`${c} confidence that this belongs to the project`} aria-label={`${c} match confidence`}>
      <span className="bars" aria-hidden="true">{[1, 2, 3].map((i) => <i key={i} data-on={i <= n} />)}</span>
      {c}
    </span>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button className="ghost-btn copy" aria-live="polite"
      onClick={async () => {
        try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1400); } catch { /* clipboard blocked */ }
      }}>
      {/* Both labels share one grid cell so the button never changes width. */}
      <span className="swap" data-active={!copied}>Copy</span>
      <span className="swap" data-active={copied}>Copied</span>
    </button>
  );
}

export function InsightCard({ i, q, showProject = true, onTheme }: { i: Insight; q?: string; showProject?: boolean; onTheme?: (t: string) => void }) {
  const { project, recording, edit } = useHub();
  const [open, setOpen] = useState(false);
  const p = project(i.projectId);
  const r = recording(i.sourceId);
  const long = i.context.length > 140;
  return (
    <article className="ins-card">
      <p className="ins-text"><EditText label="Insight" value={i.text} required multiline display={<Highlight text={i.text} q={q} />} onSave={(v) => edit('insight', i.id, { text: v })} /></p>
      {i.context ? (
        <p className={`ins-ctx ${open || !long ? '' : 'clamp2'}`}>
          <Highlight text={i.context} q={q} />
        </p>
      ) : null}
      <div className="ins-meta">
        {i.themes.map((t) => onTheme
          ? <button key={t} className="tag" onClick={() => onTheme(t)} title={`Filter by ${t}`}>{t}</button>
          : <span key={t} className="tag">{t}</span>)}
        {showProject && p ? <a className="proj-link" href={href({ view: 'project', id: p.id })}>{p.name}</a> : null}
        {showProject && !p ? <span className="muted">No project</span> : null}
        {p ? <ConfMeter c={i.confidence} /> : null}
        <EditText label="Themes" value={i.themes.join('; ')} placeholder="Add themes" className="themes-edit" display={<span className="muted">edit themes</span>}
          onSave={(v) => edit('insight', i.id, { themes: v.split(/[;,]/).map((x) => x.trim()).filter(Boolean) })} />
        <span className="spacer" />
        {r ? <a className="src-link" href={href({ view: 'recording', id: r.id })} title={r.title}>{fmtDate(i.sourceDate || r.date)}</a> : null}
        {long ? <button className="ghost-btn" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? 'Less' : 'More'}</button> : null}
        <CopyButton text={i.context ? `${i.text}\n${i.context}` : i.text} />
      </div>
    </article>
  );
}
