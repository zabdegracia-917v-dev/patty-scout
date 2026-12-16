import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../app/lib/sheet-trigger', () => ({
  checkSheetTrigger: vi.fn(() => ({ ok: true, actor: { id: 'u1', email: 'owner@team.example' } })),
}));
vi.mock('../app/lib/scout-db', () => ({ scoutDb: vi.fn(async () => ({})) }));
vi.mock('../app/lib/input-sheet-sync', () => ({ syncInputSheet: vi.fn() }));
vi.mock('../app/lib/a2a-client', () => ({ callAgent: vi.fn() }));
vi.mock('../app/lib/agent-context', () => ({ resourceIdFor: () => 'r1' }));
vi.mock('../app/lib/event-search', () => ({ webEventSearch: () => ({ provider: 'sample' }) }));
vi.mock('../app/lib/run-report', () => ({ sendRunReport: vi.fn(async () => undefined) }));
vi.mock('@precast/shared', async (orig) => {
  const real = await orig<typeof import('@precast/shared')>();
  return {
    ...real,
    startRun: vi.fn(),
    finishRun: vi.fn(),
    listEvents: vi.fn(async () => []),
    getInputSheet: vi.fn(),
    runKeywordDiscovery: vi.fn(),
  };
});

import { finishRun, startRun } from '@precast/shared';
import { POST } from '../app/api/runs/from-sheet/route';
import { syncInputSheet } from '../app/lib/input-sheet-sync';
import { callAgent } from '../app/lib/a2a-client';

const req = () => new Request('http://localhost/api/runs/from-sheet', { method: 'POST' });

beforeEach(() => {
  vi.clearAllMocks();
});

/**
 * SCOUT-SHEET-003 — the sheet trigger answers as soon as the run starts, so a slow run cannot
 * time out the Apps Script call. The sheet is still synced in the request, so an unreadable
 * sheet is reported straight away.
 */
describe('POST /api/runs/from-sheet (SCOUT-SHEET-003)', () => {
  it('says nothing started when the sheet has not changed', async () => {
    vi.mocked(syncInputSheet).mockResolvedValue('unchanged');
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'unchanged', started: false });
    expect(startRun).not.toHaveBeenCalled();
  });

  it('answers 202 with the run, and finishes the run in the background', async () => {
    vi.mocked(syncInputSheet).mockResolvedValue('synced');
    vi.mocked(startRun).mockResolvedValue({ id: 'run-1' } as never);
    vi.mocked(callAgent).mockResolvedValue({ ok: true, text: 'done' } as never);
    vi.mocked(finishRun).mockResolvedValue({ id: 'run-1', added: 2 } as never);
    const res = await POST(req());
    expect(res.status).toBe(202);
    expect(await res.json()).toMatchObject({ status: 'started', started: true, run: { id: 'run-1' } });
    await vi.waitFor(() => expect(finishRun).toHaveBeenCalled());
    // The sheet was synced once, in the request, and not again for the run.
    expect(syncInputSheet).toHaveBeenCalledTimes(1);
  });

  it('reports an unreadable sheet at once, and starts nothing', async () => {
    vi.mocked(syncInputSheet).mockRejectedValue(new Error('The input sheet is not shared.'));
    const res = await POST(req());
    expect(res.status).toBe(422);
    expect(startRun).not.toHaveBeenCalled();
  });
});
