/**
 * Scout — leads and events discovery (Backline flowchart 1).
 *
 * The growth team fills in the input sheet (event types, industries, client profiles).
 * Scout turns it into keyword searches, finds upcoming events, appends new ones to the
 * events tracker (never edits or deletes, skips duplicates) and reports the run. The
 * team rates each event's relevance and decides which to attend and who goes.
 *
 * Types, SQL and pure rules live here. Functions take any object with `query()` (a pg
 * Pool), so this package needs no database driver.
 */

import { PROJECT_NAME } from './database.js';
import type { WhosThere } from './whos-there.js';

export interface Queryable {
  query<R = unknown>(text: string, values?: unknown[]): Promise<{ rows: R[] }>;
}

export interface TeamMember {
  email: string;
  name: string;
}

/** H1 — what the growth team is looking for. */
export interface InputSheet {
  eventTypes: string[];
  industries: string[];
  clientProfiles: string;
  regions: string[];
  monthsAhead: number;
  /** Target accounts: marked first when an event lists them as speakers, sponsors… */
  targetCompanies: string[];
  /** Highest ticket price (PHP) worth the spend; null = no limit. Events above it are flagged. */
  maxTicketPhp: number | null;
  /** Free-text spend rules from the growth team; Scout applies them when it writes the spend case. */
  spendRules: string;
}

export const EVENT_SOURCES = ['google', 'eventbrite', 'linkedin', 'sheet'] as const;
export type EventSource = (typeof EVENT_SOURCES)[number];

export const EVENT_FORMATS = ['in_person', 'online', 'hybrid'] as const;
export type EventFormat = (typeof EVENT_FORMATS)[number];

export const RELEVANCE = ['high', 'medium', 'low'] as const;
export type Relevance = (typeof RELEVANCE)[number];

/** new: waiting for the team · attend: picked, with who goes · skip: not going. */
export const DECISIONS = ['new', 'attend', 'skip'] as const;
export type Decision = (typeof DECISIONS)[number];

/** Event details, exactly as the search source gave them. */
export interface EventDetails {
  name: string;
  url: string | null;
  source: EventSource;
  eventType: string;
  industries: string[];
  startsOn: string;
  endsOn: string | null;
  city: string;
  format: EventFormat;
  organizer: string | null;
  ticketCost: string | null;
  description: string;
}

/** Where a search result came from: live Google Events (via SerpApi or SearchApi), or the sample set. */
export const EVENT_SEARCH_PROVIDERS = ['serpapi', 'searchapi', 'sample', 'imported'] as const;
export type EventSearchProvider = (typeof EVENT_SEARCH_PROVIDERS)[number];

export type AssessedBy = 'scout' | 'keywords' | 'imported';

/** `ai`: Scout ran the discovery · `keywords`: Scout's AI did not answer, keywords did. */
export type RunMode = 'ai' | 'keywords';

/** A search result as the source gave it; Scout adds the event type and industries. */
export type FoundEvent = Omit<EventDetails, 'eventType' | 'industries'>;

/** One row of the events tracker. */
export interface TrackedEvent extends EventDetails {
  id: string;
  /** Sample events are always labelled as such. */
  foundVia: EventSearchProvider;
  /** `scout`: Scout's AI scored it · `keywords`: matched by keywords, not reviewed by Scout. */
  assessedBy: AssessedBy;
  /** Who the event lists publicly (speakers, sponsors…), once someone has looked. */
  whosThere: WhosThere | null;
  /** Scout's view: 0–100 fit with the input sheet, why, and whether it is worth the spend. */
  score: number;
  why: string;
  spendCase: string;
  runId: string | null;
  /** The growth team's view (H2, G1). */
  rating: Relevance | null;
  decision: Decision;
  attendees: TeamMember[];
  decidedBy: string | null;
  createdAt: string;
}

export interface KeywordSearch {
  query: string;
  why: string;
}

export interface RunFailure {
  query: string;
  source: string;
  error: string;
}

/** A4 — one discovery run, as it is reported. */
export interface DiscoveryRun {
  id: string;
  status: 'running' | 'done' | 'failed';
  /** Which event search the run used; null until its first search. */
  provider: EventSearchProvider | null;
  mode: RunMode;
  startedBy: string;
  startedAt: string;
  finishedAt: string | null;
  searches: KeywordSearch[];
  found: number;
  added: number;
  duplicates: number;
  /** Earlier keyword-matched events Scout reviewed during this run. */
  reviewed: number;
  failures: RunFailure[];
  summary: string | null;
}

export const SCOUT_SCHEMA = `${PROJECT_NAME.replace(/[^a-z0-9]+/g, '_')}_app`;
const P = `"${SCOUT_SCHEMA}".input_sheet`;
const R = `"${SCOUT_SCHEMA}".run`;
const E = `"${SCOUT_SCHEMA}".event`;

