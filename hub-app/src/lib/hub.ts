import { Ghdai_hubprojectsService } from '../generated/services/Ghdai_hubprojectsService';
import { Ghdai_hubrecordingsService } from '../generated/services/Ghdai_hubrecordingsService';
import { Ghdai_hubprojectupdatesService } from '../generated/services/Ghdai_hubprojectupdatesService';
import { Ghdai_hubtasksService } from '../generated/services/Ghdai_hubtasksService';
import { Ghdai_hubquestionsService } from '../generated/services/Ghdai_hubquestionsService';
import { Ghdai_hubinsightsService } from '../generated/services/Ghdai_hubinsightsService';
import { Ghdai_hubrecording_hubprojectsetService } from '../generated/services/Ghdai_hubrecording_hubprojectsetService';
import { Ghdai_hubpersonsService } from '../generated/services/Ghdai_hubpersonsService';
import { Ghdai_hubtaskupdatesService } from '../generated/services/Ghdai_hubtaskupdatesService';
import { Ghdai_hubcommitmentsService } from '../generated/services/Ghdai_hubcommitmentsService';
import { Ghdai_hubprojectmembersService } from '../generated/services/Ghdai_hubprojectmembersService';
import { Ghdai_hubperson_hubrecordingsetService } from '../generated/services/Ghdai_hubperson_hubrecordingsetService';
import { Ghdai_hublinksService } from '../generated/services/Ghdai_hublinksService';
import type { IGetAllOptions } from '../generated/models/CommonModels';
import type { IOperationResult } from '@microsoft/power-apps/data';

// Choice values: the publisher option prefix is 22379, so every choice starts at 223790000.
const O = 223790000;
export const PROJECT_KINDS = ['admin', 'build', 'enablement', 'engagement', 'governance', 'learning', 'personal', 'programme'] as const;
export const PROJECT_STATUSES = ['active', 'suggested', 'archived'] as const;
export const RECORDING_KINDS = ['consultation', 'introduction', 'one-to-one', 'reasoning note', 'team meeting', 'vendor meeting', 'working session'] as const;
export const CONFIDENCES = ['high', 'medium', 'low'] as const;
const PRIORITIES = ['high', 'normal'] as const;
const TASK_STATUSES = ['open', 'done'] as const;
const Q_STATUSES = ['open', 'answered'] as const;
const ASSIGNED_BY = ['backfill', 'manual', 'run'] as const;
const ORIGINS = ['backfill', 'manual'] as const;
const CLOSED_BY = ['manual', 'transcript'] as const;
export const UPDATE_KINDS = ['comment', 'progress', 'closed evidence'] as const;
export const SOURCES = ['app', 'transcript automation', 'agent'] as const;
export const COMMITMENT_STATUSES = ['open', 'done', 'dropped'] as const;
export const DIRECTIONS = ['i owe them', 'they owe me'] as const;
export const ENTRA_MATCH = ['linked', 'linked manually', 'ambiguous', 'no match', 'external', 'needs review', 'linked (best guess)'] as const;

function label<T extends readonly string[]>(list: T, v: unknown): T[number] | undefined {
  return typeof v === 'number' ? list[v - O] : undefined;
}
function value(list: readonly string[], l: string): number {
  return O + list.indexOf(l);
}
const splitList = (s?: string) => (s ?? '').split(';').map((x) => x.trim()).filter(Boolean);

export type Related = { id: string; why?: string };
function parseRelated(s?: string): Related[] {
  if (!s) return [];
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v.filter((x) => x && typeof x.id === 'string') : [];
  } catch {
    return [];
  }
}

