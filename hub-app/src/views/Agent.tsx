import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useHub } from '../lib/context';
import { askAgent, AgentUnavailableError } from '../lib/agent';
import { AGENT_PROMPT_KEY } from '../lib/ask';

interface Msg { id: number; role: 'me' | 'agent' | 'error'; text: string }
type Status = 'ready' | 'thinking' | 'unavailable';

// Minimal, safe rendering of agent text: paragraphs, bullet lines and **bold**. No HTML is injected.
function Rich({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  const inline = (s: string) => s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : p));
  return (
    <>
      {blocks.map((b, i) => {
        const lines = b.split('\n');
        if (lines.length >= 2 && lines.every((l) => /^\s*\|.*\|\s*$/.test(l))) {
          const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
          const rows = lines.filter((l) => !/^\s*\|[\s:|-]+\|\s*$/.test(l)).map(cells);
          return (
            <div key={i} className="msg-table"><table>
              <thead><tr>{rows[0].map((c, j) => <th key={j}>{inline(c)}</th>)}</tr></thead>
              <tbody>{rows.slice(1).map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j}>{inline(c)}</td>)}</tr>)}</tbody>
            </table></div>
          );
        }
        if (lines.every((l) => /^\s*([-*•]|\d+\.)\s+/.test(l))) {
          return <ul key={i}>{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*([-*•]|\d+\.)\s+/, ''))}</li>)}</ul>;
        }
        return <p key={i}>{lines.map((l, j) => <span key={j}>{inline(l)}{j < lines.length - 1 ? <br /> : null}</span>)}</p>;
      })}
    </>
  );
}

// Replies take 10 to 60 seconds, so show what stage it's probably at and how long it's been.
function Thinking() {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const stage = secs < 6 ? 'Reading your hub…' : secs < 20 ? 'Thinking…' : 'Writing the answer…';
  return (
    <div className="msg agent thinking" role="status" aria-live="polite">
      <span className="dots" aria-hidden="true"><i /><i /><i /></span>
      <span className="stage">{stage}</span>
      <span className="secs">{secs}s</span>
    </div>
  );
}

export function Agent() {
  const { data, me } = useHub();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState<Status>('ready');
  const [detail, setDetail] = useState('');
  const conv = useRef<string | undefined>(undefined);
  const seq = useRef(0);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { end.current?.scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, [msgs, status]);

  // Suggest prepping for the person you most recently met, so the prompt is concrete.
  const prepFor = useMemo(() => {
    const p = data?.people.filter((x) => !x.isMe && x.lastInteraction).sort((a, b) => (b.lastInteraction ?? '').localeCompare(a.lastInteraction ?? ''))[0];
    return p?.name;
  }, [data]);
  const prompts = [
    'What can I close?',
    'Plan my week',
    prepFor ? `Prep me for my next meeting with ${prepFor}` : 'Prep me for my next meeting',
    'What questions have gone quiet?',
    'Summarise what changed on my projects this month',
  ];

  const push = (role: Msg['role'], text: string) => setMsgs((m) => [...m, { id: ++seq.current, role, text }]);

  async function send(text: string) {
    const t = text.trim();
    if (!t || status === 'thinking') return;
    push('me', t);
    setDraft('');
    setStatus('thinking');
    try {
      const r = await askAgent(t, conv.current);
      conv.current = r.conversationId;
      if (r.text.length) r.text.forEach((x) => push('agent', x));
      else push('agent', 'The agent finished without a reply. Try rephrasing the question.');
      setStatus('ready');
    } catch (e) {
      if (e instanceof AgentUnavailableError) {
        setDetail(e.message);
        setStatus('unavailable');
      } else {
        push('error', `Something went wrong: ${String((e as Error)?.message ?? e)}`);
        setStatus('ready');
      }
    }
    input.current?.focus();
  }

  // A question queued from another screen (Brain's "Ask Hub Brain") sends once on arrival.
  const queued = useRef(false);
  useEffect(() => {
    if (queued.current) return;
    queued.current = true;
    let p: string | null = null;
    try { p = sessionStorage.getItem(AGENT_PROMPT_KEY); sessionStorage.removeItem(AGENT_PROMPT_KEY); } catch { /* ignore */ }
    if (p) void send(p);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reset = () => { conv.current = undefined; setMsgs([]); setStatus('ready'); setDetail(''); };
  const first = me?.name.split(' ')[0];

  let body: ReactNode;
  if (!msgs.length && status !== 'unavailable') {
    body = (
      <div className="agent-empty">
        <h3>{first ? `Hi ${first}.` : 'Hi.'} Ask Hub Brain about your work.</h3>
        <p>It reads your projects, tasks, questions, insights, people and recordings. Answers can take up to a minute.</p>
        <div className="agent-prompts">
          {prompts.map((p) => <button key={p} className="prompt-chip" onClick={() => send(p)}>{p}</button>)}
        </div>
      </div>
    );
  } else {
    body = (
      <div className="agent-log" role="log" aria-live="polite">
        {msgs.map((m) => (
          <div key={m.id} className={`msg ${m.role}`}>
            {m.role === 'me' ? <p>{m.text}</p> : <Rich text={m.text} />}
          </div>
        ))}
        {status === 'thinking' ? <Thinking /> : null}
        <div ref={end} />
      </div>
    );
  }

  return (
    <div className="agent">
      {status === 'unavailable' ? (
        <div className="banner agent-banner" role="alert">
          <b>Hub Brain isn't available yet.</b> The agent hasn't been published, or a tenant data policy is blocking the Copilot Studio connector.
          Once it's published and allowed, this chat will work without any change to the app.
          {detail ? <details><summary>Details</summary><code>{detail}</code></details> : null}
          <div style={{ marginTop: 8 }}><button className="btn" onClick={() => setStatus('ready')}>Try again</button></div>
        </div>
      ) : null}
      <div className="agent-card">
        <div className="agent-head">
          <span className="agent-dot" data-state={status} aria-hidden="true" />
          <b>Hub Brain</b>
          <span className="muted">{status === 'unavailable' ? 'unavailable' : status === 'thinking' ? 'thinking…' : 'Copilot Studio agent'}</span>
          {msgs.length ? <button className="ghost-btn" style={{ marginLeft: 'auto' }} onClick={reset}>New conversation</button> : null}
        </div>
        {body}
        {msgs.length && status !== 'thinking' ? (
          <div className="agent-prompts inline">{prompts.slice(0, 3).map((p) => <button key={p} className="prompt-chip" onClick={() => send(p)}>{p}</button>)}</div>
        ) : null}
        <form className="agent-input" onSubmit={(e) => { e.preventDefault(); send(draft); }}>
          <textarea ref={input} value={draft} onChange={(e) => setDraft(e.target.value)} rows={1} placeholder="Ask Hub Brain…" aria-label="Message Hub Brain"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(draft); } }} />
          <button className="btn primary" type="submit" disabled={!draft.trim() || status === 'thinking'}>Send</button>
        </form>
      </div>
    </div>
  );
}