/** What the team is looking for, until someone saves the input sheet (sample). */
export const SAMPLE_INPUT_SHEET: InputSheet = {
  eventTypes: ['Conference', 'Summit', 'Meetup', 'Trade show'],
  industries: ['Banking', 'Fintech', 'Insurance', 'Telco'],
  clientProfiles:
    'Heads of digital, product and risk at Philippine banks, e-wallets and insurers with 500+ employees who onboard customers online.',
  regions: ['Metro Manila', 'Cebu', 'Singapore'],
  monthsAhead: 4,
  targetCompanies: ['BPI', 'GCash', 'Maya', 'UnionBank', 'Pru Life UK'],
  maxTicketPhp: 5000,
  spendRules:
    'Attend when the ticket is PHP 5,000 or less, or when two or more target companies speak or sponsor.',
};

// ── Pure rules ────────────────────────────────────────────────────────────────

/**
 * One tracker row per real event, wherever it was found: its web address without the
 * query string, or its name and start date when there is no address.
 */
export function eventKey(e: Pick<EventDetails, 'name' | 'url' | 'startsOn'>): string {
  if (e.url) {
    try {
      const u = new URL(e.url);
      return `${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '')}`.toLowerCase();
    } catch {
      /* fall through to the name */
    }
  }
  const name = e.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return `${name}|${e.startsOn.slice(0, 10)}`;
}

/** Events found on two sources under the same name and date are one event. */
export function sameEvent(
  a: Pick<EventDetails, 'name' | 'startsOn'>,
  b: Pick<EventDetails, 'name' | 'startsOn'>,
): boolean {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  return norm(a.name) === norm(b.name) && a.startsOn.slice(0, 10) === b.startsOn.slice(0, 10);
}

/** Only an http(s) address is shown as a link, so the tracker never links anywhere unsafe. */
export function safeEventUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Upcoming means from today up to `monthsAhead` months out. */
export function isUpcoming(startsOn: string, monthsAhead: number, now: Date): boolean {
  const start = new Date(`${startsOn.slice(0, 10)}T00:00:00Z`);
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const limit = new Date(today);
  limit.setUTCMonth(limit.getUTCMonth() + monthsAhead);
  return start >= today && start <= limit;
}

/** G1: going needs a high or medium relevance rating and at least one person. */
export function canAttend(rating: Relevance | null, attendees: TeamMember[]): boolean {
  return (rating === 'high' || rating === 'medium') && attendees.length > 0;
}

const POINTS: Record<Relevance, number> = { high: 3, medium: 2, low: 1 };

export interface RelevanceStat {
  key: string;
  rated: number;
  /** Mean rating, 1 (low) to 3 (high). */
  average: number;
  attended: number;
}

/**
 * Past relevance scores (A1's second input): how the team rated earlier events, by
 * event type and by industry, so the next searches lean toward what they valued.
 */
export function pastRelevance(events: TrackedEvent[]): {
  byEventType: RelevanceStat[];
  byIndustry: RelevanceStat[];
} {
  const rated = events.filter((e) => e.rating);
  const tally = (keysOf: (e: TrackedEvent) => string[]) => {
    const m = new Map<string, { sum: number; rated: number; attended: number }>();
    for (const e of rated) {
      for (const k of keysOf(e)) {
        const t = m.get(k) ?? { sum: 0, rated: 0, attended: 0 };
        t.sum += POINTS[e.rating!];
        t.rated += 1;
        if (e.decision === 'attend') t.attended += 1;
        m.set(k, t);
      }
    }
    return [...m.entries()]
      .map(([key, t]) => ({
        key,
        rated: t.rated,
        average: Math.round((t.sum / t.rated) * 10) / 10,
        attended: t.attended,
      }))
      .sort((a, b) => b.average - a.average || b.rated - a.rated);
  };
  return { byEventType: tally((e) => [e.eventType]), byIndustry: tally((e) => e.industries) };
}

