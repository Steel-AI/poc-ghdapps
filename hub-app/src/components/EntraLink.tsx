import { useEffect, useRef, useState } from 'react';
import { useHub } from '../lib/context';
import { searchDirectory } from '../lib/photos';
import type { DirectoryUser, Person } from '../lib/hub';
import { Avatar } from './Avatar';

export function EntraLink({ p }: { p: Person }) {
  const { linkEntra, confirmEntra, busy } = useHub();
  const [picking, setPicking] = useState(false);
  const linked = !!p.entraId;

  if (linked && !picking && p.entraMatch === 'linked (best guess)') {
    return (
      <div className="entra guess">
        <div className="guess-line">
          <span className="guess-mark" title="Linked automatically from meeting context">best guess</span>
          <span>Linked to <b>{p.upn || p.email}</b></span>
          <button className="btn good" disabled={busy.has(p.id)} onClick={() => confirmEntra(p)}>Confirm</button>
          <button className="btn" onClick={() => setPicking(true)}>Change</button>
          <button className="ghost-btn" disabled={busy.has(p.id)} onClick={() => linkEntra(p, null)}>Unlink</button>
        </div>
        {p.entraNote ? <div className="guess-why">{p.entraNote}</div> : null}
      </div>
    );
  }
  if (linked && !picking) {
    return (
      <div className="entra linked">
        <span className="chip closed">Linked to Entra{p.entraMatch === 'linked manually' ? ' (manual)' : ''}</span>
        <span className="muted">{p.upn || p.email}</span>
        <button className="ghost-btn" onClick={() => setPicking(true)}>Change</button>
        <button className="ghost-btn" disabled={busy.has(p.id)} onClick={() => linkEntra(p, null)}>Unlink</button>
      </div>
    );
  }
  return (
    <div className="entra unlinked card">
      <div className="card-head">
        <h4>{linked ? 'Change Entra profile' : 'Not linked to Entra'}</h4>
        {linked ? <button className="ghost-btn" onClick={() => setPicking(false)}>Cancel</button> : null}
      </div>
      {!linked ? (
        <div className="hint">
          {p.entraMatch === 'external' ? 'External contact. Link a guest account if one exists. ' : ''}
          {p.entraNote || 'Search the directory and choose the right person to show their photo and keep them linked.'}
        </div>
      ) : null}
      {picking || !linked ? <Picker initial={p.name} onPick={async (u) => { if (await linkEntra(p, u)) setPicking(false); }} saving={busy.has(p.id)} /> : null}
    </div>
  );
}

function Picker({ initial, onPick, saving }: { initial: string; onPick: (u: DirectoryUser) => void; saving: boolean }) {
  const [term, setTerm] = useState(initial);
  const [res, setRes] = useState<{ term: string; users: DirectoryUser[]; error?: string } | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    const t = term.trim();
    if (t.length < 2) return;
    const n = ++seq.current;
    const timer = setTimeout(() => {
      searchDirectory(t)
        .then((users) => { if (n === seq.current) setRes({ term: t, users }); })
        .catch((e) => { if (n === seq.current) setRes({ term: t, users: [], error: String((e as Error)?.message ?? e) }); });
    }, 300);
    return () => clearTimeout(timer);
  }, [term]);

  const loading = term.trim().length >= 2 && res?.term !== term.trim();
  return (
    <div className="picker">
      <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search by name or email" aria-label="Search the directory" />
      <div className="picker-results" aria-live="polite">
        {term.trim().length < 2 ? <div className="note">Type at least two characters.</div>
          : loading ? <div className="note">Searching…</div>
          : res?.error ? <div className="note">Search failed: {res.error}</div>
          : !res?.users.length ? <div className="note">No directory matches. Try the email address or a different spelling.</div>
          : res.users.map((u) => (
            <button key={u.id} className="picker-row" disabled={saving} onClick={() => onPick(u)}>
              <Avatar name={u.name} entraId={u.id} size="sm" />
              <span className="pr-main"><b>{u.name}</b><span className="muted">{[u.title, u.department].filter(Boolean).join(' · ')}</span></span>
              <span className="pr-mail muted">{u.mail || u.upn}</span>
            </button>
          ))}
      </div>
    </div>
  );
}
