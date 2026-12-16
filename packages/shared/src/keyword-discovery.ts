/**
 * Discovery without AI — the demo floor when Scout's model does not answer (for example
 * while the AgentBase credit balance is below zero).
 *
 * It builds broad searches from the input sheet, runs them through the same event search
 * as Scout, and adds events whose text mentions the team's industries (or general business
 * and tech words). Every event it adds says plainly that keywords matched it and Scout did
 * not review it; scores are capped at 80 and the spend is never assessed.
 */

import type { EventSearch } from './event-search.js';
import {
  appendEvent,
  cacheResults,
  isUpcoming,
  listEvents,
  pastRelevance,
  recordFailure,
  recordSeen,
  saveSearches,
  eventKey,
  type FoundEvent,
  type InputSheet,
  type KeywordSearch,
  type Queryable,
  type RelevanceStat,
} from './scout.js';
import { resultIdFor } from './event-search.js';

/** Most searches one keyword run makes (each one uses a search credit). */
export const MAX_KEYWORD_SEARCHES = 4;
/** A keyword match is never scored as confidently as a reviewed one. */
export const KEYWORD_SCORE_CAP = 80;

/** A type or industry counts as liked once the team has rated this many events with it… */
export const PAST_MIN_RATED = 2;
/** …and its average rating (1 low, 2 medium, 3 high) is at least this. */
export const PAST_MIN_AVERAGE = 2.5;
/** Most searches one run takes from past ratings; the rest come from the input sheet. */
export const MAX_PAST_SEARCHES = 2;

/** The team's past ratings, as `pastRelevance` gives them. */
export interface PastSignals {
  byEventType: RelevanceStat[];
  byIndustry: RelevanceStat[];
}

/** Broad searches, because Google Events returns nothing for narrow ones. */
function sheetSearches(sheet: InputSheet): KeywordSearch[] {
  const regions = sheet.regions.map((r) => r.trim()).filter(Boolean);
  const searches: KeywordSearch[] = regions.slice(0, 3).map((r) => ({
    query: `conferences in ${r}`,
    why: 'Built from the input sheet’s regions (no AI).',
  }));
  if (regions[0]) {
    searches.push({
      query: `business events in ${regions[0]}`,
      why: 'Built from the input sheet’s first region (no AI).',
    });
  }
  return searches;
}

/**
 * Searches for the event types and industries the team rated well, in the first region.
 * Event types come first, then industries; each stat must have enough ratings and a high
 * enough average. Low-rated types and industries are never searched for.
 */
export function pastSearches(past: PastSignals, sheet: InputSheet): KeywordSearch[] {
  const region = sheet.regions.map((r) => r.trim()).find(Boolean);
  if (!region) return [];
  const liked = (stats: RelevanceStat[]) =>
    stats
      .filter((s) => s.rated >= PAST_MIN_RATED && s.average >= PAST_MIN_AVERAGE)
      .sort((a, b) => b.average - a.average || b.rated - a.rated);
  const why = (s: RelevanceStat) =>
    `Built from past ratings (no AI): the team rated ${s.key} events ${s.average.toFixed(1)} ` +
    `on average across ${s.rated} rated (1 low, 3 high).`;
  const searches: KeywordSearch[] = [
    ...liked(past.byEventType).map((s) => ({
      query: `${s.key.toLowerCase()} in ${region}`,
      why: why(s),
    })),
    ...liked(past.byIndustry).map((s) => ({
      query: `${s.key.toLowerCase()} events in ${region}`,
      why: why(s),
    })),
  ];
  return searches.slice(0, MAX_PAST_SEARCHES);
}

/**
 * The searches for one run, at most MAX_KEYWORD_SEARCHES. With past ratings, up to
 * MAX_PAST_SEARCHES come from them and the input sheet fills the rest. Without any, the
 * searches are the input sheet's alone, as before.
 */
export function buildKeywordSearches(sheet: InputSheet, past?: PastSignals): KeywordSearch[] {
  const fromPast = past ? pastSearches(past, sheet) : [];
  const fromSheet = sheetSearches(sheet).slice(0, MAX_KEYWORD_SEARCHES - fromPast.length);
  return [...fromSheet, ...fromPast];
}

/** Words that count as a mention of an industry, beyond its own name. */
const INDUSTRY_WORDS: Record<string, string[]> = {
  banking: ['bank', 'banking', 'banker'],
  fintech: [
    'fintech',
    'payments',
    'payment',
    'e-wallet',
    'digital finance',
    'financial technology',
  ],
  insurance: ['insurance', 'insurtech', 'insurer'],
  telco: ['telco', 'telecom', 'telecommunications', 'mobile network', '5g'],
};

const EVENT_TYPES: [string, RegExp][] = [
  ['Summit', /\bsummit\b/i],
  ['Conference', /\b(conference|congress|convention)\b/i],
  ['Trade show', /\b(tech show|expo|trade show|exhibition|trade fair)\b/i],
  ['Meetup', /\b(meetup|meet-up|networking)\b/i],
  ['Webinar', /\bwebinar\b/i],
  ['Forum', /\bforum\b/i],
  ['Workshop', /\b(workshop|bootcamp)\b/i],
];

const BUSINESS_WORDS =
  /\b(business|tech|fintech|digital|startups?|entrepreneurs?|artificial intelligence|ai|enterprise|investment|investors?)\b/i;

/** Long-running academic series ("International Conference on …") rarely suit a sales team. */
const ACADEMIC_SERIES = /\binternational conference on\b/i;

