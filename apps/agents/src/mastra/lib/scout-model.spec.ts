import { describe, expect, it } from 'vitest';
import { DEFAULT_SCOUT_MODEL, directClaudeModelId, usesDirectClaude } from './scout-model';

describe('which AI Scout uses', () => {
  it('uses Claude directly only when an Anthropic key is set', () => {
    expect(usesDirectClaude({ ANTHROPIC_API_KEY: 'k' } as never)).toBe(true);
    expect(usesDirectClaude({ ANTHROPIC_API_KEY: '  ' } as never)).toBe(false);
    expect(usesDirectClaude({} as never)).toBe(false);
  });

  it('defaults to Claude Sonnet 5.5, and accepts a model with or without the provider', () => {
    expect(DEFAULT_SCOUT_MODEL).toBe('anthropic/claude-sonnet-5-5');
    expect(directClaudeModelId({} as never)).toBe('anthropic/claude-sonnet-5-5');
    expect(directClaudeModelId({ SCOUT_MODEL: 'claude-opus-5-5' } as never)).toBe(
      'anthropic/claude-opus-5-5',
    );
    expect(directClaudeModelId({ SCOUT_MODEL: 'anthropic/claude-haiku-5-5' } as never)).toBe(
      'anthropic/claude-haiku-5-5',
    );
  });
});
