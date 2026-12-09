import type { HubData, Project, Person, Question, Insight } from './hub';

const DAY = 86400000;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day = (s?: string) => (!s ? undefined : /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : (() => { const d = new Date(s); return isNaN(+d) ? undefined : iso(d); })());

export const WEEKS = 12;
// Webinars and drop-ins (hundreds of attendees) say nothing about who you actually work with.
export const BIG_MEETING = 40;
function bigMeetings(data: HubData) {
  const n = new Map<string, number>();
  data.attendance.forEach((a) => n.set(a.recordingId, (n.get(a.recordingId) ?? 0) + 1));
  return new Set([...n.entries()].filter(([, c]) => c > BIG_MEETING).map(([r]) => r));
}

/** Monday of the week containing d, as yyyy-mm-dd. */
function weekStart(d: Date) {
  const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x;
}

export interface Thread {
  project: Project;
  weeks: number[];          // activity per week, oldest first
  total: number;            // activity across the window
  recent: number;           // last 3 weeks
  last?: string;            // last activity date
  quiet: boolean;           // was active, nothing in the last 3 weeks
  open: number;             // open tasks
  people: number;           // distinct people in its meetings (window)
}

/** Per-project weekly activity: meetings, new and closed tasks, updates, insights. */
export function threads(data: HubData, now = new Date()): Thread[] {
  const start = weekStart(new Date(now.getTime() - (WEEKS - 1) * 7 * DAY));
  const idx = (s?: string) => {
    const d = day(s); if (!d) return -1;
    const w = Math.floor((new Date(d + 'T00:00:00').getTime() - start.getTime()) / (7 * DAY));
    return w >= 0 && w < WEEKS ? w : -1;
  };
  const m = new Map<string, { weeks: number[]; last?: string; open: number; people: Set<string> }>();
  const get = (pid?: string) => {
    if (!pid) return undefined;
    if (!m.has(pid)) m.set(pid, { weeks: Array(WEEKS).fill(0), open: 0, people: new Set() });
    return m.get(pid)!;
  };
  const bump = (pid: string | undefined, when: string | undefined, w = 1) => {
    const t = get(pid); if (!t) return;
    const d = day(when); if (d && (!t.last || d > t.last)) t.last = d;
    const i = idx(when); if (i >= 0) t.weeks[i] += w;
  };
  const big = bigMeetings(data);
  const recDate = new Map(data.recordings.map((r) => [r.id, r.date]));
  const attendees = new Map<string, string[]>();
  data.attendance.forEach((a) => attendees.set(a.recordingId, [...(attendees.get(a.recordingId) ?? []), a.personId]));
  data.links.forEach((l) => {
    const d = recDate.get(l.recordingId);
    bump(l.projectId, d, 3);
    if (idx(d) >= 0 && !big.has(l.recordingId)) attendees.get(l.recordingId)?.forEach((p) => get(l.projectId)!.people.add(p));
  });
  data.tasks.forEach((t) => {
    bump(t.projectId, t.sourceDate);
    if (t.status === 'done') bump(t.projectId, t.closedAt, 2); else { const x = get(t.projectId); if (x) x.open++; }
  });
  data.updates.forEach((u) => bump(u.projectId, u.date, 2));
  data.insights.forEach((i) => bump(i.projectId, i.sourceDate, 0.5));
  const out: Thread[] = [];
  data.projects.forEach((p) => {
    if (p.status === 'archived') return;
    const t = m.get(p.id); if (!t) return;
    const total = t.weeks.reduce((a, b) => a + b, 0);
    const recent = t.weeks.slice(-3).reduce((a, b) => a + b, 0);
    out.push({ project: p, weeks: t.weeks, total, recent, last: t.last, quiet: total > 0 && recent === 0, open: t.open, people: t.people.size });
  });
  // Momentum: recent activity counts double.
  return out.sort((a, b) => (b.recent * 2 + b.total) - (a.recent * 2 + a.total));
}

export interface Change { kind: 'opened' | 'closed' | 'insight' | 'update' | 'met'; text: string; to?: { view: 'project' | 'person' | 'recording'; id: string }; when: string }

