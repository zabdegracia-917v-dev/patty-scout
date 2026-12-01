import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/scout-db', () => ({ scoutDb: vi.fn() }));
vi.mock('@precast/shared', async (orig) => {
  const real = await orig<typeof import('@precast/shared')>();
  return {
    ...real,
    getRun: vi.fn(),
    listUnreviewedEvents: vi.fn(),
    saveScoutReview: vi.fn(),
  };
});

import { getRun, listUnreviewedEvents, saveScoutReview } from '@precast/shared';
import { scoutDb } from '../lib/scout-db';
import { listUnreviewedEventsTool, saveEventReviewsTool } from './scout-tools';

const RUN = '11111111-2222-3333-4444-555555555555';
const E1 = 'aaaaaaaa-2222-3333-4444-555555555555';
const E2 = 'bbbbbbbb-2222-3333-4444-555555555555';
// Mastra hands the tool its validated input first.
const run = <T>(tool: { execute?: unknown }, input: T) =>
  (tool.execute as (i: T, c: unknown) => Promise<Record<string, unknown>>)(input, {});

const review = (eventId: string) => ({
  eventId,
  eventType: ' Conference ',
  industries: [' Fintech '],
  score: 72,
  why: 'Heads of digital at e-wallets speak here.',
  spendCase: 'Free entry; worth one person.',
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(scoutDb).mockResolvedValue({} as never);
  vi.mocked(getRun).mockResolvedValue({ id: RUN, status: 'running' } as never);
});

describe('reviewing earlier keyword-matched events', () => {
  it('lists unreviewed upcoming events with how many remain', async () => {
    vi.mocked(listUnreviewedEvents).mockResolvedValue({
      events: [{ id: E1, name: 'Fintech Night', eventType: 'Meetup', industries: ['Fintech'] }],
      remaining: 4,
    } as never);
    const out = await run(listUnreviewedEventsTool, { runId: RUN });
    expect(out.remaining).toBe(4);
    expect(out.events).toEqual([
      expect.objectContaining({
        eventId: E1,
        name: 'Fintech Night',
        keywordGuess: { eventType: 'Meetup', industries: ['Fintech'] },
      }),
    ]);
  });

  it('saves only events that still lack a Scout review, and reports the rest', async () => {
    vi.mocked(saveScoutReview).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const out = await run(saveEventReviewsTool, { runId: RUN, reviews: [review(E1), review(E2)] });
    expect(out).toEqual({ saved: 1, skippedAlreadyReviewedOrUnknown: [E2] });
    expect(vi.mocked(saveScoutReview).mock.calls[0]).toEqual([
      {},
      RUN,
      E1,
      {
        eventType: 'Conference',
        industries: ['Fintech'],
        score: 72,
        why: 'Heads of digital at e-wallets speak here.',
        spendCase: 'Free entry; worth one person.',
      },
    ]);
  });

  it('does nothing once the run is over', async () => {
    vi.mocked(getRun).mockResolvedValue({ id: RUN, status: 'done' } as never);
    expect(await run(listUnreviewedEventsTool, { runId: RUN })).toMatchObject({ events: [] });
    expect(await run(saveEventReviewsTool, { runId: RUN, reviews: [review(E1)] })).toMatchObject({
      saved: 0,
    });
    expect(saveScoutReview).not.toHaveBeenCalled();
  });
});
