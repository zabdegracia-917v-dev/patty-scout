import {
  SAMPLE_INPUT_SHEET,
  finishRun,
  getInputSheet,
  listEvents,
  runKeywordDiscovery,
  startRun,
  type DiscoveryRun,
  type Queryable,
} from '@precast/shared';
import { callAgent } from './a2a-client';
import { resourceIdFor } from './agent-context';
import { SCOUT_UNAVAILABLE } from './agent-failure';
import { syncInputSheet } from './input-sheet-sync';
import { webEventSearch } from './event-search';
import { sendRunReport } from './run-report';
import { startPlaybookReview } from './playbook-review';
import { log } from './logger';

/** Who starts a run: a signed-in person, or the sheet trigger acting for the owner. */
export interface RunActor {
  id: string;
  email: string;
}

export interface DiscoveryResult {
  status: number;
  body: Record<string, unknown>;
}

/**
 * The learning loop: once a run Scout answered is finished, ask Scout to propose playbook
 * changes from it. Runs in the background and never fails the run. A review already waiting
 * is left alone (409). Keyword-only runs are skipped, since Scout did not answer them.
 */
function proposeAfterRun(db: Queryable, actor: RunActor, runId: string) {
  void startPlaybookReview(db, actor, runId)
    .then((r) => {
      if (r.status !== 409) log.info({ runId, status: r.status }, 'playbook review after run');
    })
    .catch((err) =>
      log.error({ runId, err: (err as Error).message }, 'playbook review after run crashed'),
    );
}

/** Email/Slack report for a finished run, with the events it added. Never fails the run. */
async function reportRun(db: Queryable, run: DiscoveryRun | null) {
  let events: Awaited<ReturnType<typeof listEvents>> = [];
  try {
    events = await listEvents(db);
  } catch (err) {
    log.warn({ err: (err as Error).message }, 'could not read the events for the run report');
  }
  return sendRunReport(run, { events });
}

/**
 * Start one discovery run: sync the input sheet, create the run, ask Scout (over A2A) to do
 * it, and fall back to keyword discovery when Scout does not answer. Used by the button
 * (POST /api/runs) and by the sheet trigger (POST /api/runs/from-sheet).
 *
 * `alreadySynced` skips the sync when the caller has just synced the sheet itself.
 */
export async function executeDiscovery(
  db: Queryable,
  actor: RunActor,
  options: { alreadySynced?: boolean } = {},
): Promise<DiscoveryResult> {
  // Sync before the run exists, so a sheet that cannot be read never leaves a run "running".
  if (!options.alreadySynced) {
    try {
      await syncInputSheet(db, actor.email);
    } catch (err) {
      return { status: 422, body: { error: (err as Error).message } };
    }
  }
  const run = await startRun(db, actor.email);
  if (!run) return runAlreadyGoing();
  return finishDiscovery(db, actor, run);
}

function runAlreadyGoing(): DiscoveryResult {
  return {
    status: 409,
    body: { error: 'A run is already going. Wait for it to finish.' },
  };
}

/**
 * Start a run and answer at once (202 with the run), while the agent call and the keyword
 * fallback finish in the background. Used by the button: a run can take longer than the
 * hosting gateway waits for an answer, and the browser then shows a 502 even though the run
 * is still going. The browser polls GET /api/runs for the result instead.
 */
export async function startDiscoveryInBackground(
  db: Queryable,
  actor: RunActor,
  options: { alreadySynced?: boolean } = {},
): Promise<DiscoveryResult> {
  if (!options.alreadySynced) {
    try {
      await syncInputSheet(db, actor.email);
    } catch (err) {
      return { status: 422, body: { error: (err as Error).message } };
    }
  }
  const run = await startRun(db, actor.email);
  if (!run) return runAlreadyGoing();
  void finishDiscovery(db, actor, run).catch((err) =>
    log.error({ runId: run.id, err: (err as Error).message }, 'background discovery crashed'),
  );
  return { status: 202, body: { run } };
}

async function finishDiscovery(
  db: Queryable,
  actor: RunActor,
  run: DiscoveryRun,
): Promise<DiscoveryResult> {
  const reply = await callAgent('scout', `Run discovery. Run id: ${run.id}.`, {
    resourceId: resourceIdFor(actor),
    onBehalfOf: actor.id,
  });
  if (reply.ok) {
    const done = await finishRun(db, run.id, { status: 'done', summary: reply.text ?? '' });
    log.info({ runId: run.id, added: done?.added, by: actor.id }, 'discovery run finished');
    await reportRun(db, done);
    proposeAfterRun(db, actor, run.id);
    return { status: 200, body: { run: done } };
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
    log.info({ runId: run.id, added: result.added, by: actor.id }, 'keyword discovery finished');
    await reportRun(db, done);
    return { status: 200, body: { run: done, keywordsOnly: true } };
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
    return {
      status: 502,
      body: {
        run: done,
        error: offline
          ? 'Scout could not reach its database (a network problem on this computer). Check the connection and run discovery again.'
          : message.startsWith('Web search') || message.startsWith('Google Events')
            ? message
            : SCOUT_UNAVAILABLE,
      },
    };
  }
}
