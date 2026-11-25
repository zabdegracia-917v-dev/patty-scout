import { describe, expect, it, vi } from 'vitest';

import {
  endDay,
  parseGoogleEvent,
  parseSearchApiEvent,
  resolveDay,
  resolveEventSearch,
  sampleSearch,
  searchApiSearch,
  serpApiSearch,
  withBackup,
} from './event-search.js';

const now = new Date('2026-11-20T08:00:00Z');

describe('reading Google’s dates', () => {
  it('uses this year, or next year once the date is over a month past', () => {
    expect(resolveDay('Dec 7', now)).toBe('2026-12-07');
    expect(resolveDay('Oct 25', now)).toBe('2026-10-25');
    expect(resolveDay('Feb 3', now)).toBe('2027-02-03');
    expect(resolveDay('Sat, Jan 17', now)).toBe('2027-01-17');
  });
  it('takes the year from the text when it is there', () =>
    expect(resolveDay('Mar 4', now, 2028)).toBe('2028-03-04'));
  it('rejects text with no date', () => expect(resolveDay('Tomorrow', now)).toBeNull());

  it('reads an end day, never a time range', () => {
    expect(endDay('Thu, Dec 10 – Fri, Dec 11', '2026-12-10', now)).toBe('2026-12-11');
    expect(endDay('Dec 7 – 9', '2026-12-07', now)).toBe('2026-12-09');
    expect(endDay('Sat, Dec 7, 7 – 10 PM', '2026-12-07', now)).toBeNull();
    expect(endDay('Wed, Dec 30 – Fri, Jan 1, 2027', '2026-12-30', now)).toBe('2027-01-01');
  });
});

describe('parseGoogleEvent', () => {
  const raw = {
    title: 'Philippine Fintech Festival',
    date: { start_date: 'Dec 10', when: 'Thu, Dec 10 – Fri, Dec 11' },
    address: ['SMX Convention Center, Seashell Ln', 'Pasay, Metro Manila'],
    link: 'https://www.eventbrite.com/e/ph-fintech-festival-123',
    description: 'Two days on payments and digital banking.',
    ticket_info: [{ source: 'Eventbrite', link: 'https://www.eventbrite.com/e/123' }],
    venue: { name: 'SMX Convention Center' },
  };

  it('copies the details the result gives, and nothing else', () => {
    expect(parseGoogleEvent(raw, now)).toEqual({
      name: 'Philippine Fintech Festival',
      url: 'https://www.eventbrite.com/e/ph-fintech-festival-123',
      source: 'eventbrite',
      startsOn: '2026-12-10',
      endsOn: '2026-12-11',
      city: 'Pasay, Metro Manila',
      format: 'in_person',
      organizer: null,
      ticketCost: null,
      description:
        'Venue: SMX Convention Center. SMX Convention Center, Seashell Ln, Pasay, Metro Manila Two days on payments and digital banking.',
    });
  });

  it('spots LinkedIn events and online events', () => {
    const e = parseGoogleEvent(
      {
        title: 'Open Finance Webinar',
        date: { start_date: 'Dec 3' },
        link: 'https://www.linkedin.com/events/123',
        address: [],
      },
      now,
    );
    expect(e).toMatchObject({ source: 'linkedin', format: 'online', city: 'Online' });
  });

  it('drops unsafe links and results with no name or date', () => {
    expect(
      parseGoogleEvent({ ...raw, link: 'javascript:alert(1)', ticket_info: [] }, now)?.url,
    ).toBeNull();
    expect(parseGoogleEvent({ ...raw, title: ' ' }, now)).toBeNull();
    expect(parseGoogleEvent({ ...raw, date: {} }, now)).toBeNull();
  });
});

