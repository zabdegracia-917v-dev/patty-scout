import {
  eventKey,
  safeEventUrl,
  type EventFormat,
  type EventSearchProvider,
  type EventSource,
  type FoundEvent,
} from './scout.js';
import { sampleSearchIndex, searchSample } from './event-samples.js';
import type { WebPage } from './whos-there.js';

/**
 * Scout's event search MODULE (see the capability-modules pattern).
 *
 *   Enhanced: Google Events results through SerpApi (SERPAPI_API_KEY) or, without that,
 *             SearchApi (SEARCHAPI_API_KEY): the same Google data either way. Google's
 *             event listings include Eventbrite pages and LinkedIn events, so LinkedIn is
 *             reached only through Google's index, as the flowchart requires.
 *   Floor:    the sample events, every one labelled as a sample (`foundVia: 'sample'`).
 *
 * `resolveEventSearch()` is the one place that decides which.
 * The key is never logged, returned, or put in an error message.
 */

export interface SearchHit extends FoundEvent {
  resultId: string;
}

export interface EventSearch {
  provider: EventSearchProvider;
  search(query: string, now: Date): Promise<SearchHit[]>;
  /** Ordinary Google web results (title, link, snippet), for finding speaker and sponsor pages. */
  webSearch(query: string): Promise<WebPage[]>;
}

interface OrganicResult {
  title?: string;
  link?: string;
  snippet?: string;
}

/**
 * The real page behind a result link. Google sometimes links to itself
 * (`google.com/url?q=…`); unwrap that, and drop other Google links, which are not the page.
 */
export function realPageUrl(link: string | undefined): string | null {
  const url = safeEventUrl(link);
  if (!url) return null;
  const u = new URL(url);
  if (!/(^|\.)google\.[a-z.]+$/i.test(u.hostname)) return url;
  const inner = u.searchParams.get('url') ?? u.searchParams.get('q');
  const unwrapped = safeEventUrl(inner);
  return unwrapped && !/(^|\.)google\.[a-z.]+$/i.test(new URL(unwrapped).hostname)
    ? unwrapped
    : null;
}

/** Google web results as pages: real http(s) pages only, at most 8. */
export function pagesFromOrganic(results: OrganicResult[] | undefined): WebPage[] {
  const pages: WebPage[] = [];
  for (const r of results ?? []) {
    const url = realPageUrl(r.link);
    if (!url || !r.title?.trim()) continue;
    pages.push({ title: r.title.trim(), url, snippet: (r.snippet ?? '').trim() });
    if (pages.length >= 8) break;
  }
  return pages;
}