export interface Project {
  id: string; hubId: string; name: string; description: string;
  kind?: string; status: string; origin?: string; keywords: string[];
  lastActivity?: string; outOfScope: string; related: Related[];
}
export interface Recording {
  id: string; hubId: string; title: string; date?: string; durationMin?: number;
  kind?: string; participants: string[]; summary: string;
}
export interface ProjectUpdate {
  id: string; hubId: string; text: string; date?: string; projectId?: string; recordingId?: string;
}
export interface Task {
  id: string; hubId: string; text: string; owner: string; due?: string;
  priority: string; status: string; evidence: string;
  projectId?: string; projectBy?: string; confidence?: string;
  sourceId?: string; sourceDate?: string;
  closedAt?: string; closedByKind?: string; closedById?: string; closedByEvidence?: string;
  lastSeenId?: string; ownerPersonId?: string; related: Related[];
}
export interface Question {
  id: string; hubId: string; text: string; why: string; status: string; answer: string;
  projectId?: string; projectBy?: string; confidence?: string;
  sourceId?: string; sourceDate?: string;
}
export interface Insight {
  id: string; hubId: string; text: string; context: string; themes: string[];
  projectId?: string; projectBy?: string; confidence?: string;
  sourceId?: string; sourceDate?: string; related: Related[];
}
export interface Person {
  id: string; hubId: string; name: string; email: string; title: string; organisation: string;
  funFacts: string; notes: string; talkingPoints: string; aliases: string[]; lastInteraction?: string; isMe: boolean;
  entraId?: string; upn: string; entraMatch?: string; entraNote: string;
}
export interface TaskUpdate {
  id: string; text: string; occurredOn?: string; kind: string; source: string;
  taskId?: string; recordingId?: string; authorId?: string;
}
export interface Commitment {
  id: string; text: string; due?: string; status: string; direction: string; madeOn?: string; closedAt?: string;
  evidence: string; personId?: string; taskId?: string; projectId?: string; recordingId?: string;
}
export interface ProjectMember { id: string; name: string; role: string; personId?: string; projectId?: string }
export interface FileLink {
  id: string; name: string; itemId: string; path: string; webUrl: string; modified?: string;
  projectId?: string; personId?: string; taskId?: string; recordingId?: string;
}
export interface HubData {
  projects: Project[]; recordings: Recording[]; updates: ProjectUpdate[];
  tasks: Task[]; questions: Question[]; insights: Insight[];
  links: { recordingId: string; projectId: string }[];
  people: Person[]; taskUpdates: TaskUpdate[]; commitments: Commitment[]; members: ProjectMember[];
  attendance: { personId: string; recordingId: string }[];
  fileLinks: FileLink[];
}

async function fetchAll<T>(fn: (o: IGetAllOptions) => Promise<IOperationResult<T[]>>, options: IGetAllOptions): Promise<T[]> {
  const out: T[] = [];
  let skipToken: string | undefined;
  do {
    const r = await fn({ ...options, maxPageSize: 5000, skipToken });
    if (!r.success) throw r.error ?? new Error('Load failed');
    out.push(...(r.data ?? []));
    skipToken = r.skipToken;
  } while (skipToken);
  return out;
}

const ACTIVE = 'statecode eq 0';

