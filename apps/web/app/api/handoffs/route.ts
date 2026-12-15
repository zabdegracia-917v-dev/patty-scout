import { NextResponse } from 'next/server';
import { listEvents } from '@precast/shared';
import { getSignedInUser } from '../../lib/auth';
import { handoffsFrom } from '../../lib/handoffs';
import { scoutDb } from '../../lib/scout-db';
import { log } from '../../lib/logger';

/** GET /api/handoffs → { handoffs: Handoff[] }, soonest first. See lib/handoffs.ts. */
export async function GET(request: Request) {
  const user = await getSignedInUser(request.headers);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  try {
    return NextResponse.json({ handoffs: handoffsFrom(await listEvents(await scoutDb())) });
  } catch (err) {
    log.error({ err: (err as Error).message }, 'GET /api/handoffs failed');
    return NextResponse.json({ error: 'Could not load the hand-off list.' }, { status: 500 });
  }
}
