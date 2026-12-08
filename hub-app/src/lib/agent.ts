import { MicrosoftCopilotStudioService } from '../generated/services/MicrosoftCopilotStudioService';

export const AGENT_SCHEMA = 'ghdai_hubBrain';

export class AgentUnavailableError extends Error {}

export interface AgentReply { text: string[]; conversationId?: string }

const pick = (o: Record<string, unknown> | undefined, ...keys: string[]) => {
  for (const k of keys) if (o && o[k] !== undefined && o[k] !== null) return o[k];
  return undefined;
};

function toText(v: unknown): string {
  if (typeof v === 'string') {
    // Agents sometimes return a JSON string; prefer a readable field if there is one.
    const t = v.trim();
    if (t.startsWith('{')) {
      try {
        const j = JSON.parse(t) as Record<string, unknown>;
        const s = pick(j, 'text', 'message', 'answer', 'response', 'content');
        if (typeof s === 'string') return s;
      } catch { /* not JSON */ }
    }
    return v;
  }
  if (v && typeof v === 'object') {
    const s = pick(v as Record<string, unknown>, 'text', 'message', 'content');
    return typeof s === 'string' ? s : JSON.stringify(v);
  }
  return v === undefined ? '' : String(v);
}

const UNAVAILABLE = /not\s+(been\s+)?published|unpublished|unavailable|not\s+found|does not exist|data loss prevention|\bdlp\b|policy|403|404|forbidden|BotNotFound|disabled/i;

export async function askAgent(message: string, conversationId?: string): Promise<AgentReply> {
  let r;
  try {
    r = await MicrosoftCopilotStudioService.ExecuteCopilotAsyncV2(AGENT_SCHEMA, { message }, conversationId);
  } catch (e) {
    const m = String((e as Error)?.message ?? e);
    throw UNAVAILABLE.test(m) ? new AgentUnavailableError(m) : e;
  }
  if (!r.success) {
    const m = String(r.error?.message ?? 'The agent did not respond');
    throw UNAVAILABLE.test(m) ? new AgentUnavailableError(m) : new Error(m);
  }
  const data = (r.data ?? {}) as unknown as Record<string, unknown>;
  const responses = pick(data, 'responses', 'Responses');
  const last = pick(data, 'lastResponse', 'LastResponse');
  const text = (Array.isArray(responses) ? responses : last !== undefined ? [last] : []).map(toText).filter(Boolean);
  const cid = pick(data, 'conversationId', 'ConversationId', 'conversationID');
  return { text, conversationId: typeof cid === 'string' ? cid : conversationId };
}
