import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getProposal, getRun, openProposal, rejectProposal } from '@precast/shared';
import { callAgent } from '../../../lib/a2a-client';
import { resourceIdFor } from '../../../lib/agent-context';
import { SCOUT_UNAVAILABLE } from '../../../lib/agent-failure';
import { getSignedInUser } from '../../../lib/auth';
import { scoutDb } from '../../../lib/scout-db';
import { log } from '../../../lib/logger';

const Body = z.object({ runId: z.string().uuid().nullable().default(null) });

/**
 * POST /api/playbook/review — ask Scout to review a run's ratings and picks (L1) and
 * propose playbook changes. Scout gets only the proposal id and can only fill that in.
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
  const proposal = await openProposal(db, { runId: parsed.data.runId, requestedBy: user.email });
  if (!proposal) {
    return NextResponse.json(
      { error: 'A review is already waiting. Approve or reject it first.' },
      { status: 409 },
    );
  }
  const reply = await callAgent('scout', `Review the run. Proposal id: ${proposal.id}.`, {
    resourceId: resourceIdFor(user),
    onBehalfOf: user.id,
  });
  const after = await getProposal(db, proposal.id);
  if (!reply.ok || after?.status !== 'pending') {
    // Scout did not finish: close it so a new review can start.
    await rejectProposal(db, proposal.id, 'scout');
    log.error(
      { id: proposal.id, status: reply.status, error: reply.error },
      'playbook review failed',
    );
    return NextResponse.json(
      { error: reply.ok ? 'Scout did not finish the review. Try again.' : SCOUT_UNAVAILABLE },
      { status: 502 },
    );
  }
  log.info(
    { id: proposal.id, changes: after.changes.length, by: user.id },
    'playbook review ready',
  );
  return NextResponse.json({ proposal: after, summary: reply.text ?? '' });
}
