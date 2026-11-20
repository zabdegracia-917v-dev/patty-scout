import { NextResponse } from 'next/server';
import { listEvents } from '@precast/shared';
import { getSignedInUser } from '../../lib/auth';
import { scoutDb } from '../../lib/scout-db';
import { log } from '../../lib/logger';

/** GET /api/events — the events tracker, soonest first. */
export async function GET(request: Request) {
  const user = await getSignedInUser(request.headers);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  try {
    return NextResponse.json({ events: await listEvents(await scoutDb()) });
  } catch (err) {
    log.error({ err: (err as Error).message }, 'GET /api/events failed');
    return NextResponse.json({ error: 'Could not load the events tracker.' }, { status: 500 });
  }
}