const KEY = 'secret-key-123';
const reply = (status: number, body: unknown) =>
  vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe('serpApiSearch', () => {
  it('asks Google Events and returns parsed events with stable result ids', async () => {
    const fetchImpl = reply(200, {
      events_results: [
        { title: 'Fintech Meetup', date: { start_date: 'Dec 2' }, address: ['Makati'] },
        { title: 'No date' },
      ],
    });
    const hits = await serpApiSearch(KEY, fetchImpl).search('fintech events in Manila', now);
    const url = new URL(String(fetchImpl.mock.calls[0]![0]));
    expect(url.searchParams.get('engine')).toBe('google_events');
    expect(url.searchParams.get('q')).toBe('fintech events in Manila');
    expect(hits).toHaveLength(1);
    expect(hits[0]!.resultId).toMatch(/^g-[0-9a-f]{10}$/);
  });

  it('treats "no results" as an empty answer, not a failure', async () => {
    const fetchImpl = reply(200, { error: "Google hasn't returned any results for this query." });
    await expect(serpApiSearch(KEY, fetchImpl).search('x events', now)).resolves.toEqual([]);
  });

  it('explains a refused key or used-up searches without ever showing the key', async () => {
    for (const [status, text] of [
      [401, 'key was refused'],
      [429, 'used up'],
    ] as const) {
      const err = await serpApiSearch(KEY, reply(status, {}))
        .search('x events', now)
        .catch((e: Error) => e);
      expect((err as Error).message).toContain(text);
      expect((err as Error).message).not.toContain(KEY);
    }
  });
});

describe('resolveEventSearch (the one choke point)', () => {
  it('prefers SerpApi, then SearchApi, then labelled samples', () => {
    expect(resolveEventSearch({ serpApiKey: 'a', searchApiKey: 'b' }).provider).toBe('serpapi');
    expect(resolveEventSearch({ serpApiKey: '', searchApiKey: 'b' }).provider).toBe('searchapi');
  });

  it('searches live with a key, and falls back to labelled samples without one', () => {
    expect(resolveEventSearch({ serpApiKey: KEY }).provider).toBe('serpapi');
    expect(resolveEventSearch({ serpApiKey: '  ' }).provider).toBe('sample');
    expect(resolveEventSearch({}).provider).toBe('sample');
  });

  it('sample results carry no search keywords or classification', async () => {
    const [first] = await sampleSearch().search('fintech meetup', now);
    expect(first).toBeDefined();
    expect(first).not.toHaveProperty('keywords');
    expect(first).not.toHaveProperty('eventType');
  });
});

describe('parseSearchApiEvent', () => {
  const raw = {
    title: 'Manila Fintech Summit',
    date: 'Thu, Dec 10',
    start_time: 'Dec 10, 9:00 AM',
    address: 'Taguig, Metro Manila',
    venue: 'Shangri-La The Fort',
    link: 'https://www.eventbrite.com/e/manila-fintech-summit-1',
    seller: 'eventbrite.com',
    category: 'Business',
    price: '₱4,500',
  };

  it('reads the date, place, venue and price as SearchApi gives them', () => {
    expect(parseSearchApiEvent(raw, now)).toEqual({
      name: 'Manila Fintech Summit',
      url: 'https://www.eventbrite.com/e/manila-fintech-summit-1',
      source: 'eventbrite',
      startsOn: '2026-12-10',
      endsOn: null,
      city: 'Taguig, Metro Manila',
      format: 'in_person',
      organizer: null,
      ticketCost: '₱4,500',
      description: 'Venue: Shangri-La The Fort. Starts Dec 10, 9:00 AM. Category: Business.',
    });
  });

  it('understands Today and Tomorrow, and free events', () => {
    expect(parseSearchApiEvent({ ...raw, date: 'Today' }, now)?.startsOn).toBe('2026-11-20');
    expect(parseSearchApiEvent({ ...raw, date: 'Tomorrow' }, now)?.startsOn).toBe('2026-11-21');
    expect(parseSearchApiEvent({ ...raw, is_free: true }, now)?.ticketCost).toBe('Free');
  });

  it('drops results with no name or date', () => {
    expect(parseSearchApiEvent({ ...raw, title: '' }, now)).toBeNull();
    expect(parseSearchApiEvent({ title: 'X', date: 'Soon' }, now)).toBeNull();
  });
});

