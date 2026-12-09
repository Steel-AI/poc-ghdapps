import { useEffect, useMemo, useState } from 'react';
import { useHub } from '../lib/context';
import { href } from '../lib/route';
import { recentFiles, searchDrive, type DriveFile } from '../lib/onedrive';
import type { FileLink, PinTarget, Project } from '../lib/hub';
import { fmtDate } from '../lib/format';

const EXT: Record<string, string> = { docx: 'W', doc: 'W', xlsx: 'X', xls: 'X', csv: 'X', pptx: 'P', ppt: 'P', pdf: 'PDF', md: 'MD', txt: 'TXT', html: 'WEB', json: '{}' };
export function FileGlyph({ name }: { name: string }) {
  const ext = (name.split('.').pop() ?? '').toLowerCase();
  const g = EXT[ext] ?? (name.includes('.') ? ext.slice(0, 3).toUpperCase() : '▢');
  return <span className={`file-glyph ext-${EXT[ext] ? ext.replace(/x$/, '') : 'other'}`} aria-hidden="true">{g}</span>;
}

function folderOf(path: string) {
  const parts = path.split('/').filter(Boolean);
  return parts.length > 1 ? parts.slice(-3, -1).join(' / ') : 'OneDrive';
}

function PinMenu({ file, suggested, onDone }: { file: DriveFile; suggested?: PinTarget; onDone?: () => void }) {
  const { data, pin, busy } = useHub();
  const [to, setTo] = useState(suggested ? `${suggested.kind}:${suggested.id}` : '');
  if (!data) return null;
  const projects = data.projects.filter((p) => p.status !== 'archived').sort((a, b) => a.name.localeCompare(b.name));
  const people = data.people.filter((p) => !p.isMe).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <span className="pin-menu">
      <select value={to} onChange={(e) => setTo(e.target.value)} aria-label={`Pin ${file.name} to`}>
        <option value="">Pin to…</option>
        <optgroup label="Projects">{projects.map((p) => <option key={p.id} value={`project:${p.id}`}>{p.name}</option>)}</optgroup>
        <optgroup label="People">{people.map((p) => <option key={p.id} value={`person:${p.id}`}>{p.name}</option>)}</optgroup>
      </select>
      <button className="btn" disabled={!to || busy.has('pin:' + file.itemId)} onClick={async () => {
        const [kind, id] = to.split(':') as [PinTarget['kind'], string];
        if (await pin({ name: file.name, itemId: file.itemId, path: file.path, webUrl: file.webUrl, modified: file.modified }, { kind, id }, !!suggested)) onDone?.();
      }}>Pin</button>
    </span>
  );
}

function FileRow({ f, children }: { f: DriveFile | FileLink; children?: React.ReactNode }) {
  const modified = 'modified' in f ? f.modified : undefined;
  return (
    <div className="file-row">
      <FileGlyph name={f.name} />
      <div className="file-main">
        {f.webUrl ? <a href={f.webUrl} target="_blank" rel="noreferrer noopener" className="file-name">{f.name}</a> : <span className="file-name">{f.name}</span>}
        <div className="file-meta">{folderOf(f.path)}{modified ? <> · {fmtDate(modified)}</> : null}</div>
      </div>
      {children ? <div className="file-actions">{children}</div> : null}
    </div>
  );
}

/** Files pinned to one project or person, for detail pages. */
export function PinnedFiles({ projectId, personId }: { projectId?: string; personId?: string }) {
  const { data, unpin, busy } = useHub();
  const pins = (data?.fileLinks ?? []).filter((l) => (projectId && l.projectId === projectId) || (personId && l.personId === personId));
  if (!pins.length) return <div className="note">No files pinned yet. Pin from Brain → Files.</div>;
  return (
    <div className="file-list">
      {pins.map((l) => <FileRow key={l.id} f={l}><button className="ghost-btn" disabled={busy.has(l.id)} onClick={() => unpin(l.id)}>Unpin</button></FileRow>)}
    </div>
  );
}

type State<T> = { status: 'idle' | 'loading' | 'ready' | 'error'; items: T; error?: string };

