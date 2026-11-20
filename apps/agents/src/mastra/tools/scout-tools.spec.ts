import { describe, expect, it } from 'vitest';
import { sampleSearchIndex, searchSample } from './mocks/event-search-fixtures';

describe('searchSample', () => {
  it('matches any meaningful word of the query', () => {
    const names = searchSample(sampleSearchIndex(), 'insurtech conference').map((r) => r.name);
    expect(names).toContain('Insurtech Asia Forum');
    expect(names).not.toContain('Manila Food and Beverage Expo');
  });
  it('ignores filler words', () =>
    expect(searchSample(sampleSearchIndex(), 'the and for events')).toEqual([]));
});
