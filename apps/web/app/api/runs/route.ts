import { NextResponse } from 'next/server';
import {
  SAMPLE_INPUT_SHEET,
  finishRun,
  getInputSheet,
  listRuns,
  runKeywordDiscovery,
  startRun,
} from '@precast/shared';
import { callAgent } from '../../lib/a2a-client';
import { resourceIdFor } from '../../lib/agent-context';
import { SCOUT_UNAVAILABLE } from '../../lib/agent-failure';
import { getSignedInUser } from '../../lib/auth';
import { webEventSearch } from '../../lib/event-search';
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
 *
 * When Scout does not answer (for example while the AgentBase credit is below zero), the
 * run falls back to discovery without AI: broad searches from the input sheet, events
 * matched by keywords, each one labelled as not reviewed by Scout.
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
  if (reply.ok) {
    const done = await finishRun(db, run.id, { status: 'done', summary: reply.text ?? '' });
    log.info({ runId: run.id, added: done?.added, by: user.id }, 'discovery run finished');
    return NextResponse.json({ run: done });
  }

  log.warn(
    { runId: run.id, status: reply.status, error: reply.error },
    'Scout did not answer; running discovery by keywords',
  );
  try {
    const sheet = (await getInputSheet(db)) ?? SAMPLE_INPUT_SHEET;
    const result = await runKeywordDiscovery(db, run.id, sheet, webEventSearch(), new Date());
    const failed = result.failed
      ? `, ${result.failed} search${result.failed === 1 ? '' : 'es'} failed`
      : '';
    const done = await finishRun(db, run.id, {
      status: 'done',
      mode: 'keywords',
      summary:
        `Scout’s AI did not answer, so this run matched events by keywords instead: ` +
        `${result.added} added, ${result.duplicates} already on the tracker${failed}. ` +
        `None of them were reviewed by Scout.`,
    });
    log.info({ runId: run.id, added: result.added, by: user.id }, 'keyword discovery finished');
    return NextResponse.json({ run: done, keywordsOnly: true });
  } catch (err) {
    const message = (err as Error).message;
    log.error({ runId: run.id, err: message }, 'keyword discovery failed');
    // If the database itself is unreachable, recording the failure fails too; the run is
    // then closed by startRun's 15-minute clean-up. Either way, answer with a reason.
    let done = null;
    try {
      done = await finishRun(db, run.id, { status: 'failed', summary: null });
    } catch {
      // Left for startRun's clean-up.
    }
    const offline = /ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN/.test(message);
    return NextResponse.json(
      {
        run: done,
        error: offline
          ? 'Scout could not reach its database (a network problem on this computer). Check the connection and run discovery again.'
          : message.startsWith('Web search') || message.startsWith('Google Events')
            ? message
            : SCOUT_UNAVAILABLE,
      },
      { status: 502 },
    );
  }
}
