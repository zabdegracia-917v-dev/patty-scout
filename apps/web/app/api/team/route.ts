import { NextResponse } from 'next/server';
import { getSignedInUser } from '../../lib/auth';
import { listTeam } from '../../lib/scout-db';
import { log } from '../../lib/logger';

/** GET /api/team — the people a company can be assigned to, and who is asking. */
export async function GET(request: Request) {
  const user = await getSignedInUser(request.headers);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  try {
    return NextResponse.json({ me: user.email, team: await listTeam() });
  } catch (err) {
    log.error({ err: (err as Error).message }, 'GET /api/team failed');
    return NextResponse.json({ error: 'Could not load the team.' }, { status: 500 });
  }
}
