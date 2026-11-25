import { describe, expect, it } from 'vitest';
import {
  applyRuleChanges,
  noOpChanges,
  canAttend,
  csvCell,
  eventKey,
  eventsToCsv,
  isUpcoming,
  pastRelevance,
  safeEventUrl,
  sameEvent,
  type TrackedEvent,
} from './scout.js';

const ev = (over: Partial<TrackedEvent>): TrackedEvent => ({
  id: '1',
  foundVia: 'sample',
  assessedBy: 'scout',
  whosThere: null,
  name: 'Digital Banking Summit',
  url: 'https://events.example/dbs',
  source: 'google',
  eventType: 'Summit',
  industries: ['Banking'],
  startsOn: '2026-12-10',
  endsOn: null,
  city: 'Metro Manila',
  format: 'in_person',
  organizer: null,
  ticketCost: 'PHP 1,000',
  description: 'x',
  score: 80,
  why: 'fits',
  spendCase: 'worth it',
  runId: null,
  rating: null,
  decision: 'new',
  attendees: [],
  decidedBy: null,
  createdAt: '2026-11-20T00:00:00.000Z',
  ...over,
});

describe('duplicates', () => {
  it('keys an event by its address without www, query or trailing slash', () =>
    expect(
      eventKey({ name: 'X', url: 'https://www.Events.example/dbs/?utm=1', startsOn: '2026-12-10' }),
    ).toBe('events.example/dbs'));
  it('keys an event with no address by name and date', () =>
    expect(eventKey({ name: 'Fintech  Meetup!', url: null, startsOn: '2026-12-10' })).toBe(
      'fintech meetup|2026-12-10',
    ));
  it('treats the same name and date on two sites as one event', () => {
    expect(
      sameEvent(
        { name: 'Manila Fintech Meetup: KYC', startsOn: '2026-12-02' },
        { name: 'manila fintech meetup kyc', startsOn: '2026-12-02' },
      ),
    ).toBe(true);
    expect(
      sameEvent({ name: 'A', startsOn: '2026-12-02' }, { name: 'A', startsOn: '2026-12-03' }),
    ).toBe(false);
  });
});

describe('isUpcoming', () => {
  const now = new Date('2026-11-20T08:00:00Z');
  it('keeps today up to N months ahead', () => {
    expect(isUpcoming('2026-11-20', 4, now)).toBe(true);
    expect(isUpcoming('2027-03-20', 4, now)).toBe(true);
  });
  it('drops past events and ones too far ahead', () => {
    expect(isUpcoming('2026-11-19', 4, now)).toBe(false);
    expect(isUpcoming('2027-03-21', 4, now)).toBe(false);
  });
});

describe('canAttend', () => {
  const p = [{ email: 'p@team.example', name: 'P' }];
  it('needs a high or medium rating and someone going', () => {
    expect(canAttend('high', p)).toBe(true);
    expect(canAttend('medium', p)).toBe(true);
    expect(canAttend('low', p)).toBe(false);
    expect(canAttend(null, p)).toBe(false);
    expect(canAttend('high', [])).toBe(false);
  });
});

describe('safeEventUrl', () => {
  it('keeps http(s) only', () => {
    expect(safeEventUrl('https://events.example/x')).toBe('https://events.example/x');
    expect(safeEventUrl('javascript:alert(1)')).toBeNull();
    expect(safeEventUrl('not a url')).toBeNull();
  });
});

describe('pastRelevance', () => {
  it('averages ratings by type and industry, best first, ignoring unrated', () => {
    const r = pastRelevance([
      ev({ eventType: 'Summit', industries: ['Banking'], rating: 'high', decision: 'attend' }),
      ev({ eventType: 'Summit', industries: ['Banking', 'Fintech'], rating: 'medium' }),
      ev({ eventType: 'Webinar', industries: ['Fintech'], rating: 'low' }),
      ev({ eventType: 'Expo', rating: null }),
    ]);
    expect(r.byEventType).toEqual([
      { key: 'Summit', rated: 2, average: 2.5, attended: 1 },
      { key: 'Webinar', rated: 1, average: 1, attended: 0 },
    ]);
    expect(r.byIndustry.map((s) => s.key)).toEqual(['Banking', 'Fintech']);
  });
});

describe('CSV export', () => {
  it('blocks spreadsheet formulas and writes one row per event', () => {
    expect(csvCell('=1+1')).toBe(`"'=1+1"`);
    const lines = eventsToCsv([ev({ attendees: [{ email: 'a@b', name: 'Ana' }] })])
      .trimEnd()
      .split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('"Ana"');
  });
});

describe('playbook changes', () => {
  it('adds new rules, skips repeats, removes exact matches ignoring case and spacing', () => {
    expect(
      applyRuleChanges(
        ['Prefer Metro Manila', 'Skip webinars'],
        [
          { change: 'add', rule: '  Score trade shows lower ', reason: 'x' },
          { change: 'add', rule: 'prefer metro manila', reason: 'x' },
          { change: 'remove', rule: 'skip  WEBINARS', reason: 'x' },
        ],
      ),
    ).toEqual(['Prefer Metro Manila', 'Score trade shows lower']);
  });
  it('finds changes that would do nothing', () => {
    const useless = noOpChanges(
      ['A rule'],
      [
        { change: 'add', rule: 'a rule', reason: 'x' },
        { change: 'remove', rule: 'Not there', reason: 'x' },
        { change: 'add', rule: 'New', reason: 'x' },
      ],
    );
    expect(useless.map((c) => c.rule)).toEqual(['a rule', 'Not there']);
  });
});
