import { describe, expect, it } from 'vitest';
import { SCOUT_INSTRUCTIONS } from './scout';

/**
 * Chat invented events and scores when no run was open: the search tools refused with
 * "This run is over." and the model filled the gap from memory. The instructions now forbid
 * that. This pins the rule's wording so it cannot be removed silently. It does not prove the
 * model obeys it; that is checked by hand in chat (docs/AGENTBASE_TEST_PROMPTS.md).
 */
describe('Scout instructions: no invented results in chat', () => {
  it('has a chat section that forbids searching or listing events without a run', () => {
    expect(SCOUT_INSTRUCTIONS).toMatch(/# In chat \(no run id\)/);
    expect(SCOUT_INSTRUCTIONS).toMatch(/you cannot search or run discovery/);
    expect(SCOUT_INSTRUCTIONS).toMatch(/List no events and no scores/);
  });

  it('tells the model what to say when a tool reports that the run is over', () => {
    expect(SCOUT_INSTRUCTIONS).toMatch(/"This run is over\."/);
    expect(SCOUT_INSTRUCTIONS).toMatch(/Do not fill\s+the gap from memory/);
  });

  it('ties every presented event to a tool result in the conversation', () => {
    expect(SCOUT_INSTRUCTIONS).toMatch(
      /Never present an event, search or score as found or made in this conversation unless/,
    );
  });
});