/** Everything that changed in the last n days (Graphiti-style "valid from"). */
export function changes(data: HubData, days = 7, now = new Date()): { counts: Record<Change['kind'], number>; items: Change[] } {
  const from = iso(new Date(now.getTime() - days * DAY));
  const items: Change[] = [];
  data.tasks.forEach((t) => {
    if (t.sourceDate && t.sourceDate >= from) items.push({ kind: 'opened', text: t.text, when: t.sourceDate, to: t.projectId ? { view: 'project', id: t.projectId } : undefined });
    const c = day(t.closedAt);
    if (t.status === 'done' && c && c >= from) items.push({ kind: 'closed', text: t.text, when: c, to: t.projectId ? { view: 'project', id: t.projectId } : undefined });
  });
  data.insights.forEach((i) => { if (i.sourceDate && i.sourceDate >= from) items.push({ kind: 'insight', text: i.text, when: i.sourceDate, to: i.projectId ? { view: 'project', id: i.projectId } : undefined }); });
  data.updates.forEach((u) => { if (u.date && u.date >= from && u.projectId) items.push({ kind: 'update', text: u.text, when: u.date, to: { view: 'project', id: u.projectId } }); });
  // First meeting with someone falls inside the window.
  const recDate = new Map(data.recordings.map((r) => [r.id, r.date ?? '']));
  const big = bigMeetings(data);
  const first = new Map<string, string>();
  data.attendance.forEach((a) => { if (big.has(a.recordingId)) return; const d = recDate.get(a.recordingId) ?? ''; if (d && (!first.has(a.personId) || d < first.get(a.personId)!)) first.set(a.personId, d); });
  data.people.forEach((p) => { const d = first.get(p.id); if (!p.isMe && d && d >= from) items.push({ kind: 'met', text: p.name, when: d, to: { view: 'person', id: p.id } }); });
  const counts = { opened: 0, closed: 0, insight: 0, update: 0, met: 0 } as Record<Change['kind'], number>;
  items.forEach((x) => counts[x.kind]++);
  items.sort((a, b) => b.when.localeCompare(a.when));
  return { counts, items };
}

export type Connection =
  | { kind: 'person-project'; person: Person; project: Project; meetings: number }
  | { kind: 'project-project'; a: Project; b: Project; themes: string[] }
  | { kind: 'question-insight'; question: Question; insight: Insight; words: string[] };

const STOP = new Set(('the and for with that this from what when where which will would should could have has had are was were been being into about their there they them then than also just more most some such only over under after before between does did doing how who why our out not can all any its it\'s your you we us new use using used need needs make made get got via per one two may might each other own same very much many well like want wants going work working team teams ghd steel').split(' '));
const words = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter((w) => w.length > 3 && !STOP.has(w)));

/** Links nobody has made explicit yet (Reor-style related items, from co-occurrence instead of embeddings). */
export function connections(data: HubData, limit = 6): Connection[] {
  const out: Connection[] = [];
  const projects = new Map(data.projects.filter((p) => p.status !== 'archived').map((p) => [p.id, p]));
  // 1. People who keep turning up in a project's meetings but have no role, task or commitment on it.
  const recProjects = new Map<string, string[]>();
  data.links.forEach((l) => recProjects.set(l.recordingId, [...(recProjects.get(l.recordingId) ?? []), l.projectId]));
  const big = bigMeetings(data);
  const pp = new Map<string, number>();
  data.attendance.filter((a) => !big.has(a.recordingId)).forEach((a) => (recProjects.get(a.recordingId) ?? []).forEach((pid) => { const k = a.personId + '|' + pid; pp.set(k, (pp.get(k) ?? 0) + 1); }));
  const tied = new Set<string>();
  data.members.forEach((m) => tied.add(m.personId + '|' + m.projectId));
  data.tasks.forEach((t) => tied.add(t.ownerPersonId + '|' + t.projectId));
  data.commitments.forEach((c) => tied.add(c.personId + '|' + c.projectId));
  const people = new Map(data.people.map((p) => [p.id, p]));
  const seenPerson = new Set<string>();
  [...pp.entries()].filter(([k, n]) => n >= 4 && !tied.has(k)).sort((a, b) => b[1] - a[1]).forEach(([k, n]) => {
    const [pid, prj] = k.split('|'); const person = people.get(pid); const project = projects.get(prj);
    if (!person || !project || person.isMe || seenPerson.has(pid) || seenPerson.size >= 2) return;
    seenPerson.add(pid); out.push({ kind: 'person-project', person, project, meetings: n });
  });
  // 2. Projects that share themes but have never been discussed in the same meeting.
  const themes = new Map<string, Map<string, number>>();
  data.insights.forEach((i) => { if (!i.projectId) return; const m = themes.get(i.projectId) ?? new Map(); i.themes.forEach((t) => m.set(t, (m.get(t) ?? 0) + 1)); themes.set(i.projectId, m); });
  const together = new Set<string>();
  recProjects.forEach((ps) => ps.forEach((a) => ps.forEach((b) => { if (a < b) together.add(a + '|' + b); })));
  const ids = [...themes.keys()].filter((id) => projects.has(id));
  const pairs: { a: string; b: string; shared: string[]; score: number }[] = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const [a, b] = ids[i] < ids[j] ? [ids[i], ids[j]] : [ids[j], ids[i]];
    if (together.has(a + '|' + b)) continue;
    const ta = themes.get(a)!, tb = themes.get(b)!;
    const shared = [...ta.keys()].filter((t) => tb.has(t) && ta.get(t)! >= 2 && tb.get(t)! >= 2);
    if (shared.length >= 2) pairs.push({ a, b, shared, score: shared.reduce((s, t) => s + Math.min(ta.get(t)!, tb.get(t)!), 0) });
  }
  pairs.sort((x, y) => y.score - x.score).slice(0, 2).forEach((p) => out.push({ kind: 'project-project', a: projects.get(p.a)!, b: projects.get(p.b)!, themes: p.shared.slice(0, 3) }));
  // 3. Open questions that a later insight may already answer (rare shared words, via an inverted index).
  const df = new Map<string, number>();
  const iw = data.insights.map((i) => { const w = words(i.text + ' ' + i.context); w.forEach((x) => df.set(x, (df.get(x) ?? 0) + 1)); return w; });
  const index = new Map<string, number[]>();
  iw.forEach((ws, k) => ws.forEach((w) => { if ((df.get(w) ?? 0) <= 25) { const l = index.get(w) ?? []; l.push(k); index.set(w, l); } }));
  const cands: { q: Question; i: Insight; shared: string[]; score: number }[] = [];
  data.questions.forEach((q) => {
    if (q.status !== 'open') return;
    const qw = [...words(q.text)];
    const hits = new Map<number, string[]>();
    qw.forEach((w) => index.get(w)?.forEach((k) => hits.set(k, [...(hits.get(k) ?? []), w])));
    hits.forEach((ws, k) => {
      const ins = data.insights[k];
      if (ws.length >= 3 && (ins.sourceDate ?? '') >= (q.sourceDate ?? '')) cands.push({ q, i: ins, shared: ws, score: ws.reduce((s, w) => s + 1 / (df.get(w) ?? 1), 0) });
    });
  });
  const usedQ = new Set<string>();
  cands.sort((a, b) => b.score - a.score).forEach((c) => {
    if (usedQ.has(c.q.id) || usedQ.size >= 2) return;
    usedQ.add(c.q.id); out.push({ kind: 'question-insight', question: c.q, insight: c.i, words: c.shared.slice(0, 4) });
  });
  return out.slice(0, limit);
}

