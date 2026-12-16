import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../app/lib/auth', () => ({ getSignedInUser: vi.fn() }));
vi.mock('../app/lib/scout-db', () => ({ scoutDb: vi.fn(), listTeam: vi.fn() }));
vi.mock('../app/lib/a2a-client', () => ({ callAgent: vi.fn() }));
vi.mock('../app/lib/agent-context', () => ({ resourceIdFor: () => 'r1' }));
vi.mock('../app/lib/event-search', () => ({ webEventSearch: () => ({ provider: 'searchapi' }) }));
vi.mock('@precast/shared', async (orig) => {
  const real = await orig<typeof import('@precast/shared')>();
  return {
    ...real,
    getEvent: vi.fn(),
    decideEvent: vi.fn(),
    listEvents: vi.fn(),
    listRuns: vi.fn(),
    startRun: vi.fn(),
    finishRun: vi.fn(),
    saveInputSheet: vi.fn(),
    getInputSheet: vi.fn(),
    runKeywordDiscovery: vi.fn(),
    openProposal: vi.fn(async () => null),
    getProposal: vi.fn(),
    rejectProposal: vi.fn(),
  };
});

import {
  decideEvent,
  finishRun,
  getEvent,
  getProposal,
  openProposal,
  runKeywordDiscovery,
  saveInputSheet,
  startRun,
} from '@precast/shared';
import { POST as decide } from '../app/api/events/[id]/route';
import { GET as listEventsRoute } from '../app/api/events/route';
import { GET as exportCsv } from '../app/api/events/export/route';
import { PUT as putSheet } from '../app/api/input-sheet/route';
import { POST as startRunRoute, GET as listRunsRoute } from '../app/api/runs/route';
import { callAgent } from '../app/lib/a2a-client';
import { getSignedInUser } from '../app/lib/auth';
import { listTeam, scoutDb } from '../app/lib/scout-db';

