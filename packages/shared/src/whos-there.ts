/**
 * "Who's there" — the companies an event publicly lists as speakers, sponsors, exhibitors,
 * organizers or partners, with the ones worth meeting marked first.
 *
 * Attendee lists are not collected: events rarely publish them, and LinkedIn's sit behind a
 * login Scout never uses. Every entry links to the page it came from; nothing is invented.
 * Whether a company is a target account is decided here, by matching names against the
 * input sheet's list, never by the model.
 */

import { SCOUT_SCHEMA, type Queryable } from './scout.js';

// The `whos_there` column is created by ensureScoutTables in scout.ts.

export const PRESENCE_KINDS = [
  'speaker',
  'sponsor',
  'exhibitor',
  'organizer',
  'partner',
  'mentioned',
] as const;
export type PresenceKind = (typeof PRESENCE_KINDS)[number];

/** One company (and person, when listed) at an event. */
export interface PresenceEntry {
  company: string;
  person: string | null;
  role: string | null;
  kind: PresenceKind;
  /** The page it came from: always one this lookup actually found or read. */
  sourceUrl: string;
  /** On the input sheet's "Companies we want to meet" list. */
  target: boolean;
  /** Scout's view that the company fits the client profiles (AI lookups only). */
  fitsProfile: boolean;
  why: string | null;
}

export interface WebPage {
  title: string;
  url: string;
  snippet: string;
}

export interface WhosThere {
  status: 'running' | 'done' | 'failed';
  /** `ai`: Scout read the pages · `keywords`: Scout's AI did not answer; pages + target mentions only. */
  mode: 'ai' | 'keywords' | null;
  startedAt: string;
  checkedAt: string | null;
  checkedBy: string;
  pages: WebPage[];
  entries: PresenceEntry[];
  /** Searches and page reads this lookup has used (capped by the limits below). */
  searches?: string[];
  reads?: string[];
}

const E = `"${SCOUT_SCHEMA}".event`;

/** Most searches one lookup may make, to spare the search allowance. */
export const MAX_LOOKUP_SEARCHES = 2;
/** Most pages one lookup may read. */
export const MAX_LOOKUP_PAGES = 3;

// ── Pure rules ────────────────────────────────────────────────────────────────

/**
 * The fallback's two searches. The event name alone is often a common word ("SEAMLESS"
 * finds audio speakers), so the city and year go in too.
 */
export function lookupQueries(event: { name: string; city: string; startsOn: string }): string[] {
  const city = event.city.split(',')[0]!.trim();
  const place = /^(online|not listed)$/i.test(city) ? '' : ` ${city}`;
  const base = `"${event.name}"${place} ${event.startsOn.slice(0, 4)}`;
  return [`${base} speakers`, `${base} sponsors exhibitors`];
}

const SUFFIXES = new Set([
  'inc',
  'incorporated',
  'corp',
  'corporation',
  'co',
  'company',
  'ltd',
  'limited',
  'plc',
  'llc',
  'pte',
  'the',
]);

/** "The Bank of the Philippine Islands, Inc." → "bank of the philippine islands". */
export function normalizeCompany(name: string): string {
  const words = name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  while (words.length > 1 && SUFFIXES.has(words[0]!)) words.shift();
  while (words.length > 1 && SUFFIXES.has(words.at(-1)!)) words.pop();
  return words.join(' ');
}

/** Whole-word containment of one normalized name in another. */
function containsWords(haystack: string, needle: string): boolean {
  return needle.length > 0 && ` ${haystack} `.includes(` ${needle} `);
}

/**
 * Whether a listed company is one of the targets: same name, or one name inside the other
 * as whole words ("BPI" matches "Bank of the Philippine Islands (BPI)").
 */
export function isTargetCompany(company: string, targets: string[]): boolean {
  const c = normalizeCompany(company);
  if (!c) return false;
  return targets.some((t) => {
    const n = normalizeCompany(t);
    return n.length > 0 && (c === n || containsWords(c, n) || containsWords(n, c));
  });
}

/** The targets named, as whole words, anywhere in a piece of text. */
export function targetsMentioned(text: string, targets: string[]): string[] {
  const hay = normalizeCompany(text);
  return targets.filter((t) => {
    const n = normalizeCompany(t);
    return n.length > 1 && containsWords(hay, n);
  });
}

/**
 * Only public web pages may be read: http(s), no credentials, and never this machine or a
 * private network address, so a page link cannot point Scout at internal services.
 */
export function safePageUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.username || u.password) return null;
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host.includes('.')) return null;
  if (/^[\d.]+$/.test(host) || host.includes(':')) return null; // IP literals
  if (/(^|\.)(localhost|local|internal|lan|home|corp)$/.test(host)) return null;
  return u.toString();
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  '#39': "'",
};

/** A web page's readable text: no scripts, styles or tags, whitespace collapsed, capped. */
export function htmlToText(html: string, maxChars = 12_000): string {
  return html
    .replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#?\w+);/g, (m, e: string) => ENTITIES[e.toLowerCase()] ?? m)
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim()
    .slice(0, maxChars);
}

const KIND_ORDER: Record<PresenceKind, number> = {
  speaker: 0,
  sponsor: 1,
  exhibitor: 2,
  partner: 3,
  organizer: 4,
  mentioned: 5,
};

