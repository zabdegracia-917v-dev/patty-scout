import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../app/lib/auth', () => ({ getSignedInUser: vi.fn() }));
vi.mock('../app/lib/scout-db', () => ({ scoutDb: vi.fn() }));
vi.mock('../app/lib/a2a-client', () => ({ callAgent: vi.fn() }));
vi.mock('../app/lib/agent-context', () => ({ resourceIdFor: () => 'r1' }));
vi.mock('@precast/shared', async (orig) => {
  const real = await orig<typeof import('@precast/shared')>();
  return {
    ...real,
    openProposal: vi.fn(),
    getProposal: vi.fn(),
    getRun: vi.fn(),
    rejectProposal: vi.fn(),
    approveProposal: vi.fn(),
    requestRevision: vi.fn(),
    revertToPending: vi.fn(),
    restorePlaybook: vi.fn(),
    currentPlaybook: vi.fn(),
    playbookHistory: vi.fn(),
    listProposals: vi.fn(),
  };
});

import {
  approveProposal,
  getProposal,
  openProposal,
  rejectProposal,
  requestRevision,
  revertToPending,
  restorePlaybook,
} from '@precast/shared';
import { POST as decide } from '../app/api/playbook/proposals/[id]/route';
import { POST as restore } from '../app/api/playbook/restore/route';
import { POST as review } from '../app/api/playbook/review/route';
import { GET as getPlaybook } from '../app/api/playbook/route';
import { callAgent } from '../app/lib/a2a-client';
import { getSignedInUser } from '../app/lib/auth';
import { scoutDb } from '../app/lib/scout-db';

const ID = '11111111-2222-3333-4444-555555555555';
const req = (url: string, body?: unknown) =>
  new Request(`http://localhost${url}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const params = { params: Promise.resolve({ id: ID }) };

beforeEach(() => {
  vi.resetAllMocks();
  process.env.SCOUT_GROWTH_LEAD_EMAILS = 'lead@team.example';
  vi.mocked(getSignedInUser).mockResolvedValue({
    id: 'u1',
    email: 'lead@team.example',
    name: 'Lead',
  });
  vi.mocked(scoutDb).mockResolvedValue({} as never);
});

describe('playbook routes', () => {
  it('refuse someone not signed in', async () => {
    vi.mocked(getSignedInUser).mockResolvedValue(null);
    expect((await getPlaybook(req('/api/playbook'))).status).toBe(401);
    expect((await review(req('/api/playbook/review', {}))).status).toBe(401);
    expect((await decide(req('/x', { action: 'approve' }), params)).status).toBe(401);
    expect((await restore(req('/api/playbook/restore', { version: 1 }))).status).toBe(401);
    expect(approveProposal).not.toHaveBeenCalled();
  });

  it('opens one review at a time, and tells Scout only the proposal id', async () => {
    vi.mocked(openProposal).mockResolvedValueOnce(null);
    expect((await review(req('/api/playbook/review', {}))).status).toBe(409);
    vi.mocked(openProposal).mockResolvedValueOnce({ id: ID } as never);
    vi.mocked(callAgent).mockResolvedValue({ ok: true, text: 'ok' } as never);
    vi.mocked(getProposal).mockResolvedValue({ id: ID, status: 'pending', changes: [] } as never);
    expect((await review(req('/api/playbook/review', {}))).status).toBe(200);
    expect(vi.mocked(callAgent).mock.calls[0]![1]).toBe(`Review the run. Proposal id: ${ID}.`);
  });

  it('closes a review Scout did not finish, so a new one can start', async () => {
    vi.mocked(openProposal).mockResolvedValue({ id: ID } as never);
    vi.mocked(callAgent).mockResolvedValue({ ok: false, status: 502 } as never);
    vi.mocked(getProposal).mockResolvedValue({ id: ID, status: 'drafting' } as never);
    expect((await review(req('/api/playbook/review', {}))).status).toBe(502);
    expect(rejectProposal).toHaveBeenCalledWith({}, ID, 'scout');
  });

  it('refuses to approve changes to rules that moved on since the review', async () => {
    vi.mocked(approveProposal).mockResolvedValue({ error: 'stale' });
    const res = await decide(req('/x', { action: 'approve' }), params);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/changed since this review/);
  });

  it('records who approved', async () => {
    vi.mocked(approveProposal).mockResolvedValue({ version: { version: 3 } } as never);
    expect((await decide(req('/x', { action: 'approve' }), params)).status).toBe(200);
    expect(approveProposal).toHaveBeenCalledWith({}, ID, 'lead@team.example');
  });

  it('needs feedback to revise, and puts the review back when Scout fails', async () => {
    expect((await decide(req('/x', { action: 'revise', feedback: ' ' }), params)).status).toBe(400);
    vi.mocked(requestRevision).mockResolvedValue({ id: ID } as never);
    vi.mocked(callAgent).mockResolvedValue({ ok: false, status: 502 } as never);
    vi.mocked(getProposal).mockResolvedValue({ id: ID, status: 'drafting' } as never);
    expect(
      (await decide(req('/x', { action: 'revise', feedback: 'keep webinars' }), params)).status,
    ).toBe(502);
    expect(revertToPending).toHaveBeenCalledWith({}, ID);
  });

  it('restores an earlier version, refusing one that does not exist', async () => {
    vi.mocked(restorePlaybook).mockResolvedValueOnce(null);
    expect((await restore(req('/api/playbook/restore', { version: 9 }))).status).toBe(409);
    vi.mocked(restorePlaybook).mockResolvedValueOnce({ version: 4 } as never);
    expect((await restore(req('/api/playbook/restore', { version: 1 }))).status).toBe(200);
    expect(restorePlaybook).toHaveBeenLastCalledWith({}, 1, 'lead@team.example');
  });

  it('lets only the growth lead approve, reject, revise or restore', async () => {
    vi.mocked(getSignedInUser).mockResolvedValue({ id: 'u2', email: 'member@team.example', name: 'Member' });
    expect((await decide(req('/x', { action: 'approve' }), params)).status).toBe(403);
    expect((await decide(req('/x', { action: 'reject' }), params)).status).toBe(403);
    expect((await decide(req('/x', { action: 'revise', feedback: 'keep it' }), params)).status).toBe(403);
    expect((await restore(req('/api/playbook/restore', { version: 1 }))).status).toBe(403);
    expect(approveProposal).not.toHaveBeenCalled();
    expect(rejectProposal).not.toHaveBeenCalled();
    expect(restorePlaybook).not.toHaveBeenCalled();
  });

  it('refuses every approval, with a reason, while no growth lead is set', async () => {
    delete process.env.SCOUT_GROWTH_LEAD_EMAILS;
    const res = await decide(req('/x', { action: 'approve' }), params);
    expect(res.status).toBe(403);
    expect((await res.json()).error).toMatch(/No growth lead is set/);
    expect(approveProposal).not.toHaveBeenCalled();
  });
});
