'use client';

import { useState } from 'react';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Link } from '@astryxdesign/core/Link';
import { Text } from '@astryxdesign/core/Text';
import {
  MAX_LOOKUP_SEARCHES,
  safeEventUrl,
  type PresenceKind,
  type TrackedEvent,
} from '@precast/shared';

const KIND_LABEL: Record<PresenceKind, string> = {
  speaker: 'Speaker',
  sponsor: 'Sponsor',
  exhibitor: 'Exhibitor',
  organizer: 'Organizer',
  partner: 'Partner',
  mentioned: 'Mentioned',
};

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'source';
  }
}

/**
 * Who the event lists publicly — speakers, sponsors, exhibitors — target accounts first.
 * Looked up on demand, because each lookup uses web searches.
 */
export function WhosThere({
  event,
  onChanged,
}: {
  event: TrackedEvent;
  onChanged: () => Promise<void>;
}) {
  const [looking, setLooking] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const found = event.whosThere?.status === 'done' ? event.whosThere : null;
  const running = looking || event.whosThere?.status === 'running';

  async function look() {
    setLooking(true);
    setMessage(null);
    const res = await fetch(`/api/events/${event.id}/whos-there`, { method: 'POST' });
    const d = (await res.json().catch(() => ({}))) as { keywordsOnly?: boolean; error?: string };
    setLooking(false);
    if (!res.ok) setMessage({ ok: false, text: d.error ?? 'Could not look that up.' });
    await onChanged();
  }

  const targets = found?.entries.filter((e) => e.target).length ?? 0;

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col">
          <Text size="sm" weight="semibold">
            Who’s there
          </Text>
          <Text type="supporting" size="sm">
            {found
              ? `${found.entries.length} compan${found.entries.length === 1 ? 'y' : 'ies'} listed` +
                (targets ? ` · ${targets} target account${targets === 1 ? '' : 's'}` : '') +
                ` · checked ${new Date(found.checkedAt ?? found.startedAt).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}`
              : 'Speakers, sponsors and exhibitors the event lists publicly. Attendee lists are not published.'}
          </Text>
        </div>
        <Button
          label={running ? 'Looking…' : found ? 'Look again' : 'Find who’s there'}
          variant="secondary"
          size="sm"
          isLoading={running}
          isDisabled={running}
          onClick={() => void look()}
        />
      </div>
      {!found && !running && (
        <Text type="supporting" size="sm">
          Uses up to {MAX_LOOKUP_SEARCHES} web searches from your search allowance.
        </Text>
      )}
      {message && <Banner status="error" title={message.text} />}

      {found?.mode === 'keywords' && (
        <Banner
          status="warning"
          title="Scout’s AI didn’t answer, so these are the pages a web search found and your target companies they name. Open a page to see who is speaking or sponsoring."
        />
      )}

      {found && found.entries.length === 0 && (
        <Text type="supporting" size="sm">
          {found.mode === 'keywords'
            ? 'None of your target companies appear in what the search found.'
            : 'The pages Scout read list no speakers, sponsors or exhibitors yet.'}
        </Text>
      )}

      {found && found.entries.length > 0 && (
        <ul className="flex flex-col">
          {found.entries.map((e, i) => (
            <li
              key={`${e.company}-${e.person ?? ''}-${i}`}
              className="flex flex-col gap-0.5 border-t border-border py-2 first:border-t-0"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Text weight="semibold">{e.company}</Text>
                {e.target && <Badge variant="success" label="Target account" />}
                {e.fitsProfile && <Badge variant="info" label="Fits your clients" />}
                <Badge variant="neutral" label={KIND_LABEL[e.kind]} />
              </div>
              {(e.person || e.role) && (
                <Text size="sm">{[e.person, e.role].filter(Boolean).join(', ')}</Text>
              )}
              <Text type="supporting" size="sm">
                {e.why ? `${e.why} · ` : ''}
                {safeEventUrl(e.sourceUrl) && (
                  <Link href={safeEventUrl(e.sourceUrl)!} isExternalLink>
                    {host(e.sourceUrl)}
                  </Link>
                )}
              </Text>
            </li>
          ))}
        </ul>
      )}

      {found && found.pages.length > 0 && (
        <details>
          <summary className="cursor-pointer">
            <Text type="supporting" size="sm">
              Pages {found.mode === 'keywords' ? 'found' : 'Scout used'} ({found.pages.length})
            </Text>
          </summary>
          <ul className="mt-1 flex flex-col gap-1">
            {found.pages.map((p) => (
              <li key={p.url}>
                {safeEventUrl(p.url) ? (
                  <Link href={safeEventUrl(p.url)!} isExternalLink>
                    {p.title}
                  </Link>
                ) : (
                  <Text size="sm">{p.title}</Text>
                )}
                {p.snippet && (
                  <Text type="supporting" size="sm">
                    {' '}
                    · {p.snippet}
                  </Text>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
