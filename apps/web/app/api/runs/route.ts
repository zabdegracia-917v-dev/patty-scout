import { NextResponse } from 'next/server';
import { listRuns } from '@precast/shared';
import { getSignedInUser } from '../../lib/auth';
import { startDiscoveryInBackground } from '../../lib/discovery';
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
 * POST /api/runs — start a discovery run from the button. It answers 202 with the run as soon
 * as the run starts; the browser polls GET /api/runs until the run is no longer "running".
 * The run logic lives in lib/discovery.ts.
 */
export async function POST(request: Request) {
  const user = await getSignedInUser(request.headers);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const result = await startDiscoveryInBackground(await scoutDb(), {
    id: user.id,
    email: user.email,
  });
  return NextResponse.json(result.body, { status: result.status });
}
