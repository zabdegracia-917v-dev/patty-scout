import { describe, expect, it } from 'vitest';
import { buildKeywordSearches } from './keyword-discovery.js';
import { runKeywordDiscovery } from './keyword-discovery.js';
import type { EventSearch, SearchHit } from './event-search.js';
import { inputSheetFromCsv, type Queryable } from './index.js';

/**
 * DUMMY-E2E-1 — one discovery run, end to end, on dummy data and no network or database.
 *
 * The chain: a dummy input sheet (CSV, as the Google Sheet exports it) → the searches it
 * makes → a fake search that returns fixed dummy events → matching, the upcoming-date filter,
 * duplicate skipping → the events tracker (an in-memory table) and the run's counters.
 * A second run over the same events must add nothing. A failing search must not stop the run.
 */

const DUMMY_SHEET_CSV = [
  'Setting,Value',
  'Event types,"Summit, Webinar, Expo"',
  'Industries,"Lending, Remittance, Wealth management, Healthcare"',
  'Client profiles,Heads of marketing and growth at Philippine lenders and remittance firms.',
  'Regions,"Makati, Davao, Hong Kong"',
  'Months ahead,6',
  'Companies we want to meet,"Metrobank, Landbank, Xendit"',
  'Max ticket (PHP),3000',
  'Spend rules,Attend when the ticket is PHP 3000 or less.',
].join('\n');

const NOW = new Date('2026-12-16T00:00:00Z');

/** Dummy search results. The same list comes back for every query, so repeats test dedupe. */
const DUMMY_EVENTS: SearchHit[] = [
  {
    resultId: 'dummy-1',
    name: 'Lending Innovation Summit',
    url: 'https://example.test/lending-summit',
    source: 'google',
    startsOn: '2027-02-10',
    endsOn: '2027-02-10',
    city: 'Makati City, Philippines',
    format: 'in_person',
    organizer: 'Dummy Events Co',
    ticketCost: 'PHP 2,500',
    description: 'A dummy summit for lenders.',
  },
  {
    resultId: 'dummy-2',
    name: 'Remittance Expo Manila',
    url: 'https://example.test/remittance-expo',
    source: 'google',
    startsOn: '2027-03-05',
    endsOn: '2027-03-05',
    city: 'Pasay City, Philippines',
    format: 'in_person',
    organizer: 'Dummy Events Co',
    ticketCost: 'PHP 4,000',
    description: 'A dummy expo for remittance firms.',
  },
  {
    // Same event as above, found again: must be skipped as a duplicate.
    resultId: 'dummy-1-again',
    name: 'Lending Innovation Summit',
    url: 'https://example.test/lending-summit',
    source: 'google',
    startsOn: '2027-02-10',
    endsOn: '2027-02-10',
    city: 'Makati City, Philippines',
    format: 'in_person',
    organizer: 'Dummy Events Co',
    ticketCost: 'PHP 2,500',
    description: 'A dummy summit for lenders.',
  },
  {
    // Already over: must be left out by the months-ahead window.
    resultId: 'dummy-old',
    name: 'Old Lending Summit',
    url: null,
    source: 'google',
    startsOn: '2026-06-01',
    endsOn: null,
    city: 'Makati City, Philippines',
    format: 'in_person',
    organizer: null,
    ticketCost: null,
    description: '',
  },
  {
    // Not a match for the sheet: must not be saved.
    resultId: 'dummy-wedding',
    name: 'Wedding Planning Day',
    url: null,
    source: 'google',
    startsOn: '2027-02-14',
    endsOn: null,
    city: 'Davao City, Philippines',
    format: 'in_person',
    organizer: null,
    ticketCost: null,
    description: 'Category: Business.',
  },
];

