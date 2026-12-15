import { NextResponse } from 'next/server';
import { z } from 'zod';
import { SAMPLE_INPUT_SHEET, getInputSheet, saveInputSheet } from '@precast/shared';
import { getSignedInUser } from '../../lib/auth';
import { scoutDb } from '../../lib/scout-db';
import { log } from '../../lib/logger';

/** GET /api/input-sheet — what the growth team is looking for (sample until saved). */
export async function GET(request: Request) {
  const user = await getSignedInUser(request.headers);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  try {
    const saved = await getInputSheet(await scoutDb());
    return NextResponse.json({ sheet: saved ?? SAMPLE_INPUT_SHEET, isSample: !saved });
  } catch (err) {
    log.error({ err: (err as Error).message }, 'GET /api/input-sheet failed');
    return NextResponse.json({ error: 'Could not load the input sheet.' }, { status: 500 });
  }
}

const list = z.array(z.string().trim().min(1).max(100)).min(1).max(30);
const Body = z.object({
  eventTypes: list,
  industries: list,
  clientProfiles: z.string().trim().min(1).max(3000),
  regions: list,
  monthsAhead: z.number().int().min(1).max(12),
  /** Companies we want to meet; optional, up to 100. */
  targetCompanies: z.array(z.string().trim().min(1).max(120)).max(100).default([]),
  /** Highest ticket (PHP) worth the spend; null = no limit. */
  maxTicketPhp: z.number().int().min(0).max(100_000_000).nullable().default(null),
  /** Free-text spend rules; optional. */
  spendRules: z.string().trim().max(1000).default(''),
});

/** PUT /api/input-sheet — save the input sheet Scout searches from. */
export async function PUT(request: Request) {
  const user = await getSignedInUser(request.headers);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          'Fill in at least one event type, industry and region, the client profiles, and 1 to 12 months ahead.',
      },
      { status: 400 },
    );
  }
  try {
    await saveInputSheet(await scoutDb(), parsed.data, user.email);
    log.info({ by: user.id }, 'input sheet saved');
    return NextResponse.json({ sheet: parsed.data });
  } catch (err) {
    log.error({ err: (err as Error).message }, 'PUT /api/input-sheet failed');
    return NextResponse.json({ error: 'Could not save the input sheet.' }, { status: 500 });
  }
}