export interface Health { key: 'collect' | 'organise' | 'evolve' | 'use' | 'govern'; label: string; value: number; sub: string; tone: 'good' | 'warn' | 'bad'; to: string }

/** The awesome-second-brain lifecycle as five quick gauges. */
export function health(data: HubData, ts: Thread[], now = new Date()): Health[] {
  const wk = iso(new Date(now.getTime() - 7 * DAY)), wk2 = iso(new Date(now.getTime() - 14 * DAY));
  const recNow = data.recordings.filter((r) => (r.date ?? '') >= wk).length;
  const recPrev = data.recordings.filter((r) => (r.date ?? '') >= wk2 && (r.date ?? '') < wk).length;
  const inbox = data.tasks.filter((t) => t.status === 'open' && !t.projectId).length + data.questions.filter((q) => q.status === 'open' && !q.projectId).length;
  const quiet = ts.filter((t) => t.quiet).length;
  const today = iso(now);
  const owe = data.commitments.filter((c) => c.status === 'open' && c.direction === 'i owe them');
  const overdue = owe.filter((c) => c.due && c.due < today).length;
  const review = data.people.filter((p) => !p.isMe && (!p.entraId || p.entraMatch === 'linked (best guess)')).length;
  return [
    { key: 'collect', label: 'Collect', value: recNow, sub: `recordings this week · ${recPrev} the week before`, tone: recNow ? 'good' : 'warn', to: '#/recordings' },
    { key: 'organise', label: 'Organise', value: inbox, sub: 'open items with no project', tone: inbox > 40 ? 'bad' : inbox > 10 ? 'warn' : 'good', to: '#/tasks' },
    { key: 'evolve', label: 'Evolve', value: quiet, sub: 'threads gone quiet for 3 weeks', tone: quiet > 4 ? 'warn' : 'good', to: '#/projects' },
    { key: 'use', label: 'Use', value: owe.length, sub: `commitments you owe · ${overdue} overdue`, tone: overdue > 5 ? 'bad' : overdue ? 'warn' : 'good', to: '#/people' },
    { key: 'govern', label: 'Govern', value: review, sub: 'people to link or confirm', tone: review > 30 ? 'warn' : 'good', to: '#/people' },
  ];
}
