import { NextResponse } from 'next/server';
import {
  SAMPLE_INPUT_SHEET,
  addLookupPages,
  entriesFromMentions,
  lookupQueries,
  failLookup,
  finishLookup,
  getEvent,
  getInputSheet,
  getLookup,
  startLookup,
  useLookupAllowance,
} from '@precast/shared';
import { callAgent } from '../../../../lib/a2a-client';
import { resourceIdFor } from '../../../../lib/agent-context';
import { SCOUT_UNAVAILABLE } from '../../../../lib/agent-failure';
import { getSignedInUser } from '../../../../lib/auth';
import { webEventSearch } from '../../../../lib/event-search';
import { scoutDb } from '../../../../lib/scout-db';
import { log } from '../../../../lib/logger';

/**
 * POST /api/events/:id/whos-there — find who the event lists publicly (speakers, sponsors,
 * exhibitors…), with target accounts first. Scout does it over A2A, given only the event id.
 * When Scout does not answer, the fallback keeps the pages a web search finds and marks the
 * target companies they name, labelled as not read by Scout.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSignedInUser(request.headers);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
  const db = await scoutDb();
  const event = await getEvent(db, id);
  if (!event) return NextResponse.json({ error: 'Event not found.' }, { status: 404 });
  if (!(await startLookup(db, id, user.email))) {
    return NextResponse.json(
      { error: 'A lookup for this event is already running.' },
      { status: 409 },
    );
  }

  const reply = await callAgent('scout', `Find who is at event ${id}.`, {
    resourceId: resourceIdFor(user),
    onBehalfOf: user.id,
  });
  const afterAi = await getLookup(db, id);
  if (afterAi?.status === 'done') {
    log.info({ id, entries: afterAi.entries.length, by: user.id }, "who's there found");
    return NextResponse.json({ whosThere: afterAi });
  }

  log.warn(
    { id, status: reply.status, error: reply.error },
    "Scout did not finish who's there; using keywords",
  );
  try {
    const sheet = (await getInputSheet(db)) ?? SAMPLE_INPUT_SHEET;
    const search = webEventSearch();
    for (const query of lookupQueries(event)) {
      if (!(await useLookupAllowance(db, id, 'searches', query))) break;
      await addLookupPages(db, id, await search.webSearch(query));
    }
    const pages = (await getLookup(db, id))?.pages ?? [];
    const done = await finishLookup(
      db,
      id,
      'keywords',
      entriesFromMentions(pages, sheet.targetCompanies),
    );
    return NextResponse.json({ whosThere: done, keywordsOnly: true });
  } catch (err) {
    log.error({ id, err: (err as Error).message }, "who's there fallback failed");
    await failLookup(db, id);
    return NextResponse.json(
      {
        error: (err as Error).message.startsWith('Web search')
          ? (err as Error).message
          : SCOUT_UNAVAILABLE,
      },
      { status: 502 },
    );
  }
}