export async function loadHub(): Promise<HubData> {
  const [p, r, u, t, q, i, l, pe, tu, cm, pm, at, fl] = await Promise.all([
    fetchAll((o) => Ghdai_hubprojectsService.getAll(o), {
      filter: ACTIVE,
      select: ['ghdai_hubprojectid', 'ghdai_hubid', 'ghdai_name', 'ghdai_description', 'ghdai_kind', 'ghdai_status', 'ghdai_origin', 'ghdai_keywords', 'ghdai_lastactivity', 'ghdai_outofscope', 'ghdai_relatedjson'],
    }),
    fetchAll((o) => Ghdai_hubrecordingsService.getAll(o), {
      filter: ACTIVE,
      select: ['ghdai_hubrecordingid', 'ghdai_hubid', 'ghdai_title', 'ghdai_date', 'ghdai_durationmin', 'ghdai_kind', 'ghdai_participants', 'ghdai_summary'],
    }),
    fetchAll((o) => Ghdai_hubprojectupdatesService.getAll(o), {
      filter: ACTIVE,
      select: ['ghdai_hubprojectupdateid', 'ghdai_hubid', 'ghdai_text', 'ghdai_date', '_ghdai_project_value', '_ghdai_recording_value'],
    }),
    fetchAll((o) => Ghdai_hubtasksService.getAll(o), {
      filter: ACTIVE,
      select: ['ghdai_hubtaskid', 'ghdai_hubid', 'ghdai_text', 'ghdai_owner', 'ghdai_due', 'ghdai_priority', 'ghdai_status', 'ghdai_evidence', '_ghdai_project_value', 'ghdai_projectby', 'ghdai_projectconfidence', '_ghdai_sourcerecording_value', 'ghdai_sourcedate', 'ghdai_closedat', 'ghdai_closedbykind', '_ghdai_closedbyrecording_value', 'ghdai_closedbyevidence', '_ghdai_lastseenrecording_value', '_ghdai_ownerperson_value', 'ghdai_relatedjson'],
    }),
    fetchAll((o) => Ghdai_hubquestionsService.getAll(o), {
      filter: ACTIVE,
      select: ['ghdai_hubquestionid', 'ghdai_hubid', 'ghdai_text', 'ghdai_why', 'ghdai_status', 'ghdai_answer', '_ghdai_project_value', 'ghdai_projectby', 'ghdai_projectconfidence', '_ghdai_sourcerecording_value', 'ghdai_sourcedate'],
    }),
    fetchAll((o) => Ghdai_hubinsightsService.getAll(o), {
      filter: ACTIVE,
      select: ['ghdai_hubinsightid', 'ghdai_hubid', 'ghdai_text', 'ghdai_context', 'ghdai_themes', '_ghdai_project_value', 'ghdai_projectby', 'ghdai_projectconfidence', '_ghdai_sourcerecording_value', 'ghdai_sourcedate', 'ghdai_relatedjson'],
    }),
    fetchAll((o) => Ghdai_hubrecording_hubprojectsetService.getAll(o), {
      select: ['ghdai_hubrecordingid', 'ghdai_hubprojectid'],
    }),
    fetchAll((o) => Ghdai_hubpersonsService.getAll(o), {
      filter: ACTIVE,
      select: ['ghdai_hubpersonid', 'ghdai_hubid', 'ghdai_name', 'ghdai_email', 'ghdai_title', 'ghdai_organisation', 'ghdai_funfacts', 'ghdai_notes', 'ghdai_talkingpoints', 'ghdai_aliases', 'ghdai_lastinteraction', 'ghdai_isme', 'ghdai_entraobjectid', 'ghdai_upn', 'ghdai_entramatch', 'ghdai_entramatchnote'],
    }),
    fetchAll((o) => Ghdai_hubtaskupdatesService.getAll(o), {
      filter: ACTIVE,
      select: ['ghdai_hubtaskupdateid', 'ghdai_text', 'ghdai_occurredon', 'ghdai_kind', 'ghdai_source', '_ghdai_task_value', '_ghdai_sourcerecording_value', '_ghdai_author_value', 'createdon'],
    }),
    fetchAll((o) => Ghdai_hubcommitmentsService.getAll(o), {
      filter: ACTIVE,
      select: ['ghdai_hubcommitmentid', 'ghdai_text', 'ghdai_due', 'ghdai_status', 'ghdai_direction', 'ghdai_madeon', 'ghdai_closedat', 'ghdai_evidence', '_ghdai_person_value', '_ghdai_task_value', '_ghdai_project_value', '_ghdai_sourcerecording_value'],
    }),
    fetchAll((o) => Ghdai_hubprojectmembersService.getAll(o), {
      filter: ACTIVE,
      select: ['ghdai_hubprojectmemberid', 'ghdai_name', 'ghdai_role', '_ghdai_person_value', '_ghdai_project_value'],
    }),
    fetchAll((o) => Ghdai_hubperson_hubrecordingsetService.getAll(o), {
      select: ['ghdai_hubpersonid', 'ghdai_hubrecordingid'],
    }),
    fetchAll((o) => Ghdai_hublinksService.getAll(o), {
      filter: ACTIVE,
      select: ['ghdai_hublinkid', 'ghdai_name', 'ghdai_itemid', 'ghdai_path', 'ghdai_weburl', 'ghdai_filemodified', '_ghdai_project_value', '_ghdai_person_value', '_ghdai_task_value', '_ghdai_recording_value'],
    }).catch(() => []),
  ]);

  return {
    projects: p.map((x) => ({
      id: x.ghdai_hubprojectid, hubId: x.ghdai_hubid ?? '', name: x.ghdai_name, description: x.ghdai_description ?? '',
      kind: label(PROJECT_KINDS, x.ghdai_kind), status: label(PROJECT_STATUSES, x.ghdai_status) ?? 'active',
      origin: label(ORIGINS, x.ghdai_origin), keywords: splitList(x.ghdai_keywords),
      lastActivity: x.ghdai_lastactivity, outOfScope: x.ghdai_outofscope ?? '', related: parseRelated(x.ghdai_relatedjson),
    })),
    recordings: r.map((x) => ({
      id: x.ghdai_hubrecordingid, hubId: x.ghdai_hubid ?? '', title: x.ghdai_title, date: x.ghdai_date,
      durationMin: x.ghdai_durationmin, kind: label(RECORDING_KINDS, x.ghdai_kind),
      participants: splitList(x.ghdai_participants), summary: x.ghdai_summary ?? '',
    })),
    updates: u.map((x) => ({
      id: x.ghdai_hubprojectupdateid, hubId: x.ghdai_hubid ?? '', text: x.ghdai_text, date: x.ghdai_date,
      projectId: x._ghdai_project_value, recordingId: x._ghdai_recording_value,
    })),
    tasks: t.map((x) => ({
      id: x.ghdai_hubtaskid, hubId: x.ghdai_hubid ?? '', text: x.ghdai_text, owner: x.ghdai_owner ?? '',
      due: x.ghdai_due, priority: label(PRIORITIES, x.ghdai_priority) ?? 'normal', status: label(TASK_STATUSES, x.ghdai_status) ?? 'open',
      evidence: x.ghdai_evidence ?? '', projectId: x._ghdai_project_value, projectBy: label(ASSIGNED_BY, x.ghdai_projectby),
      confidence: label(CONFIDENCES, x.ghdai_projectconfidence), sourceId: x._ghdai_sourcerecording_value,
      sourceDate: x.ghdai_sourcedate, closedAt: x.ghdai_closedat,
      closedByKind: label(CLOSED_BY, x.ghdai_closedbykind), closedById: x._ghdai_closedbyrecording_value,
      closedByEvidence: x.ghdai_closedbyevidence, lastSeenId: x._ghdai_lastseenrecording_value, ownerPersonId: x._ghdai_ownerperson_value, related: parseRelated(x.ghdai_relatedjson),
    })),
    questions: q.map((x) => ({
      id: x.ghdai_hubquestionid, hubId: x.ghdai_hubid ?? '', text: x.ghdai_text, why: x.ghdai_why ?? '',
      status: label(Q_STATUSES, x.ghdai_status) ?? 'open', answer: x.ghdai_answer ?? '',
      projectId: x._ghdai_project_value, projectBy: label(ASSIGNED_BY, x.ghdai_projectby),
      confidence: label(CONFIDENCES, x.ghdai_projectconfidence), sourceId: x._ghdai_sourcerecording_value,
      sourceDate: x.ghdai_sourcedate,
    })),
    insights: i.map((x) => ({
      id: x.ghdai_hubinsightid, hubId: x.ghdai_hubid ?? '', text: x.ghdai_text, context: x.ghdai_context ?? '',
      themes: splitList(x.ghdai_themes), projectId: x._ghdai_project_value, projectBy: label(ASSIGNED_BY, x.ghdai_projectby),
      confidence: label(CONFIDENCES, x.ghdai_projectconfidence), sourceId: x._ghdai_sourcerecording_value,
      sourceDate: x.ghdai_sourcedate, related: parseRelated(x.ghdai_relatedjson),
    })),
    links: l.map((x) => ({ recordingId: x.ghdai_hubrecordingid, projectId: x.ghdai_hubprojectid })),
    people: pe.map((x) => ({
      id: x.ghdai_hubpersonid, hubId: x.ghdai_hubid ?? '', name: x.ghdai_name, email: x.ghdai_email ?? '', title: x.ghdai_title ?? '',
      organisation: x.ghdai_organisation ?? '', funFacts: x.ghdai_funfacts ?? '', notes: x.ghdai_notes ?? '',
      talkingPoints: x.ghdai_talkingpoints ?? '', aliases: splitList(x.ghdai_aliases), lastInteraction: x.ghdai_lastinteraction,
      isMe: !!x.ghdai_isme, entraId: x.ghdai_entraobjectid || undefined, upn: x.ghdai_upn ?? '',
      entraMatch: label(ENTRA_MATCH, x.ghdai_entramatch), entraNote: x.ghdai_entramatchnote ?? '',
    })),
    taskUpdates: tu.map((x) => ({
      id: x.ghdai_hubtaskupdateid, text: x.ghdai_text, occurredOn: x.ghdai_occurredon ?? x.createdon,
      kind: label(UPDATE_KINDS, x.ghdai_kind) ?? 'comment', source: label(SOURCES, x.ghdai_source) ?? 'app',
      taskId: x._ghdai_task_value, recordingId: x._ghdai_sourcerecording_value, authorId: x._ghdai_author_value,
    })),
    commitments: cm.map((x) => ({
      id: x.ghdai_hubcommitmentid, text: x.ghdai_text, due: x.ghdai_due, status: label(COMMITMENT_STATUSES, x.ghdai_status) ?? 'open',
      direction: label(DIRECTIONS, x.ghdai_direction) ?? 'i owe them', madeOn: x.ghdai_madeon, closedAt: x.ghdai_closedat,
      evidence: x.ghdai_evidence ?? '', personId: x._ghdai_person_value, taskId: x._ghdai_task_value,
      projectId: x._ghdai_project_value, recordingId: x._ghdai_sourcerecording_value,
    })),
    members: pm.map((x) => ({ id: x.ghdai_hubprojectmemberid, name: x.ghdai_name, role: x.ghdai_role ?? '', personId: x._ghdai_person_value, projectId: x._ghdai_project_value })),
    attendance: at.map((x) => ({ personId: x.ghdai_hubpersonid, recordingId: x.ghdai_hubrecordingid })),
    fileLinks: fl.map((x) => ({
      id: x.ghdai_hublinkid, name: x.ghdai_name, itemId: x.ghdai_itemid ?? '', path: x.ghdai_path ?? '', webUrl: x.ghdai_weburl ?? '',
      modified: x.ghdai_filemodified, projectId: x._ghdai_project_value, personId: x._ghdai_person_value,
      taskId: x._ghdai_task_value, recordingId: x._ghdai_recording_value,
    })),
  };
}

