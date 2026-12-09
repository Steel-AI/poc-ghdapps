export const AGENT_PROMPT_KEY = 'hub-agent-prompt';
/** Opens the Agent tab with a question that sends itself. */
export function askHubBrain(prompt: string) {
  try { sessionStorage.setItem(AGENT_PROMPT_KEY, prompt); } catch { /* storage blocked */ }
  window.location.hash = '#/agent';
}
