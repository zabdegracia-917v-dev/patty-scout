import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../app/lib/auth', () => ({ getSignedInUser: vi.fn() }));
vi.mock('../app/lib/scout-db', () => ({ scoutDb: vi.fn() }));
vi.mock('../app/lib/a2a-client', () => ({ callAgent: vi.fn() }));
vi.mock('../app/lib/agent-context', () => ({ resourceIdFor: () => 'r1' }));
const webSearch = vi.fn();
vi.mock('../app/lib/event-search', () => ({ webEventSearch: () => ({ webSearch }) }));
vi.mock('@precast/shared', async (orig) => {
  const real = await orig<typeof import('@precast/shared')>();
  return {
    ...real,
    getEvent: vi.fn(),
    getInputSheet: vi.fn(),
    startLookup: vi.fn(),
    getLookup: vi.fn(),
    addLookupPages: vi.fn(),
    useLookupAllowance: vi.fn(),
    finishLookup: vi.fn(),
    failLookup: vi.fn(),
  };
});

import {
  failLookup,
  finishLookup,
  getEvent,
  getInputSheet,
  getLookup,
  startLookup,
  useLookupAllowance,
} from '@precast/shared';
import { POST } from '../app/api/events/[id]/whos-there/route';
import { callAgent } from '../app/lib/a2a-client';
import { getSignedInUser } from '../app/lib/auth';
import { scoutDb } from '../app/lib/scout-db';

const ID = '11111111-2222-3333-4444-555555555555';
const post = () =>
  POST(new Request(`http://localhost/api/events/${ID}/whos-there`, { method: 'POST' }), {
    params: Promise.resolve({ id: ID }),
  });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getSignedInUser).mockResolvedValue({ id: 'u1', email: 'p@team.example', name: 'P' });
  vi.mocked(scoutDb).mockResolvedValue({} as never);
  vi.mocked(getEvent).mockResolvedValue({
    id: ID,
    name: 'SEAMLESS',
    city: 'Singapore, Singapore',
    startsOn: '2027-02-01',
  } as never);
  vi.mocked(startLookup).mockResolvedValue(true);
});

describe('POST /api/events/:id/whos-there', () => {
  it('refuses someone not signed in', async () => {
    vi.mocked(getSignedInUser).mockResolvedValue(null);
    expect((await post()).status).toBe(401);
  });

  it('runs one lookup per event at a time', async () => {
    vi.mocked(startLookup).mockResolvedValue(false);
    expect((await post()).status).toBe(409);
    expect(callAgent).not.toHaveBeenCalled();
  });

  it('asks Scout with only the event id and returns what it saved', async () => {
    vi.mocked(callAgent).mockResolvedValue({ ok: true, text: 'done' } as never);
    vi.mocked(getLookup).mockResolvedValue({ status: 'done', entries: [] } as never);
    const res = await post();
    expect(res.status).toBe(200);
    expect(vi.mocked(callAgent).mock.calls[0]![1]).toBe(`Find who is at event ${ID}.`);
    expect(webSearch).not.toHaveBeenCalled();
  });

  it('falls back to pages and target mentions when Scout does not answer', async () => {
    vi.mocked(callAgent).mockResolvedValue({ ok: false, status: 502 } as never);
    vi.mocked(useLookupAllowance).mockResolvedValue(true);
    vi.mocked(getInputSheet).mockResolvedValue({ targetCompanies: ['GCash'] } as never);
    webSearch.mockResolvedValue([]);
    vi.mocked(getLookup)
      .mockResolvedValueOnce({ status: 'running', pages: [] } as never)
      .mockResolvedValueOnce({
        status: 'running',
        pages: [{ title: 'SEAMLESS speakers', url: 'https://a.example', snippet: 'GCash keynote' }],
      } as never);
    vi.mocked(finishLookup).mockResolvedValue({ status: 'done', mode: 'keywords' } as never);
    const res = await post();
    expect(await res.json()).toMatchObject({ keywordsOnly: true });
    expect(webSearch.mock.calls.map((c) => c[0])).toEqual([
      '"SEAMLESS" Singapore 2027 speakers',
      '"SEAMLESS" Singapore 2027 sponsors exhibitors',
    ]);
    const [, , mode, entries] = vi.mocked(finishLookup).mock.calls[0]!;
    expect(mode).toBe('keywords');
    expect(entries).toMatchObject([{ company: 'GCash', kind: 'mentioned', target: true }]);
  });

  it('gives the earlier result back when the fallback fails', async () => {
    vi.mocked(callAgent).mockResolvedValue({ ok: false, status: 502 } as never);
    vi.mocked(getLookup).mockResolvedValue({ status: 'running', pages: [] } as never);
    vi.mocked(useLookupAllowance).mockResolvedValue(true);
    vi.mocked(getInputSheet).mockResolvedValue(null);
    webSearch.mockRejectedValue(
      new Error('Web search failed: the SearchApi searches are used up.'),
    );
    const res = await post();
    expect(res.status).toBe(502);
    expect((await res.json()).error).toMatch(/used up/);
    expect(failLookup).toHaveBeenCalledWith({}, ID);
  });
});
