import { NextResponse } from 'next/server';
import { eventsToCsv, listEvents } from '@precast/shared';
import { getSignedInUser } from '../../../lib/auth';
import { scoutDb } from '../../../lib/scout-db';
import { log } from '../../../lib/logger';

/** GET /api/events/export — the events tracker as a CSV file (opens in Google Sheets or Excel). */
export async function GET(request: Request) {
  const user = await getSignedInUser(request.headers);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  try {
    const csv = eventsToCsv(await listEvents(await scoutDb()));
    const day = new Date().toISOString().slice(0, 10);
    return new Response(csv, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="scout-events-${day}.csv"`,
        'cache-control': 'no-store',
      },
    });
  } catch (err) {
    log.error({ err: (err as Error).message }, 'GET /api/events/export failed');
    return NextResponse.json({ error: 'Could not export the events tracker.' }, { status: 500 });
  }
}
