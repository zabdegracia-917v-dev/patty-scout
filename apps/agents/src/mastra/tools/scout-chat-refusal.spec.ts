import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/scout-db', () => ({ scoutDb: vi.fn(async () => ({})) }));
vi.mock('@precast/shared', async (orig) => {
  const real = await orig<typeof import('@precast/shared')>();
  return { ...real, getRun: vi.fn(async () => null), saveSearches: vi.fn(async () => false) };
});

import { getRun } from '@precast/shared';
import { findEventsTool, saveSearchesTool } from './scout-tools';

/**
 * A chat message has no run id, so the search tools must refuse and find nothing. The chat
 * used to fill that gap with invented events; this pins the refusal the instructions rely on.
 */
const RUN = '11111111-2222-4333-8444-555555555555';

describe('scout tools refuse outside an open run (chat has none)', () => {
  beforeEach(() => {
    vi.mocked(getRun).mockResolvedValue(null);
  });

  it('find_upcoming_events returns no results and says the run is over', async () => {
    const out = await findEventsTool.execute!({ runId: RUN, query: 'fintech events in Manila' }, {} as never);
    expect(out).toEqual({ results: [], reason: 'This run is over.' });
  });

  it('save_keyword_searches saves nothing and says the run is over', async () => {
    const out = await saveSearchesTool.execute!(
      { runId: RUN, searches: [{ query: "fintech events in Manila", why: "test" }] } as never,
      {} as never,
    );
    expect(out).toEqual({ saved: 0, reason: 'This run is over.' });
  });
});
