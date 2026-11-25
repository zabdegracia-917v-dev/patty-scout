import { describe, expect, it } from 'vitest';
import { buildKeywordSearches, keywordMatch, MAX_KEYWORD_SEARCHES } from './keyword-discovery.js';
import { SAMPLE_INPUT_SHEET, type FoundEvent } from './scout.js';

const sheet = SAMPLE_INPUT_SHEET; // Banking, Fintech, Insurance, Telco · Metro Manila, Cebu, Singapore

const ev = (over: Partial<FoundEvent>): FoundEvent => ({
  name: 'Event',
  url: null,
  source: 'google',
  startsOn: '2026-12-10',
  endsOn: null,
  city: 'Cebu City, Philippines',
  format: 'in_person',
  organizer: null,
  ticketCost: null,
  description: '',
  ...over,
});

describe('buildKeywordSearches', () => {
  it('makes a few broad searches with a place, never more than the cap', () => {
    const searches = buildKeywordSearches(sheet);
    expect(searches.map((s) => s.query)).toEqual([
      'conferences in Metro Manila',
      'conferences in Cebu',
      'conferences in Singapore',
      'business events in Metro Manila',
    ]);
    expect(searches.length).toBeLessThanOrEqual(MAX_KEYWORD_SEARCHES);
    expect(searches.every((s) => s.why.includes('no AI'))).toBe(true);
  });
});

describe('keywordMatch', () => {
  it('scores an industry match highest, with type and region, capped at 80', () => {
    const m = keywordMatch(
      ev({ name: 'Digital Payments Summit', city: 'Makati City, Philippines' }),
      sheet,
    );
    expect(m).toMatchObject({ score: 80, eventType: 'Summit', industries: ['Fintech'] });
    expect(m?.why).toMatch(/^Matched by keywords, not reviewed by Scout: it mentions Fintech/);
    expect(m?.why).toContain('is in Makati City');
    expect(m?.spendCase).toMatch(/^Not assessed/);
  });

  it('accepts general business or tech events of a wanted type, at a lower score', () => {
    const m = keywordMatch(ev({ name: 'Philippine Tech Show', city: 'Pasay City' }), sheet);
    expect(m).toMatchObject({
      score: 60,
      eventType: 'Trade show',
      industries: ['General business'],
    });
  });

  it('ignores business words outside the name, and business workshops', () => {
    expect(
      keywordMatch(ev({ name: 'Wedding Planning Day', description: 'Category: Business.' }), sheet),
    ).toBeNull();
    expect(keywordMatch(ev({ name: 'Effective Business Writing Workshop' }), sheet)).toBeNull();
  });

  it('leaves out concerts, socials and academic conference series', () => {
    expect(keywordMatch(ev({ name: 'Sound For Good: The Alternative' }), sheet)).toBeNull();
    expect(keywordMatch(ev({ name: 'Asian-Friendly Social Meetup' }), sheet)).toBeNull();
    expect(
      keywordMatch(ev({ name: 'International Conference on Economic Reform and Growth' }), sheet),
    ).toBeNull();
  });

  it('matches whole words only', () => {
    // "bank" inside "Bankside" is not banking.
    expect(keywordMatch(ev({ name: 'Bankside Food Fair' }), sheet)).toBeNull();
  });
});