/** An in-memory stand-in for the database: the event table and the run's counters. */
function fakeDb() {
  const events: { event_key: string; name: string; starts_on: string }[] = [];
  const runs = new Map<string, { added: number; duplicates: number; failures: unknown[] }>();
  const run = (id: string) => {
    if (!runs.has(id)) runs.set(id, { added: 0, duplicates: 0, failures: [] });
    return runs.get(id)!;
  };
  const db: Queryable = {
    async query<R = unknown>(text: string, values: unknown[] = []) {
      const sql = text.replace(/\s+/g, ' ').trim();
      if (sql.startsWith('SELECT name, starts_on FROM')) {
        const rows = events
          .filter((x) => x.starts_on === values[0])
          .map((x) => ({ name: x.name, starts_on: x.starts_on }));
        return { rows: rows as R[] };
      }
      if (/INSERT INTO \S+\.event /.test(sql)) {
        const key = values[0] as string;
        if (events.some((x) => x.event_key === key)) return { rows: [] as R[] };
        events.push({ event_key: key, name: values[1] as string, starts_on: values[6] as string });
        return { rows: [{ id: key }] as R[] };
      }
      if (/UPDATE \S+\.run SET added = added \+ 1/.test(sql)) {
        run(values[0] as string).added += 1;
      } else if (/UPDATE \S+\.run SET duplicates = duplicates \+ 1/.test(sql)) {
        run(values[0] as string).duplicates += 1;
      } else if (/failures = failures \|\|/.test(sql)) {
        run(values[0] as string).failures.push(JSON.parse(values[1] as string));
      }
      return { rows: [] as R[] };
    },
  };
  return { db, events, run };
}

/** A dummy search: returns the fixed events, except that the first query fails. */
function dummySearch(failFirst: boolean): EventSearch {
  let calls = 0;
  return {
    provider: 'sample',
    async search() {
      calls += 1;
      if (failFirst && calls === 1) throw new Error('Dummy search outage');
      return DUMMY_EVENTS.map((e) => ({ ...e }));
    },
    async webSearch() {
      return [];
    },
  };
}

describe('DUMMY-E2E-1 — one discovery run on dummy data', () => {
  const sheet = inputSheetFromCsv(DUMMY_SHEET_CSV);

  it('reads the dummy sheet and makes searches from it', () => {
    expect(sheet.industries).toEqual(['Lending', 'Remittance', 'Wealth management', 'Healthcare']);
    expect(sheet.maxTicketPhp).toBe(3000);
    const searches = buildKeywordSearches(sheet);
    expect(searches.length).toBeGreaterThan(0);
    expect(searches.every((s) => s.query.length > 0)).toBe(true);
  });

  it('saves the matching upcoming events once, skips duplicates, and counts the run', async () => {
    const sheet = inputSheetFromCsv(DUMMY_SHEET_CSV);
    const { db, events, run } = fakeDb();

    const result = await runKeywordDiscovery(db, 'run-1', sheet, dummySearch(false), NOW);

    const names = events.map((e) => e.name);
    expect(names).toContain('Lending Innovation Summit');
    expect(names.filter((n) => n === 'Lending Innovation Summit')).toHaveLength(1);
    expect(names).not.toContain('Old Lending Summit');
    expect(names).not.toContain('Wedding Planning Day');
    expect(result.added).toBe(events.length);
    expect(result.duplicates).toBeGreaterThan(0);
    expect(run('run-1').added).toBe(result.added);
    expect(run('run-1').duplicates).toBe(result.duplicates);
  });

  it('adds nothing when the same events are found again on a later run', async () => {
    const sheet = inputSheetFromCsv(DUMMY_SHEET_CSV);
    const { db, events } = fakeDb();
    const first = await runKeywordDiscovery(db, 'run-1', sheet, dummySearch(false), NOW);
    const countAfterFirst = events.length;

    const second = await runKeywordDiscovery(db, 'run-2', sheet, dummySearch(false), NOW);

    expect(first.added).toBeGreaterThan(0);
    expect(second.added).toBe(0);
    expect(events.length).toBe(countAfterFirst);
  });

  it('keeps going and records the failure when one search fails', async () => {
    const sheet = inputSheetFromCsv(DUMMY_SHEET_CSV);
    const { db, events, run } = fakeDb();

    const result = await runKeywordDiscovery(db, 'run-3', sheet, dummySearch(true), NOW);

    expect(result.failed).toBe(1);
    expect(run('run-3').failures).toHaveLength(1);
    expect(events.map((e) => e.name)).toContain('Lending Innovation Summit');
  });
});
