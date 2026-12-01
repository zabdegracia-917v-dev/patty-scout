import { resolveAgentModel } from './agentbase-model';

/**
 * The model Scout runs on.
 *
 * With `ANTHROPIC_API_KEY` set, Scout calls Claude directly through Mastra's built-in
 * Anthropic provider (which reads that key), on `SCOUT_MODEL` or Claude Sonnet 5.5 by
 * default. Without it, Scout uses the AgentBase gateway exactly as before, so switching
 * back to AgentBase is a matter of removing the key.
 */
export const DEFAULT_SCOUT_MODEL = 'anthropic/claude-sonnet-5-5';

export function usesDirectClaude(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.ANTHROPIC_API_KEY?.trim());
}

/** Pure: the Mastra model id for direct Claude, from the environment. */
export function directClaudeModelId(env: NodeJS.ProcessEnv = process.env): string {
  const chosen = env.SCOUT_MODEL?.trim();
  if (!chosen) return DEFAULT_SCOUT_MODEL;
  return chosen.includes('/') ? chosen : `anthropic/${chosen}`;
}

export function resolveScoutModel(agentId: string) {
  return usesDirectClaude() ? directClaudeModelId() : resolveAgentModel(agentId);
}
