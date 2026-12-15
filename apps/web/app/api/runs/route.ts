import { NextResponse } from 'next/server';
import { listRuns } from '@precast/shared';
import { getSignedInUser } from '../../lib/auth';
import { executeDiscovery } from '../../lib/discovery';
import { scoutDb } from '../../lib/scout-db';
import { log } from '../../lib/logger';

/** GET /api/runs — recent discovery runs, newest first (A4 reports). */
export async function GET(request: Request) {
  const user = await getSignedInUser(request.headers);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  try {
    return NextResponse.json({ runs: await listRuns(await scoutDb()) });
  } catch (err) {
    log.error({ err: (err as Error).message }, 'GET /api/runs failed');
    return NextResponse.json({ error: 'Could not load the runs.' }, { status: 500 });
  }
}

/**
 * POST /api/runs — start a discovery run from the button. The run logic lives in
 * lib/discovery.ts, shared with the sheet trigger (POST /api/runs/from-sheet).
 */
export async function POST(request: Request) {
  const user = await getSignedInUser(request.headers);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const result = await executeDiscovery(await scoutDb(), { id: user.id, email: user.email });
  return NextResponse.json(result.body, { status: result.status });
}
