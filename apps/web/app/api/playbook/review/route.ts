import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getRun } from '@precast/shared';
import { getSignedInUser } from '../../../lib/auth';
import { scoutDb } from '../../../lib/scout-db';
import { startPlaybookReview } from '../../../lib/playbook-review';

const Body = z.object({ runId: z.string().uuid().nullable().default(null) });

/**
 * POST /api/playbook/review — ask Scout to review a run's ratings and picks (L1) and
 * propose playbook changes. Scout gets only the proposal id and can only fill that in.
 * The same review also starts by itself after each run Scout answers (lib/discovery.ts).
 */
export async function POST(request: Request) {
  const user = await getSignedInUser(request.headers);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  const db = await scoutDb();
  if (parsed.data.runId && !(await getRun(db, parsed.data.runId))) {
    return NextResponse.json({ error: 'Run not found.' }, { status: 404 });
  }
  const result = await startPlaybookReview(db, user, parsed.data.runId);
  return NextResponse.json(result.body, { status: result.status });
}
