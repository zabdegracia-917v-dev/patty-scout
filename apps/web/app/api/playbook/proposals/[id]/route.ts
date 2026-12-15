import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  approveProposal,
  getProposal,
  rejectProposal,
  requestRevision,
  revertToPending,
} from '@precast/shared';
import { callAgent } from '../../../../lib/a2a-client';
import { resourceIdFor } from '../../../../lib/agent-context';
import { SCOUT_UNAVAILABLE } from '../../../../lib/agent-failure';
import { getSignedInUser } from '../../../../lib/auth';
import { growthLeadRefusal } from '../../../../lib/growth-lead';
import { scoutDb } from '../../../../lib/scout-db';
import { log } from '../../../../lib/logger';

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('approve') }),
  z.object({ action: z.literal('reject') }),
  z.object({ action: z.literal('revise'), feedback: z.string().trim().min(1).max(2000) }),
]);

/**
 * POST /api/playbook/proposals/:id — the growth lead approves Scout's suggested changes
 * (a new playbook version), rejects them, or gives feedback for Scout to revise them.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSignedInUser(request.headers);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const refusal = growthLeadRefusal(user.email);
  if (refusal) return NextResponse.json({ error: refusal }, { status: 403 });
  const { id } = await params;
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!/^[0-9a-f-]{36}$/i.test(id) || !parsed.success) {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
  const db = await scoutDb();
  const body = parsed.data;

  if (body.action === 'approve') {
    const result = await approveProposal(db, id, user.email);
    if ('error' in result) {
      return NextResponse.json(
        {
          error:
            result.error === 'stale'
              ? 'The playbook changed since this review. Ask Scout for a new review.'
              : 'This review is not waiting for approval.',
        },
        { status: 409 },
      );
    }
    log.info({ id, version: result.version.version, by: user.id }, 'playbook approved');
    return NextResponse.json({ version: result.version });
  }

  if (body.action === 'reject') {
    if (!(await rejectProposal(db, id, user.email))) {
      return NextResponse.json({ error: 'This review is not waiting.' }, { status: 409 });
    }
    return NextResponse.json({ ok: true });
  }

  if (!(await requestRevision(db, id, body.feedback))) {
    return NextResponse.json({ error: 'This review is not waiting.' }, { status: 409 });
  }
  const reply = await callAgent('scout', `Review the run. Proposal id: ${id}.`, {
    resourceId: resourceIdFor(user),
    onBehalfOf: user.id,
  });
  const after = await getProposal(db, id);
  if (!reply.ok || after?.status !== 'pending') {
    await revertToPending(db, id);
    log.error({ id, status: reply.status, error: reply.error }, 'playbook revision failed');
    return NextResponse.json(
      { error: reply.ok ? 'Scout did not finish the revision. Try again.' : SCOUT_UNAVAILABLE },
      { status: 502 },
    );
  }
  return NextResponse.json({ proposal: after, summary: reply.text ?? '' });
}