describe('searchApiSearch', () => {
  it('sends the key in a header, never in the address', async () => {
    const fetchImpl = reply(200, { events: [{ title: 'Expo', date: 'Dec 2', address: 'Pasay' }] });
    const hits = await searchApiSearch(KEY, fetchImpl).search('conferences in Manila', now);
    const [url, init] = fetchImpl.mock.calls[0]! as [URL, RequestInit];
    expect(String(url)).not.toContain(KEY);
    expect(new URL(String(url)).searchParams.get('engine')).toBe('google_events');
    expect((init.headers as Record<string, string>).authorization).toBe(`Bearer ${KEY}`);
    expect(hits).toHaveLength(1);
  });

  it('returns nothing for an empty answer, and explains a refused key without showing it', async () => {
    await expect(searchApiSearch(KEY, reply(200, {})).search('x', now)).resolves.toEqual([]);
    const err = await searchApiSearch(KEY, reply(401, {}))
      .search('x', now)
      .catch((e: Error) => e);
    expect((err as Error).message).toContain('SearchApi key was refused');
    expect((err as Error).message).not.toContain(KEY);
  });
});

describe('SerpApi with SearchApi as backup', () => {
  const fake = (provider: 'serpapi' | 'searchapi', behaviour: 'ok' | 'empty' | 'fail') => ({
    provider,
    search: vi.fn(async () => {
      if (behaviour === 'fail') throw new Error(`${provider} failed.`);
      return behaviour === 'ok' ? [{ resultId: provider } as never] : [];
    }),
    webSearch: vi.fn(async () => {
      if (behaviour === 'fail') throw new Error(`${provider} failed.`);
      return [];
    }),
  });

  it('uses SerpApi when it answers, and says so', async () => {
    const serp = fake('serpapi', 'ok');
    const backup = fake('searchapi', 'ok');
    const s = withBackup(serp, backup);
    await s.search('q', now);
    expect(s.provider).toBe('serpapi');
    expect(backup.search).not.toHaveBeenCalled();
  });

  it('does not spend a backup search when SerpApi simply finds nothing', async () => {
    const backup = fake('searchapi', 'ok');
    const s = withBackup(fake('serpapi', 'empty'), backup);
    await expect(s.search('q', now)).resolves.toEqual([]);
    expect(backup.search).not.toHaveBeenCalled();
  });

  it('retries the same search on SearchApi when SerpApi fails, and reports which answered', async () => {
    const onFailover = vi.fn();
    const backup = fake('searchapi', 'ok');
    const s = withBackup(fake('serpapi', 'fail'), backup, onFailover);
    const hits = await s.search('conferences in Manila', now);
    expect(backup.search).toHaveBeenCalledWith('conferences in Manila', now);
    expect(hits).toHaveLength(1);
    expect(s.provider).toBe('searchapi');
    expect(onFailover.mock.calls[0]![0].message).toBe('serpapi failed.');
    await s.webSearch('x');
    expect(backup.webSearch).toHaveBeenCalledWith('x');
  });

  it('names both failures when the backup fails too', async () => {
    const s = withBackup(fake('serpapi', 'fail'), fake('searchapi', 'fail'));
    await expect(s.search('q', now)).rejects.toThrow(
      'serpapi failed. The backup failed too: searchapi failed.',
    );
  });

  it('is what Scout gets when both keys are set', () => {
    expect(resolveEventSearch({ serpApiKey: 'a', searchApiKey: 'b' }).provider).toBe('serpapi');
    expect(resolveEventSearch({ serpApiKey: 'a' }).provider).toBe('serpapi');
  });
});