function check<T>(r: IOperationResult<T>) {
  if (!r.success) throw r.error ?? new Error('Save failed');
}

// Clearing a column needs an explicit null, which the generated types don't allow, hence the casts.

export async function setProjectStatus(id: string, status: 'active' | 'archived') {
  check(await Ghdai_hubprojectsService.update(id, {
    ghdai_status: value(PROJECT_STATUSES, status),
    ghdai_hubupdated: new Date().toISOString(),
  } as never));
}

export async function setTaskDone(id: string, done: boolean): Promise<Partial<Task>> {
  const now = new Date().toISOString();
  const fields = done
    ? { ghdai_status: value(TASK_STATUSES, 'done'), ghdai_closedat: now, ghdai_closedbykind: value(CLOSED_BY, 'manual'), ghdai_closedbyevidence: null, ghdai_hubupdated: now }
    : { ghdai_status: value(TASK_STATUSES, 'open'), ghdai_closedat: null, ghdai_closedbykind: null, ghdai_closedbyevidence: null, ghdai_hubupdated: now };
  check(await Ghdai_hubtasksService.update(id, fields as never));
  return done
    ? { status: 'done', closedAt: now, closedByKind: 'manual', closedByEvidence: undefined, closedById: undefined }
    : { status: 'open', closedAt: undefined, closedByKind: undefined, closedByEvidence: undefined };
}

