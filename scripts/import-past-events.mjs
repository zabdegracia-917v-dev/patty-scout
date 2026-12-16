#!/usr/bin/env node
/**
 * import-past-events.mjs — load the Growth sheet's "Past events" tab into the events tracker,
 * rated (Worth attending → high, Good networking → medium, Not really → low). One-time.
 * Re-running adds nothing: events already on the tracker are skipped.
 *
 * Export the tab from the sheet as CSV (File → Download → Comma-separated values), then:
 *
 *   pnpm exec dotenv -e .env -- node scripts/import-past-events.mjs <file.csv>          # saves
 *   pnpm exec dotenv -e .env -- node scripts/import-past-events.mjs <file.csv> --dry-run # checks only
 *
 * DATABASE_URL comes from the root .env. This script never prints it.
 */
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const file = args.find((a) => !a.startsWith('--'));
if (!file) {
  console.error('Usage: node scripts/import-past-events.mjs <past-events.csv> [--dry-run]');
  process.exit(1);
}

const distIndex = join(root, 'packages', 'shared', 'dist', 'index.js');
execFileSync('pnpm', ['--filter', '@precast/shared', 'build'], { cwd: root, stdio: 'inherit' });
const shared = await import(pathToFileURL(distIndex).href);
const { pastEventsFromCsv, appendEvent, ensureScoutTables, eventKey, resolvePostgresSsl, SCOUT_SCHEMA } =
  shared;

const rows = pastEventsFromCsv(readFileSync(file, 'utf8'));
const byRating = rows.reduce((n, r) => ({ ...n, [r.rating]: (n[r.rating] ?? 0) + 1 }), {});
const undated = rows.filter((r) => !r.dateKnown).length;
console.log(
  `${rows.length} past events: ${byRating.high ?? 0} high, ${byRating.medium ?? 0} medium, ` +
    `${byRating.low ?? 0} low. ${undated} have no date in the sheet and are dated 1 January 2026.`,
);
if (dryRun) {
  console.log('Dry run: nothing saved.');
  process.exit(0);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set. Run this with: pnpm exec dotenv -e .env -- node ...');
  process.exit(1);
}
const require = createRequire(join(root, 'apps', 'web', 'package.json'));
const { Pool } = require('pg');
const ssl = resolvePostgresSsl(url);
const pool = new Pool(
  ssl === undefined ? { connectionString: url } : { connectionString: stripSslmode(url), ssl },
);

function stripSslmode(raw) {
  const u = new URL(raw);
  u.searchParams.delete('sslmode');
  return u.toString();
}

let added = 0;
let duplicates = 0;
try {
  await ensureScoutTables(pool);
  for (const row of rows) {
    const { rating, dateKnown, verdict, ...details } = row;
    const outcome = await appendEvent(pool, {
      ...details,
      score: 0,
      why:
        `Imported from the past events sheet (verdict: ${verdict}). Not scored by Scout.` +
        (dateKnown ? '' : ' No date in the sheet, so it is dated 1 January 2026.'),
      spendCase: 'Not assessed (past event).',
      runId: null,
      foundVia: 'imported',
      assessedBy: 'imported',
    });
    if (outcome === 'added') {
      added += 1;
      await pool.query(
        `UPDATE "${SCOUT_SCHEMA}".event SET rating = $1 WHERE event_key = $2`,
        [rating, eventKey(details)],
      );
    } else {
      duplicates += 1;
    }
  }
  console.log(`Saved ${added} past events; ${duplicates} were already on the tracker.`);
} finally {
  await pool.end();
}
