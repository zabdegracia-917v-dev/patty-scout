import { parseCsv } from './sheets.js';
import type { EventDetails, Relevance } from './scout.js';

/**
 * The "Past events" tab of the Growth sheet, read for a one-time import. Its verdicts become
 * ratings: "Worth attending" is high, "Good networking" medium, "Not really" low.
 */
export const PAST_VERDICT_RATING: Record<string, Relevance> = {
  'worth attending': 'high',
  'good networking': 'medium',
  'not really': 'low',
};

/** The year the past events happened in (the tab's "Dates (2026)" column). */
export const PAST_EVENT_YEAR = 2026;

/** Used when the sheet gives no date: the event is kept, dated the first day of the year. */
export const UNDATED_DAY = `${PAST_EVENT_YEAR}-01-01`;

export interface PastEventRow extends EventDetails {
  rating: Relevance;
  /** False when the sheet gave no date, so the event is dated `UNDATED_DAY`. */
  dateKnown: boolean;
  verdict: string;
}

const MONTHS: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

/** The first day of a sheet date such as "Jun 3–4", "Sep 30–Oct 1" or "Nov 10", or null. */
export function firstDay(text: string): string | null {
  const m = /^\s*([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})\b/.exec(text);
  if (!m) return null;
  const month = MONTHS[m[1]!.toLowerCase()];
  return month ? `${PAST_EVENT_YEAR}-${month}-${m[2]!.padStart(2, '0')}` : null;
}

/**
 * Read the Past events tab (as CSV) into events ready to save. Rows with no name are skipped.
 * A verdict that is not one of the three known ones is an error, so nothing is guessed.
 */
export function pastEventsFromCsv(text: string): PastEventRow[] {
  const [header = [], ...body] = parseCsv(text);
  const column = (name: string) =>
    header.findIndex((h) => h.trim().toLowerCase() === name.toLowerCase());
  const iEvent = column('Event');
  const iVerdict = column('Verdict');
  const iLocation = column('Location');
  const iDates = column('Dates (2026)');
  const iNotes = column('Notes');
  if (iEvent < 0 || iVerdict < 0) {
    throw new Error('The Past events tab needs "Event" and "Verdict" columns.');
  }
  const cell = (row: string[], i: number) => (i >= 0 ? (row[i] ?? '').trim() : '');

  const rows: PastEventRow[] = [];
  for (const row of body) {
    const name = cell(row, iEvent);
    if (!name) continue;
    const verdict = cell(row, iVerdict);
    const rating = PAST_VERDICT_RATING[verdict.toLowerCase()];
    if (!rating) throw new Error(`Unknown verdict "${verdict}" for "${name}".`);
    const notes = cell(row, iNotes);
    const day = firstDay(cell(row, iDates));
    const category = /Category:\s*([^.]+)\./.exec(notes)?.[1]?.trim() || 'Event';
    rows.push({
      name,
      url: null,
      source: 'sheet',
      eventType: category,
      industries: [],
      startsOn: day ?? UNDATED_DAY,
      endsOn: null,
      city: cell(row, iLocation) || 'Not stated',
      format: 'in_person',
      organizer: null,
      ticketCost: null,
      description: notes,
      rating,
      dateKnown: day !== null,
      verdict,
    });
  }
  return rows;
}
