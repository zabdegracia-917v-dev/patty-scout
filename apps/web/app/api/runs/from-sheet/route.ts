import { NextResponse } from 'next/server';
import { startDiscoveryInBackground } from '../../../lib/discovery';
import { syncInputSheet } from '../../../lib/input-sheet-sync';
import { checkSheetTrigger } from '../../../lib/sheet-trigger';
import { scoutDb } from '../../../lib/scout-db';
import { log } from '../../../lib/logger';

/**
 * POST /api/runs/from-sheet — called by the Google Apps Script on the input sheet when it
 * changes (and by its backup timer). Authenticated by SCOUT_SHEET_TRIGGER_SECRET, not a
 * browser session. The sheet's content hash decides whether anything runs: an edit that
 * leaves the saved content identical starts nothing.
 */
export async function POST(request: Request) {
  const check = checkSheetTrigger(request.headers.get('authorization'));
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: check.status });

  const db = await scoutDb();
  let outcome;
  try {
    outcome = await syncInputSheet(db, check.actor.email, fetch, undefined, true);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 422 });
  }
  if (outcome === 'skipped') {
    return NextResponse.json(
      { error: 'No input sheet is configured (SCOUT_INPUT_SHEET_URL).' },
      { status: 503 },
    );
  }
  if (outcome === 'unchanged') {
    log.info('sheet trigger: input sheet unchanged, no run started');
    return NextResponse.json({ status: 'unchanged', started: false });
  }

  // The sheet was just synced above, so the discovery run must not sync it again.
  // Answer at once; the run goes on in the background (the trigger only logs the reply).
  const result = await startDiscoveryInBackground(db, check.actor, { alreadySynced: true });
  return NextResponse.json(
    { status: 'started', started: true, ...result.body },
    { status: result.status },
  );
}
