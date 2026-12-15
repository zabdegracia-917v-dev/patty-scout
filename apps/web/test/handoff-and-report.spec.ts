import { describe, expect, it, vi } from 'vitest';
import type { DiscoveryRun, Queryable, TrackedEvent } from '@precast/shared';
import { handoffsFrom } from '../app/lib/handoffs';
import { encodeMessage, parseRecipients, sendGmail } from '../app/lib/gmail';
import { sendRunReport } from '../app/lib/run-report';
import { syncInputSheet } from '../app/lib/input-sheet-sync';

function event(over: Partial<TrackedEvent>): TrackedEvent {
  return {
    id: 'e',
    name: 'Event',
    url: 'https://example.com/e',
    city: 'Manila',
    startsOn: '2027-01-10',
    endsOn: '2027-01-10',
    industries: ['Fintech'],
    decision: 'new',
    rating: null,
    attendees: [],
    decidedBy: null,
    ...over,
  } as unknown as TrackedEvent;
}

describe('handoffsFrom (Envoy hand-off)', () => {
  it('lists only events the team decided to attend, soonest first, with attendees', () => {
    const out = handoffsFrom([
      event({ id: 'late', decision: 'attend', startsOn: '2027-03-01' }),
      event({ id: 'skip', decision: 'skip', startsOn: '2027-01-02' }),
      event({ id: 'new', decision: 'new', startsOn: '2027-01-03' }),
      event({
        id: 'early',
        decision: 'attend',
        startsOn: '2027-01-05',
        attendees: [{ name: 'A', email: 'a@example.com' }],
        decidedBy: 'lead@example.com',
      }),
    ]);
    expect(out.map((h) => h.eventId)).toEqual(['early', 'late']);
    expect(out[0].attendees).toEqual([{ name: 'A', email: 'a@example.com' }]);
    expect(out[0].decidedBy).toBe('lead@example.com');
  });

  it('returns an empty list when nothing was picked', () => {
    expect(handoffsFrom([event({ decision: 'new' })])).toEqual([]);
  });
});

