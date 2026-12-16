import { describe, expect, it } from 'vitest';
import { firstDay, pastEventsFromCsv, UNDATED_DAY } from './past-events.js';

const CSV = [
  'Event,Location,Dates (2026),Verdict,Notes',
  'Echelon Singapore 2026,Singapore,Jun 3–4,Worth attending,Category: Conference. Also on Szachi’s list.',
  'Founders Launchpad,,,Good networking',
  'Taiwan Expo,,,Not really',
  ',,,',
  'Sep Summit,Manila,Sep 30–Oct 1,Worth attending,"Category: Summit. Notes, with a comma."',
].join('\n');

describe('firstDay (SCOUT-PAST-001)', () => {
  it('reads the first day of the sheet dates', () => {
    expect(firstDay('Jun 3–4')).toBe('2026-06-03');
    expect(firstDay('Sep 30–Oct 1')).toBe('2026-09-30');
    expect(firstDay('Nov 10')).toBe('2026-11-10');
  });

  it('gives null when there is no readable date', () => {
    expect(firstDay('')).toBeNull();
    expect(firstDay('Sometime in the autumn')).toBeNull();
  });
});

describe('pastEventsFromCsv (SCOUT-PAST-001)', () => {
  it('maps the verdicts to ratings and skips blank rows', () => {
    const rows = pastEventsFromCsv(CSV);
    expect(rows.map((r) => [r.name, r.rating])).toEqual([
      ['Echelon Singapore 2026', 'high'],
      ['Founders Launchpad', 'medium'],
      ['Taiwan Expo', 'low'],
      ['Sep Summit', 'high'],
    ]);
  });

  it('dates what it can and keeps the rest on the placeholder day, flagged', () => {
    const [dated, undated] = pastEventsFromCsv(CSV);
    expect(dated).toMatchObject({ startsOn: '2026-06-03', dateKnown: true });
    expect(undated).toMatchObject({ startsOn: UNDATED_DAY, dateKnown: false });
  });

  it('takes the event type from the notes, and marks the source as the sheet', () => {
    const [echelon, , , sep] = pastEventsFromCsv(CSV);
    expect(echelon).toMatchObject({ eventType: 'Conference', source: 'sheet', city: 'Singapore' });
    expect(sep).toMatchObject({ eventType: 'Summit', city: 'Manila' });
    expect(pastEventsFromCsv(CSV)[1]).toMatchObject({ eventType: 'Event', city: 'Not stated' });
  });

  it('refuses a verdict it does not know, rather than guessing', () => {
    expect(() => pastEventsFromCsv('Event,Verdict\nSomething,Maybe')).toThrow(
      /Unknown verdict "Maybe"/,
    );
  });

  it('refuses a tab without the Event and Verdict columns', () => {
    expect(() => pastEventsFromCsv('Name,Result\nSomething,Worth attending')).toThrow(
      /needs "Event" and "Verdict" columns/,
    );
  });
});