/** Cities that count as Metro Manila, so "Makati City" matches a "Metro Manila" region. */
const METRO_MANILA = [
  'manila',
  'makati',
  'taguig',
  'pasay',
  'quezon city',
  'pasig',
  'mandaluyong',
  'parañaque',
  'paranaque',
  'san juan',
  'bgc',
];

function wordsFor(industry: string): string[] {
  const key = industry.trim().toLowerCase();
  const known = Object.entries(INDUSTRY_WORDS).find(([k]) => key.includes(k))?.[1] ?? [];
  return [key, ...known];
}

function mentions(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(text);
}

function inRegion(e: FoundEvent, regions: string[]): boolean {
  const place = `${e.city} ${e.name}`.toLowerCase();
  return regions.some((r) => {
    const region = r.trim().toLowerCase();
    if (!region) return false;
    if (place.includes(region)) return true;
    return region.includes('manila') && METRO_MANILA.some((c) => place.includes(c));
  });
}

export interface KeywordMatch {
  score: number;
  eventType: string;
  industries: string[];
  why: string;
  spendCase: string;
}

/** Pure: whether an event matches the input sheet by keywords, and how it is labelled. */
/**
 * The spend note for a keyword match (no AI review): the ticket against the team's limit, said
 * plainly. The first price in the listing is used; "Free" or no price leaves the check open.
 */
export function spendNote(ticket: string | null | undefined, maxTicketPhp: number | null): string {
  const shown = ticket?.trim() || 'not listed';
  const first = ticket?.match(/\d[\d,]*/)?.[0];
  const price = first ? Number(first.replace(/,/g, '')) : NaN;
  const note = 'Not assessed by Scout’s AI (keyword match).';
  if (maxTicketPhp === null) return `${note} Ticket: ${shown}.`;
  const limit = `PHP ${maxTicketPhp.toLocaleString('en-US')}`;
  if (Number.isNaN(price)) return `${note} Ticket: ${shown}. The ${limit} limit could not be checked.`;
  if (price > maxTicketPhp) return `Over the ${limit} ticket limit (ticket: ${shown}). ${note}`;
  return `Within the ${limit} ticket limit (ticket: ${shown}). ${note}`;
}

export function keywordMatch(e: FoundEvent, sheet: InputSheet): KeywordMatch | null {
  const text = `${e.name} ${e.description}`;
  const industries = sheet.industries.filter((i) => wordsFor(i).some((w) => mentions(text, w)));
  const eventType = EVENT_TYPES.find(([, re]) => re.test(text))?.[0] ?? 'Event';
  const typeWanted = sheet.eventTypes.some(
    (t) => t.trim().toLowerCase() === eventType.toLowerCase(),
  );
  // General business words only count in the name (search sources tag many events
  // "Category: Business"), and only for the kinds of event the team goes to.
  const business = BUSINESS_WORDS.exec(e.name)?.[0];
  if (industries.length === 0 && (!business || !typeWanted || ACADEMIC_SERIES.test(e.name))) {
    return null;
  }
  const regionHit = inRegion(e, sheet.regions);

  const score = Math.min(
    KEYWORD_SCORE_CAP,
    (industries.length ? 60 : 40) + (typeWanted ? 10 : 0) + (regionHit ? 10 : 0),
  );
  const reasons = [
    industries.length ? `mentions ${industries.join(', ')}` : `mentions “${business}”`,
    typeWanted ? `is a ${eventType.toLowerCase()}` : '',
    regionHit ? `is in ${e.city}` : '',
  ].filter(Boolean);
  return {
    score,
    eventType,
    industries: industries.length ? industries : ['General business'],
    why: `Matched by keywords, not reviewed by Scout: it ${reasons.join(', ')}.`,
    spendCase: spendNote(e.ticketCost, sheet.maxTicketPhp),
  };
}

export interface KeywordRunResult {
  searches: KeywordSearch[];
  added: number;
  duplicates: number;
  failed: number;
}

/** Run one discovery with keywords only, writing to the run the web app already started. */
export async function runKeywordDiscovery(
  db: Queryable,
  runId: string,
  sheet: InputSheet,
  search: EventSearch,
  now: Date,
): Promise<KeywordRunResult> {
  const past = pastRelevance(await listEvents(db));
  const searches = buildKeywordSearches(sheet, past);
  await saveSearches(db, runId, searches);
  let added = 0;
  let duplicates = 0;
  let failed = 0;
  for (const s of searches) {
    let hits;
    try {
      hits = (await search.search(s.query, now)).filter((h) =>
        isUpcoming(h.startsOn, sheet.monthsAhead, now),
      );
    } catch (err) {
      failed += 1;
      await recordFailure(db, runId, {
        query: s.query,
        source: search.provider === 'sample' ? 'sample events' : 'Google Events',
        error: (err as Error).message,
      });
      continue;
    }
    await cacheResults(
      db,
      runId,
      search.provider,
      Object.fromEntries(hits.map(({ resultId, ...e }) => [resultId ?? resultIdFor(e), e])),
    );
    await recordSeen(db, runId, hits.map(eventKey));
    // A hit is a found event plus its result id, which appendEvent does not store.
    for (const hit of hits) {
      const match = keywordMatch(hit, sheet);
      if (!match) continue;
      const outcome = await appendEvent(db, {
        ...hit,
        ...match,
        runId,
        foundVia: search.provider,
        assessedBy: 'keywords',
      });
      if (outcome === 'added') added += 1;
      else duplicates += 1;
    }
  }
  return { searches, added, duplicates, failed };
}
