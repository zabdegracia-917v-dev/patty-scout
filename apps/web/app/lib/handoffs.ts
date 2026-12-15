import type { TrackedEvent } from '@precast/shared';

/**
 * The hand-off to Envoy (cold messages): the events the growth team picked to attend,
 * with who goes. Envoy reads this list; Scout never sends anything itself.
 */
export interface Handoff {
  eventId: string;
  name: string;
  url: string | null;
  city: string;
  startsOn: string;
  endsOn: TrackedEvent['endsOn'];
  industries: string[];
  rating: TrackedEvent['rating'];
  decidedBy: string | null;
  attendees: TrackedEvent['attendees'];
}

export function handoffsFrom(events: TrackedEvent[]): Handoff[] {
  return events
    .filter((e) => e.decision === 'attend')
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
    .map((e) => ({
      eventId: e.id,
      name: e.name,
      url: e.url,
      city: e.city,
      startsOn: e.startsOn,
      endsOn: e.endsOn,
      industries: e.industries,
      rating: e.rating,
      decidedBy: e.decidedBy,
      attendees: e.attendees,
    }));
}
