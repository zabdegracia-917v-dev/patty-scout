import { describe, expect, it } from 'vitest';
import type { DiscoveryRun, TrackedEvent } from '@precast/shared';
import {
  buildRunEmail,
  cleanNotes,
  escapeHtml,
  formatDateTime,
  formatDay,
  plainFailure,
} from '../app/lib/run-email';
import { encodeMessage } from '../app/lib/gmail';

const run = {
  id: 'run-1',
  status: 'done',
  provider: 'serpapi',
  mode: 'ai',
  startedBy: 'zabdegracia@917ventures.com',
  startedAt: '2026-12-15T06:19:04.451Z',
  finishedAt: '2026-12-15T06:20:00.000Z',
  searches: [],
  found: 17,
  added: 2,
  duplicates: 4,
  reviewed: 0,
  failures: [{ query: 'banking conferences in Manila', error: 'TimeoutError' }],
  summary: '**Summary**\n## Heading\nWikiEXPO runs on 2027-03-17 in `Singapore`.',
} as unknown as DiscoveryRun;

const event = (over: Partial<TrackedEvent>): TrackedEvent =>
  ({
    id: 'e1',
    name: 'WikiEXPO & Friends <Summit>',
    url: 'https://example.com/wiki?x=1&y=2',
    city: 'Singapore',
    startsOn: '2027-03-17',
    endsOn: '2027-03-18',
    score: 85,
    why: 'Regional fintech leaders.',
    spendCase: 'Ticket not listed.',
    runId: 'run-1',
    decision: 'new',
    ...over,
  }) as unknown as TrackedEvent;

describe('readable dates', () => {
  it('shows the run time in Manila time, as a person would write it', () => {
    expect(formatDateTime('2026-12-15T06:19:04.451Z')).toBe('15 Dec 2026, 2:19 PM');
  });

  it('shows a calendar day without shifting it by time zone', () => {
    expect(formatDay('2027-03-17')).toBe('17 Mar 2027');
    expect(formatDay('2027-03-17T00:00:00Z')).toBe('17 Mar 2027');
  });

  it('rewrites ISO dates inside Scout’s notes and removes markdown', () => {
    expect(cleanNotes('**Hi** on 2027-03-17 `x`\n### Title')).toBe('Hi on 17 Mar 2027 x\nTitle');
  });
});

describe('plain-word failures', () => {
  it('says a timeout as a slow search, never with the technical name', () => {
    expect(plainFailure('TimeoutError')).toMatch(/took too long/);
    expect(plainFailure('something odd')).toBe('the search service did not answer');
  });
});

describe('buildRunEmail', () => {
  it('has a subject a person can scan', () => {
    const { subject } = buildRunEmail(run, [], 'http://app.test');
    expect(subject).toBe('Scout: 2 new events added, 1 search failed · 15 Dec 2026');
  });

  it('lists the new events with dates, city, why and spend case', () => {
    const { text, html } = buildRunEmail(run, [event({})], 'http://app.test');
    expect(text).toContain('• WikiEXPO & Friends <Summit>');
    expect(text).toContain('17 Mar 2027 to 18 Mar 2027 · Singapore · score 85/100');
    expect(text).toContain('Why: Regional fintech leaders.');
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(html).toContain('WikiEXPO &amp; Friends &lt;Summit&gt;');
    expect(html).toContain('href="https://example.com/wiki?x=1&amp;y=2"');
  });

  it('keeps only this run’s events', () => {
    const { text } = buildRunEmail(run, [event({ runId: 'other', name: 'Old one' })], 'http://app.test');
    expect(text).toContain('No new events this run.');
    expect(text).not.toContain('Old one');
  });

  it('shows Scout’s notes only when no events were added', () => {
    const { text } = buildRunEmail(run, [], 'http://app.test');
    expect(text).toContain("SCOUT'S NOTES");
    expect(text).toContain('WikiEXPO runs on 17 Mar 2027 in Singapore.');
  });

  it('names failed searches in plain words', () => {
    const { text } = buildRunEmail(run, [event({})], 'http://app.test');
    expect(text).toContain('• "banking conferences in Manila": the search took too long to answer');
  });
});

describe('encodeMessage with html', () => {
  it('sends a multipart message with both parts', () => {
    const raw = encodeMessage('a@example.com', 'Hi', 'plain part', '<p>html part</p>');
    const text = Buffer.from(raw, 'base64url').toString('utf8');
    expect(text).toContain('multipart/alternative');
    expect(text).toContain(Buffer.from('plain part').toString('base64'));
    expect(text).toContain(Buffer.from('<p>html part</p>').toString('base64'));
  });
});

describe('escapeHtml', () => {
  it('escapes the characters that would break markup', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });
});
