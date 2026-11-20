import { NextResponse } from 'next/server';
import { currentPlaybook, listProposals, playbookHistory } from '@precast/shared';
import { getSignedInUser } from '../../lib/auth';
import { scoutDb } from '../../lib/scout-db';
import { log } from '../../lib/logger';

/** GET /api/playbook — the current playbook, its history, and recent reviews. */
export async function GET(request: Request) {
  const user = await getSignedInUser(request.headers);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  try {
    const db = await scoutDb();
    const [current, history, proposals] = await Promise.all([
      currentPlaybook(db),
      playbookHistory(db),
      listProposals(db),
    ]);
    return NextResponse.json({ current, history, proposals });
  } catch (err) {
    log.error({ err: (err as Error).message }, 'GET /api/playbook failed');
    return NextResponse.json({ error: 'Could not load the playbook.' }, { status: 500 });
  }
}