const ID = '11111111-2222-3333-4444-555555555555';
const req = (url: string, method: string, body?: unknown) =>
  new Request(`http://localhost${url}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const params = { params: Promise.resolve({ id: ID }) };
const team = [
  { email: 'patty@team.example', name: 'Patty' },
  { email: 'josh@team.example', name: 'Josh' },
];

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getSignedInUser).mockResolvedValue({
    id: 'u1',
    email: 'patty@team.example',
    name: 'Patty',
  });
  vi.mocked(scoutDb).mockResolvedValue({} as never);
  vi.mocked(listTeam).mockResolvedValue(team);
});

describe('Scout routes', () => {
  it('refuse someone not signed in', async () => {
    vi.mocked(getSignedInUser).mockResolvedValue(null);
    expect((await listEventsRoute(req('/api/events', 'GET'))).status).toBe(401);
    expect((await decide(req('/x', 'POST', { rating: 'high' }), params)).status).toBe(401);
    expect((await exportCsv(req('/api/events/export', 'GET'))).status).toBe(401);
    expect((await putSheet(req('/api/input-sheet', 'PUT', {}))).status).toBe(401);
    expect((await listRunsRoute(req('/api/runs', 'GET'))).status).toBe(401);
    expect((await startRunRoute(req('/api/runs', 'POST'))).status).toBe(401);
    expect(startRun).not.toHaveBeenCalled();
  });

  it('will not mark an event as attending without a good rating and someone going', async () => {
    vi.mocked(getEvent).mockResolvedValue({
      id: ID,
      rating: null,
      attendees: [],
      decision: 'new',
    } as never);
    expect((await decide(req('/x', 'POST', { decision: 'attend' }), params)).status).toBe(400);
    vi.mocked(getEvent).mockResolvedValue({
      id: ID,
      rating: 'high',
      attendees: [],
      decision: 'new',
    } as never);
    expect((await decide(req('/x', 'POST', { decision: 'attend' }), params)).status).toBe(400);
    expect(decideEvent).not.toHaveBeenCalled();
  });

  it('sends only team members, matched case-insensitively', async () => {
    vi.mocked(getEvent).mockResolvedValue({
      id: ID,
      rating: 'high',
      attendees: [],
      decision: 'new',
    } as never);
    const bad = await decide(req('/x', 'POST', { attendees: ['stranger@else.example'] }), params);
    expect(bad.status).toBe(400);
    await decide(
      req('/x', 'POST', { attendees: ['JOSH@team.example'], decision: 'attend' }),
      params,
    );
    expect(vi.mocked(decideEvent).mock.calls[0]![2]).toMatchObject({
      decision: 'attend',
      attendees: [{ email: 'josh@team.example', name: 'Josh' }],
    });
  });

  it('moves an attending event back to undecided when its last person is removed', async () => {
    vi.mocked(getEvent).mockResolvedValue({
      id: ID,
      rating: 'high',
      attendees: [team[0]],
      decision: 'attend',
    } as never);
    await decide(req('/x', 'POST', { attendees: [] }), params);
    expect(vi.mocked(decideEvent).mock.calls[0]![2]).toMatchObject({
      decision: 'new',
      attendees: [],
    });
  });

  it('saves the input sheet only when complete', async () => {
    const sheet = {
      eventTypes: ['Summit'],
      industries: ['Banking'],
      clientProfiles: 'Heads of digital',
      regions: ['Manila'],
      monthsAhead: 4,
    };
    expect((await putSheet(req('/api/input-sheet', 'PUT', { ...sheet, regions: [] }))).status).toBe(
      400,
    );
    expect(
      (await putSheet(req('/api/input-sheet', 'PUT', { ...sheet, monthsAhead: 30 }))).status,
    ).toBe(400);
    expect((await putSheet(req('/api/input-sheet', 'PUT', sheet))).status).toBe(200);
    expect(saveInputSheet).toHaveBeenCalledTimes(1);
  });

  it('runs one discovery at a time, and tells Scout only the run id', async () => {
    vi.mocked(startRun).mockResolvedValueOnce(null);
    expect((await startRunRoute(req('/api/runs', 'POST'))).status).toBe(409);
    vi.mocked(startRun).mockResolvedValueOnce({ id: ID } as never);
    vi.mocked(callAgent).mockResolvedValue({ ok: true, text: 'done' } as never);
    vi.mocked(finishRun).mockResolvedValue({ id: ID, added: 3 } as never);
    expect((await startRunRoute(req('/api/runs', 'POST'))).status).toBe(202);
    expect(vi.mocked(callAgent).mock.calls[0]![1]).toBe(`Run discovery. Run id: ${ID}.`);
    await vi.waitFor(() =>
      expect(finishRun).toHaveBeenCalledWith({}, ID, { status: 'done', summary: 'done' }),
    );
  });

  it('answers at once with the run, and finishes it in the background', async () => {
    vi.mocked(startRun).mockResolvedValueOnce({ id: ID, status: 'running' } as never);
    vi.mocked(callAgent).mockResolvedValue({ ok: true, text: 'done' } as never);
    vi.mocked(finishRun).mockResolvedValue({ id: ID, added: 1 } as never);
    const res = await startRunRoute(req('/api/runs', 'POST'));
    expect(res.status).toBe(202);
    expect(await res.json()).toMatchObject({ run: { id: ID, status: 'running' } });
    await vi.waitFor(() => expect(finishRun).toHaveBeenCalled());
  });

  it('starts a playbook review for a run Scout answered (SCOUT-REVIEW-002)', async () => {
    vi.mocked(startRun).mockResolvedValue({ id: ID } as never);
    vi.mocked(callAgent).mockResolvedValue({ ok: true, text: 'done' } as never);
    vi.mocked(finishRun).mockResolvedValue({ id: ID, added: 1 } as never);
    vi.mocked(openProposal).mockResolvedValue({ id: 'p1', changes: [] } as never);
    vi.mocked(getProposal).mockResolvedValue({ id: 'p1', status: 'pending', changes: [] } as never);
    expect((await startRunRoute(req('/api/runs', 'POST'))).status).toBe(202);
    await vi.waitFor(() =>
      expect(openProposal).toHaveBeenCalledWith({}, { runId: ID, requestedBy: 'patty@team.example' }),
    );
    expect(vi.mocked(callAgent).mock.calls[1]![1]).toBe('Review the run. Proposal id: p1.');
  });

  it('does not start a playbook review for a keyword-only run', async () => {
    vi.mocked(startRun).mockResolvedValue({ id: ID } as never);
    vi.mocked(callAgent).mockResolvedValue({ ok: false, status: 502 } as never);
    vi.mocked(runKeywordDiscovery).mockResolvedValue({ searches: [], added: 0, duplicates: 0, failed: 0 });
    vi.mocked(finishRun).mockResolvedValue({ id: ID, added: 0, mode: 'keywords' } as never);
    expect((await startRunRoute(req('/api/runs', 'POST'))).status).toBe(202);
    await vi.waitFor(() => expect(finishRun).toHaveBeenCalled());
    expect(openProposal).not.toHaveBeenCalled();
  });

  it('falls back to keyword discovery when Scout does not answer, and says so', async () => {
    vi.mocked(startRun).mockResolvedValue({ id: ID } as never);
    vi.mocked(callAgent).mockResolvedValue({ ok: false, status: 502 } as never);
    vi.mocked(runKeywordDiscovery).mockResolvedValue({
      searches: [],
      added: 5,
      duplicates: 2,
      failed: 0,
    });
    vi.mocked(finishRun).mockResolvedValue({ id: ID, added: 5, mode: 'keywords' } as never);
    const res = await startRunRoute(req('/api/runs', 'POST'));
    expect(res.status).toBe(202);
    await vi.waitFor(() => expect(finishRun).toHaveBeenCalled());
    expect(vi.mocked(runKeywordDiscovery).mock.calls[0]![1]).toBe(ID);
    const outcome = vi.mocked(finishRun).mock.calls[0]![2];
    expect(outcome).toMatchObject({ status: 'done', mode: 'keywords' });
    expect(outcome.summary).toMatch(/matched events by keywords instead: 5 added, 2 already/);
    expect(outcome.summary).toMatch(/None of them were reviewed by Scout/);
  });

  it('records a failed run when the keyword fallback fails too', async () => {
    vi.mocked(startRun).mockResolvedValue({ id: ID } as never);
    vi.mocked(callAgent).mockResolvedValue({ ok: false, status: 502 } as never);
    vi.mocked(runKeywordDiscovery).mockRejectedValue(new Error('database down'));
    expect((await startRunRoute(req('/api/runs', 'POST'))).status).toBe(202);
    await vi.waitFor(() =>
      expect(finishRun).toHaveBeenCalledWith({}, ID, { status: 'failed', summary: null }),
    );
  });

  it('records the run as failed, without crashing, when the database is down during the fallback', async () => {
    vi.mocked(startRun).mockResolvedValue({ id: ID } as never);
    vi.mocked(callAgent).mockResolvedValue({ ok: false, status: 502 } as never);
    vi.mocked(runKeywordDiscovery).mockRejectedValue(new Error('getaddrinfo ENOTFOUND db.example'));
    vi.mocked(finishRun).mockRejectedValue(new Error('getaddrinfo ENOTFOUND db.example'));
    const res = await startRunRoute(req('/api/runs', 'POST'));
    expect(res.status).toBe(202);
    await vi.waitFor(() => expect(finishRun).toHaveBeenCalledTimes(1));
    // The browser learns the outcome from the run list, so the request itself stays up.
    expect(await res.json()).toMatchObject({ run: expect.anything() });
  });
});
