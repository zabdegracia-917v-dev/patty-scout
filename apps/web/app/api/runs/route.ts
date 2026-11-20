import { NextResponse } from 'next/server';
import { finishRun, listRuns, startRun } from '@precast/shared';
import { callAgent } from '../../lib/a2a-client';
import { resourceIdFor } from '../../lib/agent-context';
import { SCOUT_UNAVAILABLE } from '../../lib/agent-failure';
import { getSignedInUser } from '../../lib/auth';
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
 * POST /api/runs — start a discovery run and ask Scout (over A2A) to do it. The run is
 * created here first, so the report's dates and counts come from the database, and
 * Scout can only write to the run it was given.
 */
export async function POST(request: Request) {
  const user = await getSignedInUser(request.headers);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const db = await scoutDb();
  const run = await startRun(db, user.email);
  if (!run) {
    return NextResponse.json(
      { error: 'A run is already going. Wait for it to finish.' },
      { status: 409 },
    );
  }
  const reply = await callAgent('scout', `Run discovery. Run id: ${run.id}.`, {
    resourceId: resourceIdFor(user),
    onBehalfOf: user.id,
  });
  const done = await finishRun(db, run.id, {
    status: reply.ok ? 'done' : 'failed',
    summary: reply.ok ? (reply.text ?? '') : null,
  });
  if (!reply.ok) {
    log.error({ runId: run.id, status: reply.status, error: reply.error }, 'discovery run failed');
    return NextResponse.json({ run: done, error: SCOUT_UNAVAILABLE }, { status: 502 });
  }
  log.info({ runId: run.id, added: done?.added, by: user.id }, 'discovery run finished');
  return NextResponse.json({ run: done });
}
