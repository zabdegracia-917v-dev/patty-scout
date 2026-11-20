import { NextResponse } from 'next/server';
import { z } from 'zod';
import { RELEVANCE, canAttend, decideEvent, getEvent } from '@precast/shared';
import { getSignedInUser } from '../../../lib/auth';
import { listTeam, scoutDb } from '../../../lib/scout-db';
import { log } from '../../../lib/logger';

const Body = z
  .object({
    rating: z.enum(RELEVANCE).nullable().optional(),
    decision: z.enum(['attend', 'skip', 'undo']).optional(),
    /** Team members' emails: who goes. */
    attendees: z.array(z.string().trim().max(320)).max(20).optional(),
  })
  .refine((b) => b.rating !== undefined || b.decision !== undefined || b.attendees !== undefined);

/**
 * POST /api/events/:id — the team rates relevance (H2) and decides whether to attend
 * and who goes (G1). Attending needs a high or medium rating and at least one person.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSignedInUser(request.headers);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const { id } = await params;
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!/^[0-9a-f-]{36}$/i.test(id) || !parsed.success) {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
  const { rating, decision, attendees: emails } = parsed.data;
  try {
    const db = await scoutDb();
    const event = await getEvent(db, id);
    if (!event) return NextResponse.json({ error: 'Event not found.' }, { status: 404 });

    let attendees;
    if (emails) {
      // Only people on the team can be sent, never an arbitrary address.
      const team = await listTeam();
      attendees = emails.map((e) => team.find((m) => m.email.toLowerCase() === e.toLowerCase()));
      if (attendees.some((a) => !a)) {
        return NextResponse.json({ error: 'Someone picked is not on the team.' }, { status: 400 });
      }
    }
    const nextRating = rating === undefined ? event.rating : rating;
    const nextAttendees = attendees ?? event.attendees;
    let next = decision === 'undo' ? 'new' : decision;
    if (next === 'attend' && !canAttend(nextRating, nextAttendees as never)) {
      return NextResponse.json(
        { error: 'Rate it high or medium and pick who goes before marking it as attending.' },
        { status: 400 },
      );
    }
    // An attending event that loses its rating or its last attendee goes back to undecided.
    if (!next && event.decision === 'attend' && !canAttend(nextRating, nextAttendees as never)) {
      next = 'new';
    }
    const updated = await decideEvent(
      db,
      id,
      {
        rating,
        decision: next as 'new' | 'attend' | 'skip' | undefined,
        attendees: attendees as never,
      },
      user.email,
    );
    log.info({ id, rating, decision: next, by: user.id }, 'event decided');
    return NextResponse.json({ event: updated });
  } catch (err) {
    log.error({ err: (err as Error).message }, 'POST /api/events/:id failed');
    return NextResponse.json({ error: 'Could not save that.' }, { status: 500 });
  }
}
