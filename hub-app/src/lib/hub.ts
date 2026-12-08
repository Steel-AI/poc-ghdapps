import { Ghdai_hubprojectsService } from '../generated/services/Ghdai_hubprojectsService';
import { Ghdai_hubrecordingsService } from '../generated/services/Ghdai_hubrecordingsService';
import { Ghdai_hubprojectupdatesService } from '../generated/services/Ghdai_hubprojectupdatesService';
import { Ghdai_hubtasksService } from '../generated/services/Ghdai_hubtasksService';
import { Ghdai_hubquestionsService } from '../generated/services/Ghdai_hubquestionsService';
import { Ghdai_hubinsightsService } from '../generated/services/Ghdai_hubinsightsService';
import { Ghdai_hubrecording_hubprojectsetService } from '../generated/services/Ghdai_hubrecording_hubprojectsetService';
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
  lastActivity?: string; related: Related[];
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
  lastSeenId?: string; related: Related[];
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
export interface HubData {
  projects: Project[]; recordings: Recording[]; updates: ProjectUpdate[];
  tasks: Task[]; questions: Question[]; insights: Insight[];
  links: { recordingId: string; projectId: string }[];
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
  const [p, r, u, t, q, i, l] = await Promise.all([
    fetchAll((o) => Ghdai_hubprojectsService.getAll(o), {
      filter: ACTIVE,
      select: ['ghdai_hubprojectid', 'ghdai_hubid', 'ghdai_name', 'ghdai_description', 'ghdai_kind', 'ghdai_status', 'ghdai_origin', 'ghdai_keywords', 'ghdai_lastactivity', 'ghdai_relatedjson'],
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
      select: ['ghdai_hubtaskid', 'ghdai_hubid', 'ghdai_text', 'ghdai_owner', 'ghdai_due', 'ghdai_priority', 'ghdai_status', 'ghdai_evidence', '_ghdai_project_value', 'ghdai_projectby', 'ghdai_projectconfidence', '_ghdai_sourcerecording_value', 'ghdai_sourcedate', 'ghdai_closedat', 'ghdai_closedbykind', '_ghdai_closedbyrecording_value', 'ghdai_closedbyevidence', '_ghdai_lastseenrecording_value', 'ghdai_relatedjson'],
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
  ]);

  return {
    projects: p.map((x) => ({
      id: x.ghdai_hubprojectid, hubId: x.ghdai_hubid ?? '', name: x.ghdai_name, description: x.ghdai_description ?? '',
      kind: label(PROJECT_KINDS, x.ghdai_kind), status: label(PROJECT_STATUSES, x.ghdai_status) ?? 'active',
      origin: label(ORIGINS, x.ghdai_origin), keywords: splitList(x.ghdai_keywords),
      lastActivity: x.ghdai_lastactivity, related: parseRelated(x.ghdai_relatedjson),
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
      closedByEvidence: x.ghdai_closedbyevidence, lastSeenId: x._ghdai_lastseenrecording_value, related: parseRelated(x.ghdai_relatedjson),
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