export function FilesPanel({ threads }: { threads: Project[] }) {
  const { data, project, person, unpin, busy } = useHub();
  const [recent, setRecent] = useState<State<DriveFile[]>>({ status: 'loading', items: [] });
  const [q, setQ] = useState('');
  const [found, setFound] = useState<State<DriveFile[]>>({ status: 'idle', items: [] });
  const [sugg, setSugg] = useState<State<{ file: DriveFile; project: Project }[]>>({ status: 'idle', items: [] });

  useEffect(() => {
    let live = true;
    recentFiles(8).then((items) => live && setRecent({ status: 'ready', items })).catch((e) => live && setRecent({ status: 'error', items: [], error: String(e?.message ?? e) }));
    return () => { live = false; };
  }, []);

  const pinnedIds = useMemo(() => new Set((data?.fileLinks ?? []).map((l) => l.itemId)), [data]);
  const pins = data?.fileLinks ?? [];

  const runSearch = async () => {
    const t = q.trim(); if (t.length < 2) return;
    setFound({ status: 'loading', items: [] });
    try { setFound({ status: 'ready', items: (await searchDrive(t, 20)).filter((f) => !f.isFolder) }); }
    catch (e) { setFound({ status: 'error', items: [], error: String((e as Error)?.message ?? e) }); }
  };

  // Suggestions: one search per hot project, only when asked, so the drive is never crawled.
  const suggest = async () => {
    setSugg({ status: 'loading', items: [] });
    const out: { file: DriveFile; project: Project }[] = [];
    try {
      for (const p of threads.slice(0, 6)) {
        const key = p.name.replace(/\(.*?\)/g, '').split(/\s+/).filter((w) => w.length > 3).slice(0, 3).join(' ');
        if (!key) continue;
        const words = key.toLowerCase().split(' ');
        const hits = (await searchDrive(key, 15)).filter((f) => !pinnedIds.has(f.itemId) &&
          words.filter((w) => f.path.toLowerCase().includes(w)).length >= Math.min(2, words.length));
        hits.slice(0, 2).forEach((file) => out.push({ file, project: p }));
      }
      setSugg({ status: 'ready', items: out });
    } catch (e) { setSugg({ status: 'error', items: out, error: String((e as Error)?.message ?? e) }); }
  };

  const target = (l: FileLink) => {
    const p = project(l.projectId), pe = person(l.personId);
    return p ? <a className="chip proj link" href={href({ view: 'project', id: p.id })}>{p.name}</a>
      : pe ? <a className="chip person link" href={href({ view: 'person', id: pe.id })}>{pe.name}</a> : null;
  };

  return (
    <div className="files-panel">
      <form className="files-search" onSubmit={(e) => { e.preventDefault(); runSearch(); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your OneDrive…" aria-label="Search OneDrive" autoComplete="off" spellCheck={false} />
        <button className="btn" type="submit" disabled={q.trim().length < 2 || found.status === 'loading'}>Search</button>
      </form>
      {found.status !== 'idle' ? (
        <section>
          <div className="files-h">Results{found.status === 'ready' ? ` · ${found.items.length}` : ''}</div>
          {found.status === 'loading' ? <div className="note">Searching…</div>
            : found.status === 'error' ? <div className="note">Couldn't search OneDrive: {found.error}</div>
            : found.items.length ? <div className="file-list">{found.items.map((f) => <FileRow key={f.itemId} f={f}>{pinnedIds.has(f.itemId) ? <span className="chip closed">pinned</span> : <PinMenu file={f} />}</FileRow>)}</div>
            : <div className="note">No files match.</div>}
        </section>
      ) : null}

      <section>
        <div className="files-h">Pinned · {pins.length}</div>
        {pins.length ? (
          <div className="file-list">{pins.slice(0, 8).map((l) => (
            <FileRow key={l.id} f={l}>{target(l)}<button className="ghost-btn" disabled={busy.has(l.id)} onClick={() => unpin(l.id)} aria-label={`Unpin ${l.name}`}>Unpin</button></FileRow>
          ))}</div>
        ) : <div className="note">Pin a file to a project or person and it shows up on their page.</div>}
      </section>

      <section>
        <div className="files-h">Suggested links
          {sugg.status !== 'loading' ? <button className="ghost-btn" onClick={suggest}>{sugg.status === 'idle' ? 'Find files for my threads' : 'Look again'}</button> : null}
        </div>
        {sugg.status === 'idle' ? <div className="note">Matches file and folder names against your busiest projects. Nothing is linked until you confirm.</div>
          : sugg.status === 'loading' ? <div className="note">Looking through OneDrive…</div>
          : sugg.items.length ? <div className="file-list">{sugg.items.map(({ file, project: p }) => (
            <FileRow key={file.itemId + p.id} f={file}>
              <span className="sugg-for">for <b>{p.name}</b></span>
              <PinMenu file={file} suggested={{ kind: 'project', id: p.id }} onDone={() => setSugg((s) => ({ ...s, items: s.items.filter((x) => x.file.itemId !== file.itemId) }))} />
            </FileRow>
          ))}</div>
          : <div className="note">{sugg.error ? `Couldn't finish: ${sugg.error}` : 'No new matches.'}</div>}
      </section>

      <section>
        <div className="files-h">Recently changed</div>
        {recent.status === 'loading' ? <div className="file-list">{[0, 1, 2, 3].map((i) => <div key={i} className="file-row"><span className="sk-bar" style={{ width: 28, height: 28 }} /><div className="file-main"><div className="sk-bar" style={{ width: '60%' }} /><div className="sk-bar sm" style={{ width: '35%' }} /></div></div>)}</div>
          : recent.status === 'error' ? <div className="note">OneDrive isn't reachable: {recent.error}</div>
          : <div className="file-list">{recent.items.map((f) => <FileRow key={f.itemId} f={f}>{pinnedIds.has(f.itemId) ? <span className="chip closed">pinned</span> : <PinMenu file={f} />}</FileRow>)}</div>}
      </section>
    </div>
  );
}
