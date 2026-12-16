import { getProposal, openProposal, rejectProposal, type Queryable } from '@precast/shared';
import { callAgent } from './a2a-client';
import { resourceIdFor } from './agent-context';
import { SCOUT_UNAVAILABLE } from './agent-failure';
import { log } from './logger';

export interface ReviewActor {
  id: string;
  email: string;
}

export interface ReviewResult {
  status: number;
  body: Record<string, unknown>;
}

/**
 * Ask Scout to review a run's ratings and picks and propose playbook changes (the learning
 * loop). Scout gets only the proposal id. Used by the Review button (POST /api/playbook/review)
 * and, after each run Scout answers, by the run itself. A proposal is only ever applied after
 * the Growth lead approves it.
 */
export async function startPlaybookReview(
  db: Queryable,
  actor: ReviewActor,
  runId: string | null,
): Promise<ReviewResult> {
  const proposal = await openProposal(db, { runId, requestedBy: actor.email });
  if (!proposal) {
    return {
      status: 409,
      body: { error: 'A review is already waiting. Approve or reject it first.' },
    };
  }
  const reply = await callAgent('scout', `Review the run. Proposal id: ${proposal.id}.`, {
    resourceId: resourceIdFor(actor),
    onBehalfOf: actor.id,
  });
  const after = await getProposal(db, proposal.id);
  if (!reply.ok || after?.status !== 'pending') {
    // Scout did not finish: close it so a new review can start.
    await rejectProposal(db, proposal.id, 'scout');
    log.error(
      { id: proposal.id, status: reply.status, error: reply.error },
      'playbook review failed',
    );
    return {
      status: 502,
      body: {
        error: reply.ok ? 'Scout did not finish the review. Try again.' : SCOUT_UNAVAILABLE,
      },
    };
  }
  log.info(
    { id: proposal.id, changes: after.changes.length, by: actor.id },
    'playbook review ready',
  );
  return { status: 200, body: { proposal: after, summary: reply.text ?? '' } };
}
