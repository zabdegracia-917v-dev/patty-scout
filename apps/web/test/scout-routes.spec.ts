import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../app/lib/auth', () => ({ getSignedInUser: vi.fn() }));
vi.mock('../app/lib/scout-db', () => ({ scoutDb: vi.fn(), listTeam: vi.fn() }));
vi.mock('../app/lib/a2a-client', () => ({ callAgent: vi.fn() }));
vi.mock('../app/lib/agent-context', () => ({ resourceIdFor: () => 'r1' }));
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
  };
});

import { decideEvent, finishRun, getEvent, saveInputSheet, startRun } from '@precast/shared';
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
    expect((await startRunRoute(req('/api/runs', 'POST'))).status).toBe(200);
    expect(vi.mocked(callAgent).mock.calls[0]![1]).toBe(`Run discovery. Run id: ${ID}.`);
    expect(finishRun).toHaveBeenCalledWith({}, ID, { status: 'done', summary: 'done' });
  });

  it('records a failed run when Scout fails', async () => {
    vi.mocked(startRun).mockResolvedValue({ id: ID } as never);
    vi.mocked(callAgent).mockResolvedValue({ ok: false, status: 502 } as never);
    expect((await startRunRoute(req('/api/runs', 'POST'))).status).toBe(502);
    expect(finishRun).toHaveBeenCalledWith({}, ID, { status: 'failed', summary: null });
  });
});
