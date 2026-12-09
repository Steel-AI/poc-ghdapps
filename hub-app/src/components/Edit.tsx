import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

type Status = 'idle' | 'saving' | 'saved' | 'error';

function useSaveStatus() {
  const [status, setStatus] = useState<Status>('idle');
  useEffect(() => {
    if (status !== 'saved' && status !== 'error') return;
    const t = setTimeout(() => setStatus('idle'), status === 'saved' ? 1400 : 5000);
    return () => clearTimeout(t);
  }, [status]);
  const run = async (save: () => Promise<boolean>) => {
    setStatus('saving');
    const ok = await save();
    setStatus(ok ? 'saved' : 'error');
    return ok;
  };
  return { status, run };
}

// All three labels share one grid cell, so the slot never changes width and nothing beside it moves.
export function SaveState({ status }: { status: Status }) {
  return (
    <span className="save-state" data-status={status} role="status" aria-live="polite">
      <span data-on={status === 'saving'}>Saving…</span>
      <span data-on={status === 'saved'}>Saved</span>
      <span data-on={status === 'error'}>Couldn't save</span>
    </span>
  );
}

const PENCIL = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z" /></svg>;

/** Click-to-edit text. Enter saves (Ctrl+Enter in multi-line), blur saves, Esc cancels. */
export function EditText({ value, onSave, multiline = false, placeholder = 'Add…', label, className = '', display, required = false }: {
  value: string; onSave: (v: string) => Promise<boolean>; multiline?: boolean; placeholder?: string; label: string;
  className?: string; display?: ReactNode; required?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const { status, run } = useSaveStatus();
  const ref = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  const editId = useId();
  const cancelled = useRef(false);

  useEffect(() => {
    if (!editing) return;
    const el = ref.current;
    el?.focus();
    el?.setSelectionRange(el.value.length, el.value.length);
  }, [editing]);

  const start = () => { setDraft(value); cancelled.current = false; setEditing(true); };
  const commit = async () => {
    if (cancelled.current) return;
    setEditing(false);
    const v = draft.trim();
    if (v === value.trim() || (required && !v)) return;
    await run(() => onSave(v));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); cancelled.current = true; setEditing(false); }
    else if (e.key === 'Enter' && (!multiline || e.ctrlKey || e.metaKey)) { e.preventDefault(); ref.current?.blur(); }
  };

  if (editing) {
    return multiline
      ? <textarea ref={ref} id={editId} className={`inline-input multi ${className}`} value={draft} aria-label={label} rows={Math.min(12, Math.max(3, draft.split('\n').length + 1))}
          onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={onKey} placeholder={placeholder} />
      : <input ref={ref} id={editId} className={`inline-input ${className}`} value={draft} aria-label={label} autoComplete="off"
          onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={onKey} placeholder={placeholder} />;
  }
  return (
    <span className={`editable ${className} ${value ? '' : 'is-empty'}`}>
      <span role="button" tabIndex={0} className="editable-value" title={`Edit ${label.toLowerCase()}`} aria-label={`${label}: ${value || 'empty'}. Edit`}
        onClick={start} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); start(); } }}>
        {value ? (display ?? value) : <span className="placeholder">{placeholder}</span>}
        <span className="pencil">{PENCIL}</span>
      </span>
      <SaveState status={status} />
    </span>
  );
}

/** A compact select that saves as soon as the value changes. */
export function EditSelect({ value, options, onSave, label }: {
  value: string; options: { v: string; l: string }[]; onSave: (v: string) => Promise<boolean>; label: string;
}) {
  const { status, run } = useSaveStatus();
  return (
    <label className="edit-field">
      <span>{label}</span>
      <select value={value} onChange={(e) => { const v = e.target.value; if (v !== value) run(() => onSave(v)); }}>
        {options.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
      </select>
      <SaveState status={status} />
    </label>
  );
}

export function EditDate({ value, onSave, label }: { value?: string; onSave: (v: string) => Promise<boolean>; label: string }) {
  const { status, run } = useSaveStatus();
  const [draft, setDraft] = useState(value ?? '');
  const [seen, setSeen] = useState(value);
  if (seen !== value) { setSeen(value); setDraft(value ?? ''); }
  const commit = () => { if (draft !== (value ?? '')) run(() => onSave(draft)); };
  return (
    <label className="edit-field">
      <span>{label}</span>
      <input type="date" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setDraft(value ?? ''); }} />
      {draft ? <button type="button" className="ghost-btn" onClick={() => { setDraft(''); run(() => onSave('')); }}>Clear</button> : null}
      <SaveState status={status} />
    </label>
  );
}