/** Splits "Banking, Insurance" or one-per-line text into a clean list. */
export function splitList(text: string): string[] {
  return text
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** One CSV cell, quoted, and made safe to open in a spreadsheet (no formulas). */
export function csvCell(raw: string): string {
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

const CSV_COLUMNS: { header: string; value: (e: TrackedEvent) => string }[] = [
  { header: 'Event', value: (e) => e.name },
  { header: 'Starts', value: (e) => e.startsOn },
  { header: 'Ends', value: (e) => e.endsOn ?? '' },
  { header: 'City', value: (e) => e.city },
  { header: 'Format', value: (e) => e.format.replace('_', ' ') },
  { header: 'Type', value: (e) => e.eventType },
  { header: 'Industries', value: (e) => e.industries.join('; ') },
  { header: 'Organizer', value: (e) => e.organizer ?? '' },
  { header: 'Ticket', value: (e) => e.ticketCost ?? '' },
  { header: 'Link', value: (e) => e.url ?? '' },
  { header: 'Found on', value: (e) => e.source },
  { header: 'Sample?', value: (e) => (e.foundVia === 'sample' ? 'Sample, not a real event' : '') },
  { header: 'Scout score', value: (e) => String(e.score) },
  {
    header: 'Scored by',
    value: (e) => (e.assessedBy === 'keywords' ? 'Keywords (not reviewed by Scout)' : 'Scout'),
  },
  { header: 'Why', value: (e) => e.why },
  { header: 'Worth the spend?', value: (e) => e.spendCase },
  { header: 'Relevance', value: (e) => e.rating ?? '' },
  { header: 'Decision', value: (e) => e.decision },
  { header: 'Who goes', value: (e) => e.attendees.map((a) => a.name).join('; ') },
];

export function eventsToCsv(events: TrackedEvent[]): string {
  const lines = [CSV_COLUMNS.map((c) => csvCell(c.header)).join(',')];
  for (const e of events) lines.push(CSV_COLUMNS.map((c) => csvCell(c.value(e))).join(','));
  return lines.join('\r\n') + '\r\n';
}

// ── Database ─────────────────────────────────────────────────────────────────

export async function ensureScoutTables(db: Queryable): Promise<void> {
  await db.query(`CREATE SCHEMA IF NOT EXISTS "${SCOUT_SCHEMA}"`);
  await db.query(`CREATE TABLE IF NOT EXISTS ${P} (
    id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    event_types text[] NOT NULL,
    industries text[] NOT NULL,
    client_profiles text NOT NULL,
    regions text[] NOT NULL,
    months_ahead int NOT NULL,
    updated_by text,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS ${R} (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    status text NOT NULL DEFAULT 'running',
    started_by text NOT NULL,
    started_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz,
    searches jsonb NOT NULL DEFAULT '[]'::jsonb,
    seen jsonb NOT NULL DEFAULT '[]'::jsonb,
    added int NOT NULL DEFAULT 0,
    duplicates int NOT NULL DEFAULT 0,
    failures jsonb NOT NULL DEFAULT '[]'::jsonb,
    summary text
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS ${E} (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_key text NOT NULL UNIQUE,
    name text NOT NULL,
    url text,
    source text NOT NULL,
    event_type text NOT NULL,
    industries text[] NOT NULL,
    starts_on date NOT NULL,
    ends_on date,
    city text NOT NULL,
    format text NOT NULL,
    organizer text,
    ticket_cost text,
    description text NOT NULL,
    score int NOT NULL,
    why text NOT NULL,
    spend_case text NOT NULL,
    run_id uuid,
    rating text,
    decision text NOT NULL DEFAULT 'new',
    attendees jsonb NOT NULL DEFAULT '[]'::jsonb,
    decided_by text,
    decided_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  )`);
  // Events added before live search existed were all samples, hence the default.
  await db.query(
    `ALTER TABLE ${E} ADD COLUMN IF NOT EXISTS found_via text NOT NULL DEFAULT 'sample'`,
  );
  await db.query(
    `ALTER TABLE ${E} ADD COLUMN IF NOT EXISTS assessed_by text NOT NULL DEFAULT 'scout'`,
  );
  await db.query(`ALTER TABLE ${E} ADD COLUMN IF NOT EXISTS whos_there jsonb`);
  await db.query(
    `ALTER TABLE ${P} ADD COLUMN IF NOT EXISTS target_companies text[] NOT NULL DEFAULT '{}'`,
  );
  await db.query(`ALTER TABLE ${P} ADD COLUMN IF NOT EXISTS max_ticket_php integer NULL`);
  await db.query(`ALTER TABLE ${P} ADD COLUMN IF NOT EXISTS spend_rules text NOT NULL DEFAULT ''`);
  await db.query(`ALTER TABLE ${P} ADD COLUMN IF NOT EXISTS sheet_hash text NULL`);
  await db.query(`ALTER TABLE ${R}
    ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'ai',
    ADD COLUMN IF NOT EXISTS reviewed int NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS provider text,
    ADD COLUMN IF NOT EXISTS results jsonb NOT NULL DEFAULT '{}'::jsonb`);
  await ensurePlaybookTables(db);
}

export async function getInputSheet(db: Queryable): Promise<InputSheet | null> {
  const { rows } = await db.query<{
    event_types: string[];
    industries: string[];
    client_profiles: string;
    regions: string[];
    months_ahead: number;
    target_companies: string[] | null;
    max_ticket_php: number | null;
    spend_rules: string | null;
  }>(`SELECT * FROM ${P} WHERE id = 1`);
  const r = rows[0];
  return r
    ? {
        eventTypes: r.event_types,
        industries: r.industries,
        clientProfiles: r.client_profiles,
        regions: r.regions,
        monthsAhead: r.months_ahead,
        targetCompanies: r.target_companies ?? [],
        maxTicketPhp: r.max_ticket_php ?? null,
        spendRules: r.spend_rules ?? '',
      }
    : null;
}

export async function saveInputSheet(db: Queryable, s: InputSheet, by: string): Promise<void> {
  await db.query(
    `INSERT INTO ${P} (id, event_types, industries, client_profiles, regions, months_ahead,
       target_companies, max_ticket_php, spend_rules, updated_by)
     VALUES (1,$1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (id) DO UPDATE SET event_types = EXCLUDED.event_types, industries = EXCLUDED.industries,
       client_profiles = EXCLUDED.client_profiles, regions = EXCLUDED.regions,
       months_ahead = EXCLUDED.months_ahead, target_companies = EXCLUDED.target_companies,
       max_ticket_php = EXCLUDED.max_ticket_php, spend_rules = EXCLUDED.spend_rules,
       updated_by = EXCLUDED.updated_by, updated_at = now()`,
    [
      s.eventTypes,
      s.industries,
      s.clientProfiles,
      s.regions,
      s.monthsAhead,
      s.targetCompanies,
      s.maxTicketPhp,
      s.spendRules,
      by,
    ],
  );
}

interface RunRow {
  id: string;
  status: DiscoveryRun['status'];
  started_by: string;
  started_at: Date;
  finished_at: Date | null;
  searches: KeywordSearch[];
  seen: string[];
  added: number;
  duplicates: number;
  failures: RunFailure[];
  summary: string | null;
  provider?: EventSearchProvider | null;
  mode?: RunMode;
  reviewed?: number;
}

function toRun(r: RunRow): DiscoveryRun {
  return {
    id: r.id,
    status: r.status,
    provider: r.provider ?? null,
    mode: r.mode ?? 'ai',
    startedBy: r.started_by,
    startedAt: new Date(r.started_at).toISOString(),
    finishedAt: r.finished_at ? new Date(r.finished_at).toISOString() : null,
    searches: r.searches ?? [],
    found: (r.seen ?? []).length,
    added: r.added,
    duplicates: r.duplicates,
    reviewed: r.reviewed ?? 0,
    failures: r.failures ?? [],
    summary: r.summary,
  };
}

/** A new run, unless one is already going (one run at a time). */
/** Fingerprint of the input sheet as last read from Google Sheets; null before the first sync. */
export async function getSheetHash(db: Queryable): Promise<string | null> {
  const { rows } = await db.query<{ sheet_hash: string | null }>(
    `SELECT sheet_hash FROM ${P} WHERE id = 1`,
  );
  return rows[0]?.sheet_hash ?? null;
}

export async function setSheetHash(db: Queryable, hash: string): Promise<void> {
  await db.query(`UPDATE ${P} SET sheet_hash = $1 WHERE id = 1`, [hash]);
}

export async function startRun(db: Queryable, by: string): Promise<DiscoveryRun | null> {
  // A run older than 15 minutes that never finished is treated as failed.
  await db.query(
    `UPDATE ${R} SET status = 'failed', finished_at = now()
     WHERE status = 'running' AND started_at < now() - interval '15 minutes'`,
  );
  const { rows } = await db.query<RunRow>(
    `INSERT INTO ${R} (started_by)
     SELECT $1 WHERE NOT EXISTS (SELECT 1 FROM ${R} WHERE status = 'running') RETURNING *`,
    [by],
  );
  return rows[0] ? toRun(rows[0]) : null;
}

export async function getRun(db: Queryable, id: string): Promise<DiscoveryRun | null> {
  const { rows } = await db.query<RunRow>(`SELECT * FROM ${R} WHERE id = $1`, [id]);
  return rows[0] ? toRun(rows[0]) : null;
}

export async function listRuns(db: Queryable, limit = 20): Promise<DiscoveryRun[]> {
  const { rows } = await db.query<RunRow>(`SELECT * FROM ${R} ORDER BY started_at DESC LIMIT $1`, [
    limit,
  ]);
  return rows.map(toRun);
}

/** A1 — the keyword searches Scout built for this run. Only while it is running. */
export async function saveSearches(
  db: Queryable,
  runId: string,
  searches: KeywordSearch[],
): Promise<boolean> {
  const { rows } = await db.query(
    `UPDATE ${R} SET searches = $2 WHERE id = $1 AND status = 'running' RETURNING id`,
    [runId, JSON.stringify(searches)],
  );
  return rows.length > 0;
}

/**
 * Keep this run's search results, keyed by result id, so Scout can add only events a
 * search actually returned, with the details exactly as the source gave them.
 */
export async function cacheResults(
  db: Queryable,
  runId: string,
  provider: EventSearchProvider,
  results: Record<string, FoundEvent>,
): Promise<void> {
  await db.query(`UPDATE ${R} SET provider = $2, results = results || $3::jsonb WHERE id = $1`, [
    runId,
    provider,
    JSON.stringify(results),
  ]);
}

export async function getRunResults(
  db: Queryable,
  runId: string,
): Promise<{ provider: EventSearchProvider | null; results: Record<string, FoundEvent> }> {
  const { rows } = await db.query<{
    provider: EventSearchProvider | null;
    results: Record<string, FoundEvent>;
  }>(`SELECT provider, results FROM ${R} WHERE id = $1`, [runId]);
  return { provider: rows[0]?.provider ?? null, results: rows[0]?.results ?? {} };
}

/** Remember which search results this run saw, so "found" counts each event once. */
export async function recordSeen(db: Queryable, runId: string, keys: string[]): Promise<void> {
  await db.query(
    `UPDATE ${R} SET seen = (SELECT coalesce(jsonb_agg(DISTINCT k), '[]'::jsonb)
       FROM jsonb_array_elements_text(seen || $2::jsonb) AS k)
     WHERE id = $1`,
    [runId, JSON.stringify(keys)],
  );
}

export async function recordFailure(db: Queryable, runId: string, f: RunFailure): Promise<void> {
  await db.query(`UPDATE ${R} SET failures = failures || $2::jsonb WHERE id = $1`, [
    runId,
    JSON.stringify([f]),
  ]);
}

export async function finishRun(
  db: Queryable,
  runId: string,
  outcome: { status: 'done' | 'failed'; summary: string | null; mode?: RunMode },
): Promise<DiscoveryRun | null> {
  const { rows } = await db.query<RunRow>(
    `UPDATE ${R} SET status = $2, summary = $3, mode = $4, finished_at = now()
     WHERE id = $1 AND status = 'running' RETURNING *`,
    [runId, outcome.status, outcome.summary, outcome.mode ?? 'ai'],
  );
  return rows[0] ? toRun(rows[0]) : null;
}

interface EventRow {
  id: string;
  name: string;
  url: string | null;
  source: EventSource;
  event_type: string;
  industries: string[];
  starts_on: Date | string;
  ends_on: Date | string | null;
  city: string;
  format: EventFormat;
  organizer: string | null;
  ticket_cost: string | null;
  description: string;
  score: number;
  why: string;
  spend_case: string;
  run_id: string | null;
  rating: Relevance | null;
  decision: Decision;
  attendees: TeamMember[];
  decided_by: string | null;
  created_at: Date;
  found_via?: EventSearchProvider;
  assessed_by?: AssessedBy;
  whos_there?: WhosThere | null;
}

/** A `date` column arrives as a local-midnight Date; keep just the calendar day. */
function day(d: Date | string): string {
  if (typeof d === 'string') return d.slice(0, 10);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toEvent(r: EventRow): TrackedEvent {
  return {
    id: r.id,
    foundVia: r.found_via ?? 'sample',
    assessedBy: r.assessed_by ?? 'scout',
    whosThere: r.whos_there ?? null,
    name: r.name,
    url: r.url,
    source: r.source,
    eventType: r.event_type,
    industries: r.industries,
    startsOn: day(r.starts_on),
    endsOn: r.ends_on ? day(r.ends_on) : null,
    city: r.city,
    format: r.format,
    organizer: r.organizer,
    ticketCost: r.ticket_cost,
    description: r.description,
    score: r.score,
    why: r.why,
    spendCase: r.spend_case,
    runId: r.run_id,
    rating: r.rating,
    decision: r.decision,
    attendees: r.attendees ?? [],
    decidedBy: r.decided_by,
    createdAt: new Date(r.created_at).toISOString(),
  };
}

/**
 * A3 — append an event to the tracker. Append only: an event already on the tracker
 * (same address, or same name and date) is skipped and never changed.
 */
export async function appendEvent(
  db: Queryable,
  e: EventDetails & {
    score: number;
    why: string;
    spendCase: string;
    runId: string;
    foundVia: EventSearchProvider;
    assessedBy?: AssessedBy;
  },
): Promise<'added' | 'duplicate'> {
  const { rows: existing } = await db.query<{ name: string; starts_on: Date | string }>(
    `SELECT name, starts_on FROM ${E} WHERE starts_on = $1`,
    [e.startsOn.slice(0, 10)],
  );
  const dup = existing.some((x) => sameEvent({ name: x.name, startsOn: day(x.starts_on) }, e));
  const { rows } = dup
    ? { rows: [] }
    : await db.query(
        `INSERT INTO ${E} (event_key, name, url, source, event_type, industries, starts_on, ends_on, city,
           format, organizer, ticket_cost, description, score, why, spend_case, run_id, found_via,
           assessed_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
         ON CONFLICT (event_key) DO NOTHING RETURNING id`,
        [
          eventKey(e),
          e.name,
          safeEventUrl(e.url),
          e.source,
          e.eventType,
          e.industries,
          e.startsOn.slice(0, 10),
          e.endsOn?.slice(0, 10) ?? null,
          e.city,
          e.format,
          e.organizer,
          e.ticketCost,
          e.description,
          Math.max(0, Math.min(100, Math.round(e.score))),
          e.why,
          e.spendCase,
          e.runId,
          e.foundVia,
          e.assessedBy ?? 'scout',
        ],
      );
  const outcome = rows.length ? 'added' : 'duplicate';
  await db.query(
    `UPDATE ${R} SET ${outcome === 'added' ? 'added = added + 1' : 'duplicates = duplicates + 1'}
     WHERE id = $1`,
    [e.runId],
  );
  return outcome;
}

/** Which of these are already on the tracker (by address, or by name and date). */
export async function alreadyTracked(
  db: Queryable,
  events: Pick<EventDetails, 'name' | 'url' | 'startsOn'>[],
): Promise<boolean[]> {
  if (events.length === 0) return [];
  const { rows } = await db.query<{ event_key: string; name: string; starts_on: Date | string }>(
    `SELECT event_key, name, starts_on FROM ${E}`,
  );
  return events.map((e) =>
    rows.some(
      (r) =>
        r.event_key === eventKey(e) || sameEvent({ name: r.name, startsOn: day(r.starts_on) }, e),
    ),
  );
}

export async function listEvents(db: Queryable): Promise<TrackedEvent[]> {
  const { rows } = await db.query<EventRow>(
    `SELECT * FROM ${E} ORDER BY starts_on, created_at LIMIT 500`,
  );
  return rows.map(toEvent);
}

/** Most earlier events Scout reviews in one run, so a run stays quick and cheap. */
export const MAX_REVIEWS_PER_RUN = 15;

/**
 * Upcoming events with only a keyword match (no assessment from Scout yet), soonest first.
 * Events Scout has already assessed are never offered again.
 */
export async function listUnreviewedEvents(
  db: Queryable,
  now: Date,
  limit = MAX_REVIEWS_PER_RUN,
): Promise<{ events: TrackedEvent[]; remaining: number }> {
  const today = now.toISOString().slice(0, 10);
  const { rows } = await db.query<EventRow>(
    `SELECT * FROM ${E} WHERE assessed_by = 'keywords' AND starts_on >= $1
     ORDER BY starts_on, created_at LIMIT $2`,
    [today, limit],
  );
  const { rows: count } = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM ${E} WHERE assessed_by = 'keywords' AND starts_on >= $1`,
    [today],
  );
  return { events: rows.map(toEvent), remaining: Math.max(0, (count[0]?.n ?? 0) - rows.length) };
}

export interface ScoutReview {
  eventType: string;
  industries: string[];
  score: number;
  why: string;
  spendCase: string;
}

/**
 * Save Scout's review of a keyword-matched event and count it on the run. Only Scout's own
 * fields change (score, why, spend case, type, industries); the event's details and the
 * team's rating, decision and attendees are untouched. False if Scout already assessed it.
 */
export async function saveScoutReview(
  db: Queryable,
  runId: string,
  eventId: string,
  review: ScoutReview,
): Promise<boolean> {
  const { rows } = await db.query(
    `UPDATE ${E} SET assessed_by = 'scout', score = $2, why = $3, spend_case = $4,
       event_type = $5, industries = $6
     WHERE id = $1 AND assessed_by = 'keywords' RETURNING id`,
    [
      eventId,
      Math.max(0, Math.min(100, Math.round(review.score))),
      review.why,
      review.spendCase,
      review.eventType,
      review.industries,
    ],
  );
  if (rows.length === 0) return false;
  await db.query(`UPDATE ${R} SET reviewed = reviewed + 1 WHERE id = $1`, [runId]);
  return true;
}

export async function getEvent(db: Queryable, id: string): Promise<TrackedEvent | null> {
  const { rows } = await db.query<EventRow>(`SELECT * FROM ${E} WHERE id = $1`, [id]);
  return rows[0] ? toEvent(rows[0]) : null;
}

/** H2 and G1 — the team's rating, decision and who goes. */
export async function decideEvent(
  db: Queryable,
  id: string,
  change: { rating?: Relevance | null; decision?: Decision; attendees?: TeamMember[] },
  by: string,
): Promise<TrackedEvent | null> {
  const { rows } = await db.query<EventRow>(
    `UPDATE ${E} SET
       rating = CASE WHEN $2 THEN $3 ELSE rating END,
       decision = COALESCE($4, decision),
       attendees = COALESCE($5::jsonb, attendees),
       decided_by = $6, decided_at = now()
     WHERE id = $1 RETURNING *`,
    [
      id,
      change.rating !== undefined,
      change.rating ?? null,
      change.decision ?? null,
      change.attendees ? JSON.stringify(change.attendees) : null,
      by,
    ],
  );
  return rows[0] ? toEvent(rows[0]) : null;
}

// ── Learning loop: playbook (L1 → growth lead → L2) ──────────────────────────

/** One playbook rule change Scout proposes after reviewing a run. */
export interface RuleChange {
  change: 'add' | 'remove';
  rule: string;
  reason: string;
}

/** A version of the playbook: the rules every run starts from. Never edited, only replaced. */
export interface PlaybookVersion {
  version: number;
  rules: string[];
  note: string;
  approvedBy: string;
  proposalId: string | null;
  /** When this version restores an older one. */
  restoredFrom: number | null;
  createdAt: string;
}

export const PROPOSAL_STATUSES = ['drafting', 'pending', 'approved', 'rejected'] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

/** L1 — Scout's review of a run and the changes it suggests, waiting for the growth lead. */
export interface PlaybookProposal {
  id: string;
  runId: string | null;
  status: ProposalStatus;
  /** The playbook version the changes apply to. */
  baseVersion: number;
  review: string;
  changes: RuleChange[];
  /** The lead's feedback on an earlier draft, if they asked for a revision. */
  feedback: string | null;
  requestedBy: string;
  decidedBy: string | null;
  createdAt: string;
}

const PB = `"${SCOUT_SCHEMA}".playbook`;
const PP = `"${SCOUT_SCHEMA}".playbook_proposal`;

/** Pure: the rules after applying changes. Adds skip exact repeats; removes need an exact match. */
export function applyRuleChanges(rules: string[], changes: RuleChange[]): string[] {
  const norm = (r: string) => r.trim().replace(/\s+/g, ' ');
  let next = rules.map(norm);
  for (const c of changes) {
    const rule = norm(c.rule);
    if (!rule) continue;
    if (c.change === 'add' && !next.some((r) => r.toLowerCase() === rule.toLowerCase())) {
      next.push(rule);
    } else if (c.change === 'remove') {
      next = next.filter((r) => r.toLowerCase() !== rule.toLowerCase());
    }
  }
  return next;
}

/** Pure: changes that would do nothing (adding a rule already there, removing one that is not). */
export function noOpChanges(rules: string[], changes: RuleChange[]): RuleChange[] {
  const has = (r: string) => rules.some((x) => x.trim().toLowerCase() === r.trim().toLowerCase());
  return changes.filter((c) => (c.change === 'add' ? has(c.rule) : !has(c.rule)));
}

export async function ensurePlaybookTables(db: Queryable): Promise<void> {
  await db.query(`CREATE TABLE IF NOT EXISTS ${PB} (
    version int PRIMARY KEY,
    rules jsonb NOT NULL,
    note text NOT NULL,
    approved_by text NOT NULL,
    proposal_id uuid,
    restored_from int,
    created_at timestamptz NOT NULL DEFAULT now()
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS ${PP} (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id uuid,
    status text NOT NULL DEFAULT 'drafting',
    base_version int NOT NULL,
    review text NOT NULL DEFAULT '',
    changes jsonb NOT NULL DEFAULT '[]'::jsonb,
    feedback text,
    requested_by text NOT NULL,
    decided_by text,
    decided_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  )`);
}

interface PlaybookRow {
  version: number;
  rules: string[];
  note: string;
  approved_by: string;
  proposal_id: string | null;
  restored_from: number | null;
  created_at: Date;
}

function toVersion(r: PlaybookRow): PlaybookVersion {
  return {
    version: r.version,
    rules: r.rules,
    note: r.note,
    approvedBy: r.approved_by,
    proposalId: r.proposal_id,
    restoredFrom: r.restored_from,
    createdAt: new Date(r.created_at).toISOString(),
  };
}

/** The current playbook, or version 0 (no rules) before anything is approved. */
export async function currentPlaybook(db: Queryable): Promise<PlaybookVersion> {
  const { rows } = await db.query<PlaybookRow>(`SELECT * FROM ${PB} ORDER BY version DESC LIMIT 1`);
  return rows[0]
    ? toVersion(rows[0])
    : {
        version: 0,
        rules: [],
        note: 'Empty playbook',
        approvedBy: '',
        proposalId: null,
        restoredFrom: null,
        createdAt: new Date(0).toISOString(),
      };
}

export async function playbookHistory(db: Queryable): Promise<PlaybookVersion[]> {
  const { rows } = await db.query<PlaybookRow>(
    `SELECT * FROM ${PB} ORDER BY version DESC LIMIT 100`,
  );
  return rows.map(toVersion);
}

/** Add a version on top of `expectedVersion`. Null if someone else changed it first. */
async function addVersion(
  db: Queryable,
  expectedVersion: number,
  v: {
    rules: string[];
    note: string;
    approvedBy: string;
    proposalId?: string;
    restoredFrom?: number;
  },
): Promise<PlaybookVersion | null> {
  const { rows } = await db.query<PlaybookRow>(
    `INSERT INTO ${PB} (version, rules, note, approved_by, proposal_id, restored_from)
     SELECT $1 + 1, $2, $3, $4, $5, $6
     WHERE coalesce((SELECT max(version) FROM ${PB}), 0) = $1
     ON CONFLICT (version) DO NOTHING RETURNING *`,
    [
      expectedVersion,
      JSON.stringify(v.rules),
      v.note,
      v.approvedBy,
      v.proposalId ?? null,
      v.restoredFrom ?? null,
    ],
  );
  return rows[0] ? toVersion(rows[0]) : null;
}

/** Reversible: restoring makes a new version with an older version's rules. History is kept. */
export async function restorePlaybook(
  db: Queryable,
  version: number,
  by: string,
): Promise<PlaybookVersion | null> {
  const { rows } = await db.query<PlaybookRow>(`SELECT * FROM ${PB} WHERE version = $1`, [version]);
  const old = rows[0];
  const current = await currentPlaybook(db);
  if (!old && version !== 0) return null;
  return addVersion(db, current.version, {
    rules: old ? old.rules : [],
    note: `Restored version ${version}`,
    approvedBy: by,
    restoredFrom: version,
  });
}

interface ProposalRow {
  id: string;
  run_id: string | null;
  status: ProposalStatus;
  base_version: number;
  review: string;
  changes: RuleChange[];
  feedback: string | null;
  requested_by: string;
  decided_by: string | null;
  created_at: Date;
}

function toProposal(r: ProposalRow): PlaybookProposal {
  return {
    id: r.id,
    runId: r.run_id,
    status: r.status,
    baseVersion: r.base_version,
    review: r.review,
    changes: r.changes ?? [],
    feedback: r.feedback,
    requestedBy: r.requested_by,
    decidedBy: r.decided_by,
    createdAt: new Date(r.created_at).toISOString(),
  };
}

export async function getProposal(db: Queryable, id: string): Promise<PlaybookProposal | null> {
  const { rows } = await db.query<ProposalRow>(`SELECT * FROM ${PP} WHERE id = $1`, [id]);
  return rows[0] ? toProposal(rows[0]) : null;
}

export async function listProposals(db: Queryable, limit = 20): Promise<PlaybookProposal[]> {
  const { rows } = await db.query<ProposalRow>(
    `SELECT * FROM ${PP} ORDER BY created_at DESC LIMIT $1`,
    [limit],
  );
  return rows.map(toProposal);
}

/**
 * Open a review (L1) for a run, unless one is already open. Old drafts that never finished
 * (Scout failed) are dropped after 15 minutes.
 */
export async function openProposal(
  db: Queryable,
  p: { runId: string | null; requestedBy: string },
): Promise<PlaybookProposal | null> {
  await db.query(
    `UPDATE ${PP} SET status = 'rejected', decided_at = now(), feedback = coalesce(feedback, 'Review did not finish')
     WHERE status = 'drafting' AND created_at < now() - interval '15 minutes'`,
  );
  const base = await currentPlaybook(db);
  const { rows } = await db.query<ProposalRow>(
    `INSERT INTO ${PP} (run_id, base_version, requested_by)
     SELECT $1, $2, $3 WHERE NOT EXISTS (SELECT 1 FROM ${PP} WHERE status IN ('drafting', 'pending'))
     RETURNING *`,
    [p.runId, base.version, p.requestedBy],
  );
  return rows[0] ? toProposal(rows[0]) : null;
}

/** Scout fills in its review. Only while drafting, so it cannot rewrite a decided proposal. */
export async function saveProposalDraft(
  db: Queryable,
  id: string,
  draft: { review: string; changes: RuleChange[] },
): Promise<boolean> {
  const { rows } = await db.query(
    `UPDATE ${PP} SET review = $2, changes = $3, status = 'pending'
     WHERE id = $1 AND status = 'drafting' RETURNING id`,
    [id, draft.review, JSON.stringify(draft.changes)],
  );
  return rows.length > 0;
}

/** The lead asks for a revision: back to drafting, with their feedback for Scout. */
export async function requestRevision(
  db: Queryable,
  id: string,
  feedback: string,
): Promise<PlaybookProposal | null> {
  const { rows } = await db.query<ProposalRow>(
    `UPDATE ${PP} SET status = 'drafting', feedback = $2 WHERE id = $1 AND status = 'pending' RETURNING *`,
    [id, feedback],
  );
  return rows[0] ? toProposal(rows[0]) : null;
}

/** Put a revision that Scout did not finish back in front of the lead. */
export async function revertToPending(db: Queryable, id: string): Promise<void> {
  await db.query(
    `UPDATE ${PP} SET status = 'pending' WHERE id = $1 AND status = 'drafting' AND review <> ''`,
    [id],
  );
}

export async function rejectProposal(db: Queryable, id: string, by: string): Promise<boolean> {
  const { rows } = await db.query(
    `UPDATE ${PP} SET status = 'rejected', decided_by = $2, decided_at = now()
     WHERE id = $1 AND status IN ('pending', 'drafting') RETURNING id`,
    [id, by],
  );
  return rows.length > 0;
}

/**
 * The growth lead approves (L2): the changes become the next playbook version. Refused if
 * the playbook moved on since the review, so changes never apply to rules nobody reviewed.
 */
export async function approveProposal(
  db: Queryable,
  id: string,
  by: string,
): Promise<{ version: PlaybookVersion } | { error: 'not_pending' | 'stale' }> {
  const p = await getProposal(db, id);
  if (!p || p.status !== 'pending') return { error: 'not_pending' };
  const current = await currentPlaybook(db);
  if (current.version !== p.baseVersion) return { error: 'stale' };
  const version = await addVersion(db, current.version, {
    rules: applyRuleChanges(current.rules, p.changes),
    note: p.changes.map((c) => `${c.change === 'add' ? 'Added' : 'Removed'}: ${c.rule}`).join('; '),
    approvedBy: by,
    proposalId: id,
  });
  if (!version) return { error: 'stale' };
  await db.query(
    `UPDATE ${PP} SET status = 'approved', decided_by = $2, decided_at = now() WHERE id = $1`,
    [id, by],
  );
  return { version };
}
