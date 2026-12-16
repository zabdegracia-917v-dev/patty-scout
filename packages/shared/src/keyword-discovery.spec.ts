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

describe('buildKeywordSearches with past ratings (SCOUT-KEYWORDS-002)', () => {
  const stat = (key: string, average: number, rated: number) => ({
    key,
    average,
    rated,
    attended: 0,
  });
  const none = { byEventType: [], byIndustry: [] };

  it('is the input sheet’s searches alone when there are no past ratings', () => {
    expect(buildKeywordSearches(sheet, none).map((s) => s.query)).toEqual(
      buildKeywordSearches(sheet).map((s) => s.query),
    );
  });

  it('adds up to two searches from well-rated types and industries, and keeps the total at the cap', () => {
    const searches = buildKeywordSearches(sheet, {
      byEventType: [stat('Summit', 2.8, 4)],
      byIndustry: [stat('Fintech', 2.6, 3)],
    });
    expect(searches).toHaveLength(MAX_KEYWORD_SEARCHES);
    expect(searches.slice(-2).map((s) => s.query)).toEqual([
      'summit in Metro Manila',
      'fintech events in Metro Manila',
    ]);
    expect(searches[0]!.query).toBe('conferences in Metro Manila');
    expect(searches[2]!.why).toMatch(/rated Summit events 2\.8 on average across 4 rated/);
  });

  it('never searches for a low-rated type, or one with too few ratings', () => {
    const searches = buildKeywordSearches(sheet, {
      byEventType: [stat('Trade show', 1.2, 5), stat('Expo', 3, 1)],
      byIndustry: [stat('Telco', 1.5, 4)],
    });
    expect(searches.map((s) => s.query).join(' ')).not.toMatch(/trade show|expo|telco/);
    expect(searches).toHaveLength(MAX_KEYWORD_SEARCHES);
  });
});