/** Target accounts first, then companies that fit the client profiles, then by role. */
export function sortEntries(entries: PresenceEntry[]): PresenceEntry[] {
  return [...entries].sort(
    (a, b) =>
      Number(b.target) - Number(a.target) ||
      Number(b.fitsProfile) - Number(a.fitsProfile) ||
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      a.company.localeCompare(b.company),
  );
}

/**
 * The fallback without AI: the pages found, and an entry for each target company a page
 * names. It cannot tell a speaker from a passing mention, so every entry is `mentioned`.
 */
export function entriesFromMentions(pages: WebPage[], targets: string[]): PresenceEntry[] {
  const seen = new Set<string>();
  const entries: PresenceEntry[] = [];
  for (const page of pages) {
    for (const t of targetsMentioned(`${page.title} ${page.snippet}`, targets)) {
      const key = normalizeCompany(t);
      if (seen.has(key)) continue;
      seen.add(key);
      entries.push({
        company: t,
        person: null,
        role: null,
        kind: 'mentioned',
        sourceUrl: page.url,
        target: true,
        fitsProfile: false,
        why: `Named on “${page.title.slice(0, 80)}”. Open the page to see in what role.`,
      });
    }
  }
  return entries;
}

// ── Database ─────────────────────────────────────────────────────────────────

export async function getLookup(db: Queryable, eventId: string): Promise<WhosThere | null> {
  const { rows } = await db.query<{ whos_there: WhosThere | null }>(
    `SELECT whos_there FROM ${E} WHERE id = $1`,
    [eventId],
  );
  return rows[0]?.whos_there ?? null;
}

/**
 * Start a lookup unless one is already running (one left running over 10 minutes is
 * treated as abandoned). Earlier results stay visible until the new ones are saved.
 */
export async function startLookup(db: Queryable, eventId: string, by: string): Promise<boolean> {
  const fresh: WhosThere = {
    status: 'running',
    mode: null,
    startedAt: new Date().toISOString(),
    checkedAt: null,
    checkedBy: by,
    pages: [],
    entries: [],
    searches: [],
    reads: [],
  };
  const { rows } = await db.query(
    `UPDATE ${E} SET whos_there = jsonb_set($2::jsonb, '{previous}', coalesce(whos_there, 'null'::jsonb))
     WHERE id = $1 AND (whos_there IS NULL OR whos_there->>'status' <> 'running'
       OR (whos_there->>'startedAt')::timestamptz < now() - interval '10 minutes')
     RETURNING id`,
    [eventId, JSON.stringify(fresh)],
  );
  return rows.length > 0;
}

/**
 * Count one search or page read against this lookup's limit. False when the lookup is not
 * running or the limit is reached, so the caller must not go ahead.
 */
export async function useLookupAllowance(
  db: Queryable,
  eventId: string,
  kind: 'searches' | 'reads',
  value: string,
): Promise<boolean> {
  const max = kind === 'searches' ? MAX_LOOKUP_SEARCHES : MAX_LOOKUP_PAGES;
  const { rows } = await db.query(
    `UPDATE ${E} SET whos_there = jsonb_set(whos_there, $2::text[],
       coalesce(whos_there->$3, '[]'::jsonb) || to_jsonb($4::text))
     WHERE id = $1 AND whos_there->>'status' = 'running'
       AND jsonb_array_length(coalesce(whos_there->$3, '[]'::jsonb)) < $5
     RETURNING id`,
    [eventId, `{${kind}}`, kind, value, max],
  );
  return rows.length > 0;
}

/** Remember pages this lookup found, so only they can be read or cited. */
export async function addLookupPages(
  db: Queryable,
  eventId: string,
  pages: WebPage[],
): Promise<void> {
  const current = await getLookup(db, eventId);
  if (current?.status !== 'running') return;
  const byUrl = new Map(current.pages.map((p) => [p.url, p]));
  for (const p of pages) if (!byUrl.has(p.url)) byUrl.set(p.url, p);
  await db.query(
    `UPDATE ${E} SET whos_there = jsonb_set(whos_there, '{pages}', $2::jsonb)
     WHERE id = $1 AND whos_there->>'status' = 'running'`,
    [eventId, JSON.stringify([...byUrl.values()])],
  );
}

/** Finish a lookup with its entries. Only while it is running. */
export async function finishLookup(
  db: Queryable,
  eventId: string,
  mode: 'ai' | 'keywords',
  entries: PresenceEntry[],
): Promise<WhosThere | null> {
  const { rows } = await db.query<{ whos_there: WhosThere }>(
    `UPDATE ${E} SET whos_there = (whos_there - 'previous') || jsonb_build_object(
       'status', 'done', 'mode', $2::text, 'checkedAt', now(), 'entries', $3::jsonb)
     WHERE id = $1 AND whos_there->>'status' = 'running' RETURNING whos_there`,
    [eventId, mode, JSON.stringify(sortEntries(entries))],
  );
  return rows[0]?.whos_there ?? null;
}

/** Give up on a lookup: the earlier result, if there was one, comes back. */
export async function failLookup(db: Queryable, eventId: string): Promise<void> {
  await db.query(
    `UPDATE ${E} SET whos_there = CASE
       WHEN whos_there->'previous' IS NOT NULL AND whos_there->'previous' <> 'null'::jsonb
         THEN whos_there->'previous'
       ELSE NULL END
     WHERE id = $1 AND whos_there->>'status' = 'running'`,
    [eventId],
  );
}