export async function answerQuestion(id: string, answer: string) {
  check(await Ghdai_hubquestionsService.update(id, { ghdai_answer: answer, ghdai_status: value(Q_STATUSES, 'answered') } as never));
}

export async function reopenQuestion(id: string) {
  check(await Ghdai_hubquestionsService.update(id, { ghdai_answer: null, ghdai_status: value(Q_STATUSES, 'open') } as never));
}

const newHubId = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
const bind = (set: string, id?: string) => (id ? `/${set}(${id})` : undefined);
function created<T>(r: IOperationResult<T>): T {
  check(r);
  return r.data;
}

export async function addTaskUpdate(taskId: string, text: string, kind: (typeof UPDATE_KINDS)[number], authorId?: string): Promise<TaskUpdate> {
  const now = new Date().toISOString();
  const rec = created(await Ghdai_hubtaskupdatesService.create({
    ghdai_hubid: newHubId('tu'), ghdai_text: text, ghdai_occurredon: now,
    ghdai_kind: value(UPDATE_KINDS, kind), ghdai_source: value(SOURCES, 'app'),
    'ghdai_task@odata.bind': bind('ghdai_hubtasks', taskId),
    ...(authorId ? { 'ghdai_author@odata.bind': bind('ghdai_hubpersons', authorId) } : {}),
  } as never));
  return { id: rec.ghdai_hubtaskupdateid, text, occurredOn: now, kind, source: 'app', taskId, authorId };
}