describe('sendRunReport', () => {
  const run = {
    id: 'r1',
    status: 'done',
    provider: 'serpapi',
    mode: 'keywords',
    startedBy: 'ops@example.com',
    startedAt: '2027-01-01T00:00:00Z',
    finishedAt: null,
    searches: [],
    found: 10,
    added: 2,
    duplicates: 1,
    reviewed: 0,
    failures: [{ query: 'q', error: 'boom' }],
    summary: 'done',
  } as unknown as DiscoveryRun;
  const none = { slackWebhookUrl: null, gmail: null, emailTo: null };
  const asFetch = (f: (url: string) => Promise<Response>) => vi.fn(f) as unknown as typeof fetch;
  const gmail = { clientId: 'cid', clientSecret: 'secret', refreshToken: 'rt' };

  it('is skipped without a run or without any channel, and sends nothing', async () => {
    const fetchImpl = vi.fn();
    expect(await sendRunReport(null, { fetchImpl, slackWebhookUrl: 'https://hook' })).toBe('skipped');
    expect(await sendRunReport(run, { fetchImpl, ...none })).toBe('skipped');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('posts the report text to the Slack webhook as JSON', async () => {
    const fetchImpl = vi.fn(async () => new Response('ok', { status: 200 }));
    expect(
      await sendRunReport(run, { fetchImpl, ...none, slackWebhookUrl: 'https://hooks.example/x' }),
    ).toBe('sent');
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://hooks.example/x');
    const body = JSON.parse(String(init.body)) as { text: string };
    expect(body.text).toContain('Added 2');
    expect(body.text).toContain('"q": the search service did not answer');
  });

  it('reports failure without throwing when the webhook refuses', async () => {
    const fetchImpl = vi.fn(async () => new Response('no', { status: 500 }));
    await expect(
      sendRunReport(run, { fetchImpl, ...none, slackWebhookUrl: 'https://hooks.example/x' }),
    ).resolves.toBe('failed');
  });

  it('emails the report through Gmail when configured', async () => {
    const calls: string[] = [];
    const fetchImpl = asFetch(async (url: string) => {
      calls.push(url);
      if (url.includes('oauth2')) return new Response(JSON.stringify({ access_token: 'tok' }), { status: 200 });
      return new Response('{}', { status: 200 });
    });
    const outcome = await sendRunReport(run, {
      fetchImpl,
      slackWebhookUrl: null,
      gmail,
      emailTo: 'team@example.com',
    });
    expect(outcome).toBe('sent');
    expect(calls).toEqual([
      'https://oauth2.googleapis.com/token',
      'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    ]);
  });

  it('still sends to Slack when email fails, and says sent', async () => {
    const fetchImpl = asFetch(async (url: string) => {
      if (url.includes('oauth2')) return new Response('{"error":"invalid_grant"}', { status: 400 });
      return new Response('ok', { status: 200 });
    });
    expect(
      await sendRunReport(run, {
        fetchImpl,
        slackWebhookUrl: 'https://hooks.example/x',
        gmail,
        emailTo: 'team@example.com',
      }),
    ).toBe('sent');
  });
});

describe('gmail', () => {
  it('reads one address or a comma-separated list, and flags what looks wrong', () => {
    expect(parseRecipients('growth-team@example.com')).toEqual({
      valid: ['growth-team@example.com'],
      invalid: [],
    });
    expect(parseRecipients(' a@example.com, b@example.com ,')).toEqual({
      valid: ['a@example.com', 'b@example.com'],
      invalid: [],
    });
    expect(parseRecipients('a@example.com, not-an-address')).toEqual({
      valid: ['a@example.com'],
      invalid: ['not-an-address'],
    });
    expect(parseRecipients(undefined)).toEqual({ valid: [], invalid: [] });
  });

  it('puts every recipient in the To header of one message', async () => {
    const seen: string[] = [];
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes('oauth2')) return new Response(JSON.stringify({ access_token: 'tok' }), { status: 200 });
      seen.push(String((JSON.parse(String(init?.body)) as { raw: string }).raw));
      return new Response('{}', { status: 200 });
    }) as unknown as typeof fetch;
    await sendRunReport(
      { id: 'r9', status: 'done', provider: 'serpapi', mode: 'ai', startedBy: 'x', startedAt: 'now', finishedAt: null, searches: [], found: 1, added: 1, duplicates: 0, reviewed: 0, failures: [], summary: null } as unknown as DiscoveryRun,
      { fetchImpl, slackWebhookUrl: null, gmail: { clientId: 'c', clientSecret: 's', refreshToken: 'r' }, emailTo: 'a@example.com, b@example.com' },
    );
    const text = Buffer.from(seen[0], 'base64url').toString('utf8');
    expect(text).toContain('To: a@example.com, b@example.com');
  });

  it('encodes a message as base64url with a UTF-8 subject', () => {
    const raw = encodeMessage('team@example.com', 'Run ✓', 'Body text');
    const text = Buffer.from(raw, 'base64url').toString('utf8');
    expect(text).toContain('To: team@example.com');
    expect(text).toContain(`Subject: =?UTF-8?B?${Buffer.from('Run ✓', 'utf8').toString('base64')}?=`);
    expect(text).toContain(Buffer.from('Body text').toString('base64'));
  });

  it('names a failed sign-in without leaking the secret', async () => {
    const fetchImpl = vi.fn(async () => new Response('{"error":"invalid_grant"}', { status: 400 }));
    await expect(
      sendGmail(
        { clientId: 'c', clientSecret: 'SECRET-VALUE', refreshToken: 'r' },
        { to: 'a@example.com', subject: 's', text: 't' },
        fetchImpl,
      ),
    ).rejects.toThrow(/Gmail sign-in failed \(invalid_grant\)/);
  });
});

describe('syncInputSheet', () => {
  const db = { query: vi.fn() } as unknown as Queryable;

  it('is skipped when no sheet is configured', async () => {
    const fetchImpl = vi.fn();
    expect(await syncInputSheet(db, 'me', fetchImpl, undefined)).toBe('skipped');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('reports a sheet that is not shared, in plain words', async () => {
    const fetchImpl = vi.fn(async () => new Response('', { status: 401 }));
    await expect(
      syncInputSheet(db, 'me', fetchImpl, 'https://docs.google.com/spreadsheets/d/1hFoiicAb6pfqJIZ9TcrHF9XgxwLqUvqXHzAXcOh6Nqs/edit'),
    ).rejects.toThrow(/Anyone with the link/);
  });

  it('starts nothing when the sheet content matches the last synced copy', async () => {
    const csv = 'Setting,Value\n';
    const { createHash } = await import('node:crypto');
    const hash = createHash('sha256').update(csv, 'utf8').digest('hex');
    const hashDb = {
      query: vi.fn(async (sql: string) =>
        sql.includes('sheet_hash') ? { rows: [{ sheet_hash: hash }] } : { rows: [] },
      ),
    } as unknown as Queryable;
    const fetchImpl = vi.fn(async () => new Response(csv, { status: 200 }));
    const outcome = await syncInputSheet(
      hashDb,
      'trigger',
      fetchImpl as unknown as typeof fetch,
      'https://docs.google.com/spreadsheets/d/1hFoiicAb6pfqJIZ9TcrHF9XgxwLqUvqXHzAXcOh6Nqs/edit',
      true,
    );
    expect(outcome).toBe('unchanged');
    const writes = (hashDb.query as unknown as ReturnType<typeof vi.fn>).mock.calls.filter(
      ([sql]) => String(sql).startsWith('INSERT') || String(sql).startsWith('UPDATE'),
    );
    expect(writes).toHaveLength(0);
  });

  it('reports an empty sheet', async () => {
    const fetchImpl = vi.fn(async () => new Response('', { status: 200 }));
    await expect(
      syncInputSheet(db, 'me', fetchImpl, 'https://docs.google.com/spreadsheets/d/1hFoiicAb6pfqJIZ9TcrHF9XgxwLqUvqXHzAXcOh6Nqs/edit'),
    ).rejects.toThrow(/empty/);
  });
});