/** One web search request, with failures explained in plain words and never the key. */
async function fetchWebResults(
  name: 'SerpApi' | 'SearchApi',
  fetchImpl: typeof fetch,
  url: URL,
  init: RequestInit,
): Promise<WebPage[]> {
  let res: Response;
  try {
    res = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(30_000) });
  } catch (err) {
    throw new Error(`Web search did not answer (${(err as Error).name}).`, { cause: err });
  }
  const body = (await res.json().catch(() => ({}))) as {
    organic_results?: OrganicResult[];
    error?: string;
  };
  if (!res.ok) {
    const reason =
      res.status === 401 || res.status === 403
        ? `the ${name} key was refused`
        : res.status === 429
          ? `the ${name} searches are used up`
          : `${name} answered HTTP ${res.status}`;
    throw new Error(`Web search failed: ${reason}.`);
  }
  if (body.error && !/(hasn't returned any results|no results)/i.test(body.error)) {
    throw new Error(`Web search failed: ${body.error.slice(0, 160)}`);
  }
  return pagesFromOrganic(body.organic_results);
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function iso(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Google shows "Dec 7" with no year. Take the year from the text when it is there;
 * otherwise this year, or next year when the date is more than a month in the past.
 */
export function resolveDay(text: string, now: Date, yearHint?: number): string | null {
  const m = /\b([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})\b/.exec(text);
  if (!m) return null;
  const month = MONTHS.indexOf(m[1]!.toLowerCase());
  const day = Number(m[2]);
  if (month < 0 || day < 1 || day > 31) return null;
  if (yearHint) return iso(yearHint, month, day);
  const thisYear = now.getUTCFullYear();
  const candidate = Date.UTC(thisYear, month, day);
  const monthAgo = now.getTime() - 31 * 86_400_000;
  return iso(candidate < monthAgo ? thisYear + 1 : thisYear, month, day);
}

/** The end day from Google's "when" line, only when it names a day (never a time range). */
export function endDay(when: string, startsOn: string, now: Date): string | null {
  const parts = when.split(/\s+[–-]\s+/);
  if (parts.length < 2) return null;
  const tail = parts.slice(1).join(' – ');
  const yearHint = Number(/\b(20\d\d)\b/.exec(tail)?.[1]) || undefined;
  if (/[A-Za-z]{3}[a-z]*\.?\s+\d{1,2}\b/.test(tail)) {
    const end = resolveDay(tail, now, yearHint);
    return end && end >= startsOn ? end : null;
  }
  // "Dec 7 – 9": a bare day after the dash, with no time in the line.
  const bare = /^(\d{1,2})\b/.exec(tail.trim());
  if (bare && !/\d:\d|\b(am|pm)\b/i.test(when)) {
    const end = `${startsOn.slice(0, 8)}${bare[1]!.padStart(2, '0')}`;
    return end > startsOn ? end : null;
  }
  return null;
}

function sourceOf(url: string | null, ticketSources: string[]): EventSource {
  const all = [url ?? '', ...ticketSources].join(' ').toLowerCase();
  if (all.includes('eventbrite')) return 'eventbrite';
  if (all.includes('linkedin')) return 'linkedin';
  return 'google';
}

function formatOf(text: string): EventFormat {
  if (/\bhybrid\b/i.test(text)) return 'hybrid';
  if (/\b(online|virtual|webinar|zoom|livestream|live stream)\b/i.test(text)) return 'online';
  return 'in_person';
}

/** The parts of one Google Events result Scout reads (as SerpApi returns them). */
export interface GoogleEventResult {
  title?: string;
  date?: { start_date?: string; when?: string };
  address?: string[];
  link?: string;
  description?: string;
  ticket_info?: { source?: string; link?: string }[];
  venue?: { name?: string };
}

/** Pure: one Google Events result as a tracker-ready event, or null when it lacks a name or date. */
export function parseGoogleEvent(r: GoogleEventResult, now: Date): FoundEvent | null {
  const name = r.title?.trim();
  const when = r.date?.when ?? '';
  const yearHint = Number(/\b(20\d\d)\b/.exec(when.split(/\s+[–-]\s+/)[0] ?? '')?.[1]) || undefined;
  const startsOn = resolveDay(r.date?.start_date ?? when, now, yearHint);
  if (!name || !startsOn) return null;
  const tickets = r.ticket_info ?? [];
  const url = safeEventUrl(r.link) ?? safeEventUrl(tickets.find((t) => t.link)?.link) ?? null;
  const address = (r.address ?? []).map((a) => a.trim()).filter(Boolean);
  const venue = r.venue?.name?.trim();
  const format = formatOf([name, when, venue ?? '', ...address].join(' '));
  const description = [
    venue ? `Venue: ${venue}.` : '',
    address.join(', '),
    r.description?.trim() ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  return {
    name,
    url,
    source: sourceOf(
      url,
      tickets.map((t) => t.source ?? ''),
    ),
    startsOn,
    endsOn: endDay(when, startsOn, now),
    city: address.at(-1) ?? (format === 'online' ? 'Online' : 'Not listed'),
    format,
    organizer: null,
    ticketCost: null,
    description: description || 'No description listed.',
  };
}

/** FNV-1a, 64-bit: a stable short id that needs no Node crypto (this runs in the browser too). */
function hash(text: string): string {
  let h = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(text)) {
    h ^= BigInt(byte);
    h = (h * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, '0').slice(0, 10);
}

export function resultIdFor(e: Pick<FoundEvent, 'name' | 'url' | 'startsOn'>): string {
  return `g-${hash(eventKey(e))}`;
}

const SERPAPI_URL = 'https://serpapi.com/search.json';

/** Live search: Google Events through SerpApi. */
/**
 * One retry after a slow or dropped answer. The search APIs often answer on the second try;
 * each attempt gets its own time limit, so a retry is not cut short by the first one.
 */
export async function fetchWithRetry(
  fetchImpl: typeof fetch,
  url: URL | string,
  init: () => RequestInit,
  attempts = 2,
): Promise<Response> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fetchImpl(url, init());
    } catch (err) {
      last = err;
      if (i < attempts - 1) await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
  throw last;
}

export function serpApiSearch(apiKey: string, fetchImpl: typeof fetch = fetch): EventSearch {
  return {
    provider: 'serpapi',
    async search(query, now) {
      const url = new URL(SERPAPI_URL);
      url.search = new URLSearchParams({
        engine: 'google_events',
        q: query,
        hl: 'en',
        gl: 'ph',
        api_key: apiKey,
      }).toString();
      let res: Response;
      try {
        res = await fetchWithRetry(fetchImpl, url, () => ({ signal: AbortSignal.timeout(30_000) }));
      } catch (err) {
        throw new Error(`Google Events search did not answer (${(err as Error).name}).`, {
          cause: err,
        });
      }
      const body = (await res.json().catch(() => ({}))) as {
        events_results?: GoogleEventResult[];
        error?: string;
      };
      if (!res.ok) {
        const reason =
          res.status === 401
            ? 'the SerpApi key was refused'
            : res.status === 429
              ? 'the SerpApi monthly searches are used up'
              : `SerpApi answered HTTP ${res.status}`;
        throw new Error(`Google Events search failed: ${reason}.`);
      }
      // "No results" is an answer, not a failure.
      if (body.error && !/hasn't returned any results/i.test(body.error)) {
        throw new Error(`Google Events search failed: ${body.error.slice(0, 160)}`);
      }
      const hits: SearchHit[] = [];
      for (const raw of body.events_results ?? []) {
        const e = parseGoogleEvent(raw, now);
        if (e) hits.push({ ...e, resultId: resultIdFor(e) });
      }
      return hits;
    },
    async webSearch(query) {
      const url = new URL(SERPAPI_URL);
      url.search = new URLSearchParams({
        engine: 'google',
        q: query,
        hl: 'en',
        gl: 'ph',
        api_key: apiKey,
      }).toString();
      return fetchWebResults('SerpApi', fetchImpl, url, {});
    },
  };
}

/** The parts of one SearchApi Google Events result Scout reads. */
export interface SearchApiEventResult {
  title?: string;
  /** "Sun, Nov 15", "Today" or "Tomorrow". */
  date?: string;
  /** "Nov 15, 5:00 PM". */
  start_time?: string;
  /** The city or neighbourhood. */
  address?: string;
  venue?: string;
  link?: string;
  seller?: string;
  category?: string;
  is_free?: boolean;
  price?: string;
  extracted_price?: number;
}

/** Pure: one SearchApi Google Events result as a tracker-ready event, or null without a name or date. */
export function parseSearchApiEvent(r: SearchApiEventResult, now: Date): FoundEvent | null {
  const name = r.title?.trim();
  const dateText = (r.date ?? '').trim();
  let startsOn: string | null;
  if (/^today\b/i.test(dateText)) startsOn = now.toISOString().slice(0, 10);
  else if (/^tomorrow\b/i.test(dateText))
    startsOn = new Date(now.getTime() + 86_400_000).toISOString().slice(0, 10);
  else startsOn = resolveDay(dateText, now) ?? resolveDay(r.start_time ?? '', now);
  if (!name || !startsOn) return null;
  const url = safeEventUrl(r.link);
  const venue = r.venue?.trim();
  const city = r.address?.trim();
  const format = formatOf([name, venue ?? '', city ?? ''].join(' '));
  const ticketCost = r.is_free
    ? 'Free'
    : r.price?.trim() || (r.extracted_price != null ? String(r.extracted_price) : null);
  const description = [
    venue ? `Venue: ${venue}.` : '',
    r.start_time ? `Starts ${r.start_time.trim()}.` : '',
    r.category ? `Category: ${r.category.trim()}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return {
    name,
    url,
    source: sourceOf(url, [r.seller ?? '']),
    startsOn,
    endsOn: null,
    city: city || (format === 'online' ? 'Online' : 'Not listed'),
    format,
    organizer: null,
    ticketCost,
    description: description || 'No description listed.',
  };
}

const SEARCHAPI_URL = 'https://www.searchapi.io/api/v1/search';

/** Live search: Google Events through SearchApi. The key goes in a header, never the URL. */
export function searchApiSearch(apiKey: string, fetchImpl: typeof fetch = fetch): EventSearch {
  return {
    provider: 'searchapi',
    async search(query, now) {
      const url = new URL(SEARCHAPI_URL);
      url.search = new URLSearchParams({ engine: 'google_events', q: query, hl: 'en' }).toString();
      let res: Response;
      try {
        res = await fetchWithRetry(fetchImpl, url, () => ({
          headers: { authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(30_000),
        }));
      } catch (err) {
        throw new Error(`Google Events search did not answer (${(err as Error).name}).`, {
          cause: err,
        });
      }
      const body = (await res.json().catch(() => ({}))) as {
        events?: SearchApiEventResult[];
        error?: string;
      };
      if (!res.ok) {
        const reason =
          res.status === 401 || res.status === 403
            ? 'the SearchApi key was refused'
            : res.status === 429
              ? 'the SearchApi searches are used up'
              : `SearchApi answered HTTP ${res.status}`;
        throw new Error(`Google Events search failed: ${reason}.`);
      }
      if (body.error && !/no results/i.test(body.error)) {
        throw new Error(`Google Events search failed: ${body.error.slice(0, 160)}`);
      }
      const hits: SearchHit[] = [];
      for (const raw of body.events ?? []) {
        const e = parseSearchApiEvent(raw, now);
        if (e) hits.push({ ...e, resultId: resultIdFor(e) });
      }
      return hits;
    },
    async webSearch(query) {
      const url = new URL(SEARCHAPI_URL);
      url.search = new URLSearchParams({ engine: 'google', q: query, hl: 'en' }).toString();
      return fetchWebResults('SearchApi', fetchImpl, url, {
        headers: { authorization: `Bearer ${apiKey}` },
      });
    },
  };
}

/** The floor: the sample events, labelled as samples wherever they appear. */
export function sampleSearch(): EventSearch {
  return {
    provider: 'sample',
    async search(query) {
      return searchSample(sampleSearchIndex(), query).map(
        ({ keywords: _k, eventType: _t, industries: _i, ...e }) => ({ ...e }),
      );
    },
    // Samples have no web pages behind them, so there is nothing to find.
    async webSearch() {
      return [];
    },
  };
}

/**
 * Primary first; when a call to it fails (searches used up, key refused, no answer), the
 * same call goes to the backup. An empty answer is not a failure. `provider` names the
 * source that answered the last call, so read it after awaiting the call.
 */
export function withBackup(
  primary: EventSearch,
  backup: EventSearch,
  onFailover?: (error: Error) => void,
): EventSearch {
  const combined: EventSearch = {
    provider: primary.provider,
    async search(query, now) {
      return attempt((s) => s.search(query, now));
    },
    async webSearch(query) {
      return attempt((s) => s.webSearch(query));
    },
  };
  async function attempt<T>(call: (s: EventSearch) => Promise<T>): Promise<T> {
    try {
      const result = await call(primary);
      combined.provider = primary.provider;
      return result;
    } catch (err) {
      onFailover?.(err as Error);
      try {
        const result = await call(backup);
        combined.provider = backup.provider;
        return result;
      } catch (backupErr) {
        combined.provider = backup.provider;
        throw new Error(
          `${(err as Error).message} The backup failed too: ${(backupErr as Error).message}`,
          { cause: backupErr },
        );
      }
    }
  }
  return combined;
}

/**
 * The one choke point: SerpApi when its key is given, with SearchApi as its backup when
 * that key is given too; else SearchApi alone; else the labelled samples. Both live
 * sources return the same Google Events data. Callers pass the keys from their own
 * environment; this module never reads the environment itself.
 */
export function resolveEventSearch(
  keys: { serpApiKey?: string | null; searchApiKey?: string | null },
  onFailover?: (error: Error) => void,
): EventSearch {
  const serp = keys.serpApiKey?.trim();
  const searchApi = keys.searchApiKey?.trim();
  if (serp && searchApi) {
    return withBackup(serpApiSearch(serp), searchApiSearch(searchApi), onFailover);
  }
  if (serp) return serpApiSearch(serp);
  if (searchApi) return searchApiSearch(searchApi);
  return sampleSearch();
}