export interface NewTask { text: string; ownerPersonId?: string; ownerName: string; projectId?: string; priority: 'high' | 'normal'; due?: string }
export async function createTask(t: NewTask): Promise<Task> {
  const now = new Date().toISOString();
  const hubId = newHubId('t');
  const rec = created(await Ghdai_hubtasksService.create({
    ghdai_hubid: hubId, ghdai_text: t.text, ghdai_owner: t.ownerName, ghdai_due: t.due || undefined,
    ghdai_priority: value(PRIORITIES, t.priority), ghdai_status: value(TASK_STATUSES, 'open'),
    ghdai_projectby: value(ASSIGNED_BY, 'manual'), ghdai_hubcreated: now, ghdai_hubupdated: now,
    ...(t.projectId ? { 'ghdai_project@odata.bind': bind('ghdai_hubprojects', t.projectId) } : {}),
    ...(t.ownerPersonId ? { 'ghdai_ownerperson@odata.bind': bind('ghdai_hubpersons', t.ownerPersonId) } : {}),
  } as never));
  return {
    id: rec.ghdai_hubtaskid, hubId, text: t.text, owner: t.ownerName, due: t.due, priority: t.priority, status: 'open',
    evidence: '', projectId: t.projectId, projectBy: 'manual', ownerPersonId: t.ownerPersonId, related: [],
  };
}

export type PersonEdit = Partial<Pick<Person, 'funFacts' | 'talkingPoints' | 'notes' | 'title' | 'organisation' | 'email'>>;
export async function updatePerson(id: string, e: PersonEdit) {
  const map: Record<keyof PersonEdit, string> = {
    funFacts: 'ghdai_funfacts', talkingPoints: 'ghdai_talkingpoints', notes: 'ghdai_notes',
    title: 'ghdai_title', organisation: 'ghdai_organisation', email: 'ghdai_email',
  };
  const body: Record<string, string | null> = {};
  (Object.keys(e) as (keyof PersonEdit)[]).forEach((k) => { body[map[k]] = e[k]?.trim() || null; });
  check(await Ghdai_hubpersonsService.update(id, body as never));
}

export interface NewCommitment { text: string; personId: string; direction: (typeof DIRECTIONS)[number]; due?: string; projectId?: string; taskId?: string }
export async function createCommitment(c: NewCommitment): Promise<Commitment> {
  const today = new Date().toISOString().slice(0, 10);
  const rec = created(await Ghdai_hubcommitmentsService.create({
    ghdai_hubid: newHubId('c'), ghdai_text: c.text, ghdai_due: c.due || undefined, ghdai_madeon: today,
    ghdai_status: value(COMMITMENT_STATUSES, 'open'), ghdai_direction: value(DIRECTIONS, c.direction), ghdai_source: value(SOURCES, 'app'),
    'ghdai_person@odata.bind': bind('ghdai_hubpersons', c.personId),
    ...(c.projectId ? { 'ghdai_project@odata.bind': bind('ghdai_hubprojects', c.projectId) } : {}),
    ...(c.taskId ? { 'ghdai_task@odata.bind': bind('ghdai_hubtasks', c.taskId) } : {}),
  } as never));
  return { id: rec.ghdai_hubcommitmentid, text: c.text, due: c.due, status: 'open', direction: c.direction, madeOn: today, evidence: '', personId: c.personId, projectId: c.projectId, taskId: c.taskId };
}

