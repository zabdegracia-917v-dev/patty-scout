import { NextResponse } from 'next/server';
import { z } from 'zod';
import { restorePlaybook } from '@precast/shared';
import { getSignedInUser } from '../../../lib/auth';
import { growthLeadRefusal } from '../../../lib/growth-lead';
import { scoutDb } from '../../../lib/scout-db';
import { log } from '../../../lib/logger';

const Body = z.object({ version: z.number().int().min(0) });

/** POST /api/playbook/restore — go back to an earlier version (as a new version; history is kept). */
export async function POST(request: Request) {
  const user = await getSignedInUser(request.headers);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const refusal = growthLeadRefusal(user.email);
  if (refusal) return NextResponse.json({ error: refusal }, { status: 403 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  const version = await restorePlaybook(await scoutDb(), parsed.data.version, user.email);
  if (!version) {
    return NextResponse.json(
      { error: 'That version does not exist, or the playbook just changed. Reload and try again.' },
      { status: 409 },
    );
  }
  log.info(
    { restored: parsed.data.version, version: version.version, by: user.id },
    'playbook restored',
  );
  return NextResponse.json({ version });
}
