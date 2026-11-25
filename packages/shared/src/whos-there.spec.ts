import { describe, expect, it } from 'vitest';
import { pagesFromOrganic, realPageUrl } from './event-search.js';
import {
  entriesFromMentions,
  htmlToText,
  lookupQueries,
  isTargetCompany,
  normalizeCompany,
  safePageUrl,
  sortEntries,
  targetsMentioned,
  type PresenceEntry,
} from './whos-there.js';

describe('company names', () => {
  it('drops punctuation and legal suffixes', () => {
    expect(normalizeCompany('The Bank of the Philippine Islands, Inc.')).toBe(
      'bank of the philippine islands',
    );
    expect(normalizeCompany('Pru Life U.K.')).toBe('pru life u k');
  });

  it('matches targets by name or whole words inside a longer name', () => {
    const targets = ['BPI', 'GCash', 'Maya'];
    expect(isTargetCompany('Bank of the Philippine Islands (BPI)', targets)).toBe(true);
    expect(isTargetCompany('gcash', targets)).toBe(true);
    expect(isTargetCompany('Maya Bank, Inc.', targets)).toBe(true);
    expect(isTargetCompany('Mayan Treasures', targets)).toBe(false);
    expect(isTargetCompany('Security Bank', targets)).toBe(false);
  });

  it('finds targets named in text, as whole words only', () => {
    expect(
      targetsMentioned('Speakers from GCash and UnionBank; Mayan art', [
        'GCash',
        'UnionBank',
        'Maya',
      ]),
    ).toEqual(['GCash', 'UnionBank']);
  });
});

describe('safePageUrl', () => {
  it('allows public http(s) pages', () =>
    expect(safePageUrl('https://seamless.example/speakers')).toBe(
      'https://seamless.example/speakers',
    ));
  it('refuses local, private-looking, credentialed and non-web addresses', () => {
    for (const bad of [
      'http://localhost:3000/x',
      'http://127.0.0.1/',
      'http://[::1]/',
      'http://10.0.0.5/admin',
      'http://printer.local/',
      'https://user:pass@example.com/',
      'file:///etc/passwd',
      'javascript:alert(1)',
      'http://intranet/',
    ]) {
      expect(safePageUrl(bad), bad).toBeNull();
    }
  });
});

describe('htmlToText', () => {
  it('keeps readable text and drops scripts, styles and tags', () => {
    const text = htmlToText(
      '<html><style>.x{}</style><script>alert(1)</script><h2>Speakers</h2><p>Ana Cruz &amp; Co</p></html>',
    );
    expect(text).toBe('Speakers\nAna Cruz & Co');
  });
  it('caps the length', () =>
    expect(htmlToText('<p>' + 'a'.repeat(50) + '</p>', 10)).toHaveLength(10));
});

const entry = (over: Partial<PresenceEntry>): PresenceEntry => ({
  company: 'X',
  person: null,
  role: null,
  kind: 'speaker',
  sourceUrl: 'https://e.example',
  target: false,
  fitsProfile: false,
  why: null,
  ...over,
});

describe('sortEntries', () => {
  it('puts target accounts first, then companies that fit, then by role', () => {
    const sorted = sortEntries([
      entry({ company: 'Sponsor Co', kind: 'sponsor' }),
      entry({ company: 'Fit Co', fitsProfile: true, kind: 'exhibitor' }),
      entry({ company: 'Target Co', target: true, kind: 'sponsor' }),
      entry({ company: 'Speaker Co', kind: 'speaker' }),
    ]);
    expect(sorted.map((e) => e.company)).toEqual([
      'Target Co',
      'Fit Co',
      'Speaker Co',
      'Sponsor Co',
    ]);
  });
});

describe('fallback without AI', () => {
  it('lists each target named on a found page once, as a mention with its source', () => {
    const entries = entriesFromMentions(
      [
        {
          title: 'SEAMLESS speakers',
          url: 'https://a.example',
          snippet: 'Hear from GCash and BPI',
        },
        { title: 'Sponsors', url: 'https://b.example', snippet: 'GCash is a sponsor' },
      ],
      ['GCash', 'BPI', 'Maya'],
    );
    expect(entries.map((e) => [e.company, e.kind, e.sourceUrl, e.target])).toEqual([
      ['GCash', 'mentioned', 'https://a.example', true],
      ['BPI', 'mentioned', 'https://a.example', true],
    ]);
  });

  it('keeps only http(s) web results, at most 8', () => {
    const pages = pagesFromOrganic([
      { title: 'Good', link: 'https://e.example/a', snippet: 's' },
      { title: 'Bad', link: 'javascript:alert(1)' },
      { title: '', link: 'https://e.example/b' },
      ...Array.from({ length: 10 }, (_, i) => ({ title: `T${i}`, link: `https://e.example/${i}` })),
    ]);
    expect(pages[0]).toEqual({ title: 'Good', url: 'https://e.example/a', snippet: 's' });
    expect(pages).toHaveLength(8);
  });
});

describe('lookupQueries', () => {
  it('adds the city and year so a common-word name finds the right event', () => {
    expect(
      lookupQueries({ name: 'SEAMLESS', city: 'Singapore, Singapore', startsOn: '2027-02-01' }),
    ).toEqual([
      '"SEAMLESS" Singapore 2027 speakers',
      '"SEAMLESS" Singapore 2027 sponsors exhibitors',
    ]);
    expect(
      lookupQueries({ name: 'Open Finance Webinar', city: 'Online', startsOn: '2026-12-03' })[0],
    ).toBe('"Open Finance Webinar" 2026 speakers');
  });
});

describe('realPageUrl', () => {
  it('unwraps Google redirect links and drops other Google links', () => {
    expect(realPageUrl('https://www.google.com/url?q=https://seamless.example/sponsors&sa=U')).toBe(
      'https://seamless.example/sponsors',
    );
    expect(realPageUrl('https://www.google.com/search?q=seamless')).toBeNull();
    expect(realPageUrl('https://www.terrapinn.com/exhibition/seamless')).toBe(
      'https://www.terrapinn.com/exhibition/seamless',
    );
  });
});