export async function setCommitmentStatus(id: string, status: (typeof COMMITMENT_STATUSES)[number]): Promise<Partial<Commitment>> {
  const closedAt = status === 'open' ? null : new Date().toISOString();
  check(await Ghdai_hubcommitmentsService.update(id, { ghdai_status: value(COMMITMENT_STATUSES, status), ghdai_closedat: closedAt } as never));
  return { status, closedAt: closedAt ?? undefined };
}

export async function addProjectMember(personId: string, personName: string, projectId: string, projectName: string, role: string): Promise<ProjectMember> {
  const name = `${personName} - ${projectName}`.slice(0, 300);
  const rec = created(await Ghdai_hubprojectmembersService.create({
    ghdai_hubid: newHubId('pm'), ghdai_name: name, ghdai_role: role,
    'ghdai_person@odata.bind': bind('ghdai_hubpersons', personId),
    'ghdai_project@odata.bind': bind('ghdai_hubprojects', projectId),
  } as never));
  return { id: rec.ghdai_hubprojectmemberid, name, role, personId, projectId };
}

export async function removeProjectMember(id: string) {
  check(await Ghdai_hubprojectmembersService.delete(id));
}

export interface DirectoryUser { id: string; name: string; mail: string; upn: string; title: string; department: string; company: string }

export async function linkPersonToEntra(p: Person, u: DirectoryUser | null): Promise<Partial<Person>> {
  const change: Partial<Person> = u
    ? { entraId: u.id, upn: u.upn, entraMatch: 'linked manually', entraNote: '', email: p.email || u.mail, title: p.title || u.title }
    : { entraId: undefined, upn: '', entraMatch: 'needs review', entraNote: 'Unlinked manually.' };
  check(await Ghdai_hubpersonsService.update(p.id, {
    ghdai_entraobjectid: change.entraId ?? null,
    ghdai_upn: change.upn || null,
    ghdai_entramatch: value(ENTRA_MATCH, change.entraMatch!),
    ghdai_entramatchnote: change.entraNote || null,
    ...(u ? { ghdai_email: change.email || null, ghdai_title: change.title?.slice(0, 200) || null } : {}),
  } as never));
  return change;
}

export async function confirmEntraLink(p: Person): Promise<Partial<Person>> {
  const note = `Best guess confirmed in the app. ${p.entraNote}`.slice(0, 1000);
  check(await Ghdai_hubpersonsService.update(p.id, { ghdai_entramatch: value(ENTRA_MATCH, 'linked manually'), ghdai_entramatchnote: note } as never));
  return { entraMatch: 'linked manually', entraNote: note };
}

// ---- Inline edits. Only the columns listed here can change; ghdai_hubid is never written. ----
type Col = { col: string; kind?: 'text' | 'date' | 'choice' | 'list' | 'lookup'; list?: readonly string[]; set?: string };
const EDITABLE: Record<'project' | 'task' | 'question' | 'insight' | 'person' | 'commitment', Record<string, Col>> = {
  project: {
    name: { col: 'ghdai_name' }, description: { col: 'ghdai_description' }, outOfScope: { col: 'ghdai_outofscope' },
    kind: { col: 'ghdai_kind', kind: 'choice', list: PROJECT_KINDS }, status: { col: 'ghdai_status', kind: 'choice', list: PROJECT_STATUSES },
  },
  task: {
    text: { col: 'ghdai_text' }, due: { col: 'ghdai_due', kind: 'date' }, priority: { col: 'ghdai_priority', kind: 'choice', list: PRIORITIES },
    projectId: { col: 'ghdai_project', kind: 'lookup', set: 'ghdai_hubprojects' }, ownerPersonId: { col: 'ghdai_ownerperson', kind: 'lookup', set: 'ghdai_hubpersons' },
    owner: { col: 'ghdai_owner' },
  },
  question: { text: { col: 'ghdai_text' }, answer: { col: 'ghdai_answer' }, status: { col: 'ghdai_status', kind: 'choice', list: Q_STATUSES } },
  insight: { text: { col: 'ghdai_text' }, context: { col: 'ghdai_context' }, themes: { col: 'ghdai_themes', kind: 'list' } },
  person: {
    name: { col: 'ghdai_name' }, title: { col: 'ghdai_title' }, organisation: { col: 'ghdai_organisation' },
    funFacts: { col: 'ghdai_funfacts' }, notes: { col: 'ghdai_notes' }, talkingPoints: { col: 'ghdai_talkingpoints' }, email: { col: 'ghdai_email' },
  },
  commitment: {
    text: { col: 'ghdai_text' }, due: { col: 'ghdai_due', kind: 'date' }, direction: { col: 'ghdai_direction', kind: 'choice', list: DIRECTIONS },
    personId: { col: 'ghdai_person', kind: 'lookup', set: 'ghdai_hubpersons' },
  },
};
export type EditKind = keyof typeof EDITABLE;

function toBody(kind: EditKind, change: Record<string, unknown>) {
  const body: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(change)) {
    const c = EDITABLE[kind][k];
    if (!c) throw new Error(`${k} can't be edited`);
    if (c.kind === 'choice') body[c.col] = value(c.list!, String(v));
    else if (c.kind === 'lookup') body[`${c.col}@odata.bind`] = v ? `/${c.set}(${v})` : null;
    else if (c.kind === 'list') body[c.col] = (v as string[]).join('; ') || null;
    else if (c.kind === 'date') body[c.col] = v || null;
    else body[c.col] = typeof v === 'string' ? v.trim() || null : v;
  }
  return body;
}

const SERVICES = {
  project: Ghdai_hubprojectsService, task: Ghdai_hubtasksService, question: Ghdai_hubquestionsService,
  insight: Ghdai_hubinsightsService, person: Ghdai_hubpersonsService, commitment: Ghdai_hubcommitmentsService,
};

export async function saveEdit(kind: EditKind, id: string, change: Record<string, unknown>) {
  const body = toBody(kind, change);
  if (kind === 'project' || kind === 'task') body.ghdai_hubupdated = new Date().toISOString();
  const svc = SERVICES[kind] as unknown as { update: (id: string, b: never) => Promise<IOperationResult<unknown>> };
  check(await svc.update(id, body as never));
}

export interface NewProject { name: string; description?: string; kind?: (typeof PROJECT_KINDS)[number] }
export async function createProject(n: NewProject): Promise<Project> {
  const now = new Date().toISOString();
  const hubId = newHubId('p');
  const rec = created(await Ghdai_hubprojectsService.create({
    ghdai_hubid: hubId, ghdai_name: n.name.trim(), ghdai_description: n.description?.trim() || undefined,
    ghdai_kind: n.kind ? value(PROJECT_KINDS, n.kind) : undefined, ghdai_status: value(PROJECT_STATUSES, 'active'),
    ghdai_origin: value(ORIGINS, 'manual'), ghdai_hubcreated: now, ghdai_hubupdated: now, ghdai_lastactivity: now.slice(0, 10),
  } as never));
  return {
    id: rec.ghdai_hubprojectid, hubId, name: n.name.trim(), description: n.description?.trim() ?? '', kind: n.kind, status: 'active',
    origin: 'manual', keywords: [], lastActivity: now.slice(0, 10), outOfScope: '', related: [],
  };
}

export type PinTarget = { kind: 'project' | 'person' | 'task' | 'recording'; id: string };
const PIN_SET = { project: 'ghdai_hubprojects', person: 'ghdai_hubpersons', task: 'ghdai_hubtasks', recording: 'ghdai_hubrecordings' } as const;
export async function pinFile(f: { name: string; itemId: string; path: string; webUrl: string; modified?: string }, to: PinTarget, suggested: boolean): Promise<FileLink> {
  const rec = created(await Ghdai_hublinksService.create({
    ghdai_hubid: newHubId('fl'), ghdai_name: f.name.slice(0, 400), ghdai_itemid: f.itemId.slice(0, 200), ghdai_path: f.path.slice(0, 1000),
    ghdai_weburl: f.webUrl || undefined, ghdai_filemodified: f.modified || undefined, ghdai_kind: O,
    ghdai_source: O + (suggested ? 3 : 0),
    [`ghdai_${to.kind}@odata.bind`]: `/${PIN_SET[to.kind]}(${to.id})`,
  } as never));
  return { id: rec.ghdai_hublinkid, ...f, [`${to.kind}Id`]: to.id } as FileLink;
}
export async function unpinFile(id: string) {
  check(await Ghdai_hublinksService.delete(id));
}
