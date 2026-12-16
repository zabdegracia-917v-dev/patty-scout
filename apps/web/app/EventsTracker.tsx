'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge, type BadgeVariant } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Heading } from '@astryxdesign/core/Heading';
import { Link } from '@astryxdesign/core/Link';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Text } from '@astryxdesign/core/Text';
import { WhosThere } from './WhosThere';
import {
  canAttend,
  safeEventUrl,
  type DiscoveryRun,
  type Relevance,
  type TeamMember,
  type TrackedEvent,
} from '@precast/shared';

type Filter = 'rate' | 'decide' | 'attend' | 'skip' | 'past';

/** What the run button gets back: the run, or why it has no result. */
interface RunOutcome {
  run?: DiscoveryRun;
  keywordsOnly?: boolean;
  error?: string;
}

/**
 * Poll the run list until this run is no longer "running", for up to about 15 minutes.
 * A run that never finishes is reported as still going, not as failed.
 */
async function waitForRun(id: string): Promise<RunOutcome> {
  for (let attempt = 0; attempt < 300; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const res = await fetch('/api/runs');
    const body = (await res.json().catch(() => ({}))) as { runs?: DiscoveryRun[] };
    const run = body.runs?.find((r) => r.id === id);
    if (run && run.status !== 'running') {
      return { run, keywordsOnly: run.mode === 'keywords' };
    }
  }
  return { error: 'The run is still going. Check the runs list in a few minutes.' };
}
const FILTERS: { value: Filter; label: string; test: (e: TrackedEvent) => boolean }[] = [
  { value: 'rate', label: 'To rate', test: (e) => e.decision === 'new' && !e.rating },
  {
    value: 'decide',
    label: 'To decide',
    test: (e) => e.decision === 'new' && !!e.rating && e.assessedBy !== 'imported',
  },
  { value: 'attend', label: 'Attending', test: (e) => e.decision === 'attend' },
  { value: 'skip', label: 'Skipped', test: (e) => e.decision === 'skip' },
  { value: 'past', label: 'Past events', test: (e) => e.assessedBy === 'imported' },
];

const SOURCE: Record<TrackedEvent['source'], string> = {
  google: 'Google',
  eventbrite: 'Eventbrite',
  linkedin: 'LinkedIn (via Google)',
  sheet: 'Past events sheet',
};
const FORMAT: Record<TrackedEvent['format'], string> = {
  in_person: 'In person',
  online: 'Online',
  hybrid: 'Hybrid',
};

function scoreVariant(score: number): BadgeVariant {
  if (score >= 75) return 'success';
  if (score >= 50) return 'warning';
  return 'neutral';
}

function when(e: TrackedEvent): string {
  const fmt = (d: string) =>
    new Date(`${d}T00:00:00`).toLocaleDateString('en-PH', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  return e.endsOn && e.endsOn !== e.startsOn
    ? `${fmt(e.startsOn)} to ${fmt(e.endsOn)}`
    : fmt(e.startsOn);
}

function RunReport({ run }: { run: DiscoveryRun }) {
  const at = new Date(run.startedAt).toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  const status =
    run.status === 'running' ? 'Running now' : run.status === 'failed' ? 'Failed' : 'Last run';
  return (
    <details className="rounded-lg border border-border px-3 py-2">
      <summary className="cursor-pointer">
        <Text size="sm" weight="semibold">
          {status} · {at}
        </Text>
        {run.provider && (
          <Text type="supporting" size="sm">
            {' '}
            · {run.provider === 'sample' ? 'sample events' : 'Google Events'}
          </Text>
        )}
        {run.mode === 'keywords' && (
          <Text type="supporting" size="sm">
            {' '}
            · matched by keywords (Scout’s AI did not answer)
          </Text>
        )}
        <Text type="supporting" size="sm">
          {' '}
          · {run.searches.length} searches · {run.found} found · {run.added} added ·{' '}
          {run.reviewed ? `${run.reviewed} earlier reviewed · ` : ''}
          {run.duplicates} duplicates skipped · {run.failures.length} failed
        </Text>
      </summary>
      <div className="mt-2 flex flex-col gap-2">
        {run.searches.length > 0 && (
          <Text size="sm" weight="semibold">
            Searches used
          </Text>
        )}
        {run.searches.length > 0 && (
          <ul className="flex flex-col gap-1">
            {run.searches.map((s) => (
              <li key={s.query}>
                <Text size="sm">“{s.query}”</Text>
                <Text type="supporting" size="sm">
                  {' '}
                  · {s.why}
                </Text>
              </li>
            ))}
          </ul>
        )}
        {run.failures.map((f, i) => (
          <Text key={i} size="sm">
            Failed: “{f.query}” on {f.source}: {f.error}
          </Text>
        ))}
        {run.summary && (
          <div className="whitespace-pre-wrap">
            <Text type="supporting" size="sm">
              {run.summary}
            </Text>
          </div>
        )}
      </div>
    </details>
  );
}

export function EventsTracker() {
  const [events, setEvents] = useState<TrackedEvent[] | null>(null);
  const [runs, setRuns] = useState<DiscoveryRun[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('rate');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; warn?: boolean; text: string } | null>(
    null,
  );

  const load = useCallback(async () => {
    const [ev, rn] = await Promise.all([fetch('/api/events'), fetch('/api/runs')]);
    const e = (await ev.json().catch(() => ({}))) as { events?: TrackedEvent[]; error?: string };
    const r = (await rn.json().catch(() => ({}))) as { runs?: DiscoveryRun[] };
    if (!ev.ok || !e.events) {
      setLoadError(e.error ?? 'Could not load the events tracker.');
      setEvents([]);
    } else {
      setLoadError(null);
      setEvents(e.events);
    }
    setRuns(r.runs ?? []);
  }, []);

  useEffect(() => {
    void load();
    void fetch('/api/team')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { team?: TeamMember[] } | null) => d?.team && setTeam(d.team))
      .catch(() => undefined);
  }, [load]);

  const all = events ?? [];
  const count = (f: Filter) => all.filter(FILTERS.find((x) => x.value === f)!.test).length;
  const visible = useMemo(
    () => (events ?? []).filter(FILTERS.find((x) => x.value === filter)!.test),
    [events, filter],
  );
  // The open event stays open after rating it, even though it moves to "To decide".
  const selected = all.find((e) => e.id === selectedId) ?? visible[0] ?? null;

  async function change(
    e: TrackedEvent,
    body: { rating?: Relevance; decision?: 'attend' | 'skip' | 'undo'; attendees?: string[] },
    moveOn = false,
  ) {
    setBusy(true);
    setMessage(null);
    const index = visible.findIndex((x) => x.id === e.id);
    const res = await fetch(`/api/events/${e.id}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    setBusy(false);
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      setMessage({ ok: false, text: d.error ?? 'Could not save that.' });
      return;
    }
    if (moveOn) setSelectedId((visible[index + 1] ?? visible[index - 1])?.id ?? null);
    else setSelectedId(e.id);
    await load();
  }

  async function runDiscovery() {
    setRunning(true);
    setMessage(null);
    const res = await fetch('/api/runs', { method: 'POST' });
    const started = (await res.json().catch(() => ({}))) as RunOutcome;
    // 202: the run carries on in the background, so wait for its result.
    const d: RunOutcome =
      res.status === 202 && started.run ? await waitForRun(started.run.id) : started;
    const ok = res.ok && !d.error && d.run?.status !== 'failed';
    setRunning(false);
    setMessage(
      ok && d.run && d.keywordsOnly
        ? {
            ok: false,
            warn: true,
            text: `Scout’s AI didn’t answer, so this run matched events by keywords: ${d.run.added} added, ${d.run.duplicates} already on the tracker. They are marked “Keyword match” and were not reviewed by Scout.`,
          }
        : ok && d.run
          ? {
              ok: true,
              text: `Run finished: ${d.run.added} new event${d.run.added === 1 ? '' : 's'} added${d.run.reviewed ? `, ${d.run.reviewed} earlier event${d.run.reviewed === 1 ? '' : 's'} reviewed by Scout` : ''}, ${d.run.duplicates} duplicate${d.run.duplicates === 1 ? '' : 's'} skipped.`,
            }
          : { ok: false, text: d.error ?? 'The run failed.' },
    );
    setFilter('rate');
    setSelectedId(null);
    await load();
  }

  const lastRun = runs[0];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col">
          <Text type="supporting" size="sm" weight="semibold">
            Scout
          </Text>
          <Heading level={1}>Events</Heading>
          <Text type="supporting">
            {count('rate')} to rate · {count('decide')} to decide · {count('attend')} attending
          </Text>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            label="Export CSV"
            variant="secondary"
            onClick={() => {
              window.location.href = '/api/events/export';
            }}
          />
          <Button
            label={running ? 'Searching for events…' : 'Run discovery'}
            variant="primary"
            isLoading={running}
            isDisabled={running}
            onClick={() => void runDiscovery()}
          />
        </div>
      </div>

      {lastRun?.provider && lastRun.provider !== 'sample' ? (
        <Banner
          status="info"
          title="Live search"
          description="The last run searched Google Events, which includes Eventbrite and LinkedIn events. Events marked Sample came from earlier test runs. Attending does not yet hand leads to outreach."
        />
      ) : (
        <Banner
          status="info"
          title="Preview"
          description="Search results are sample events, not live Google, Eventbrite or LinkedIn results, until a search key is set up. Attending does not yet hand leads to outreach."
        />
      )}
      {message && (
        <Banner
          status={message.ok ? 'success' : message.warn ? 'warning' : 'error'}
          title={message.ok || message.warn ? message.text : 'Something went wrong'}
          description={message.ok || message.warn ? undefined : message.text}
        />
      )}
      {loadError && <Banner status="error" title="Tracker unavailable" description={loadError} />}
      {lastRun && <RunReport run={lastRun} />}

      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden rounded-lg border border-border md:grid-cols-[minmax(320px,2fr)_3fr]">
        <div className="flex min-h-0 flex-col border-b border-border md:border-b-0 md:border-r">
          <div
            role="group"
            aria-label="Show"
            className="flex flex-wrap gap-2 border-b border-border p-2"
          >
            {FILTERS.map((f) => (
              <Button
                key={f.value}
                label={`${f.label} · ${count(f.value)}`}
                size="sm"
                variant={f.value === filter ? 'primary' : 'ghost'}
                onClick={() => {
                  setFilter(f.value);
                  setSelectedId(null);
                }}
              />
            ))}
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto" aria-label="Events">
            {events === null && (
              <li className="p-4">
                <Text type="supporting">Loading…</Text>
              </li>
            )}
            {events !== null && visible.length === 0 && (
              <li className="p-6">
                <EmptyState
                  title={
                    all.length === 0
                      ? 'No events on the tracker yet'
                      : `Nothing ${FILTERS.find((f) => f.value === filter)!.label.toLowerCase()}`
                  }
                  description={
                    all.length === 0
                      ? 'Run discovery to search for upcoming events that match the input sheet.'
                      : 'Events move here as you rate and decide on them.'
                  }
                />
              </li>
            )}
            {visible.map((e) => {
              const active = selected?.id === e.id;
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(e.id)}
                    aria-current={active ? 'true' : undefined}
                    className={`flex w-full flex-col gap-0.5 border-b border-border px-3 py-2 text-left ${
                      active
                        ? 'bg-tint-hover shadow-[inset_3px_0_0_var(--color-accent)]'
                        : 'hover:bg-tint-hover'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Badge variant={scoreVariant(e.score)} label={`${e.score}`} />
                      <span className="min-w-0 flex-1 truncate">
                        <Text weight="semibold">{e.name}</Text>
                      </span>
                      {e.assessedBy === 'keywords' && (
                        <Badge variant="neutral" label="Keyword match" />
                      )}
                      {e.foundVia === 'sample' && <Badge variant="neutral" label="Sample" />}
                    </div>
                    <span className="truncate">
                      <Text type="supporting" size="sm">
                        {when(e)} · {e.city} · {FORMAT[e.format]} · {e.eventType}
                      </Text>
                    </span>
                    <span className="truncate">
                      <Text size="sm">{e.why}</Text>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="flex min-h-0 flex-col overflow-y-auto p-4">
          {!selected ? (
            <div className="flex flex-col gap-2">
              <Text type="supporting">Pick an event to rate it.</Text>
              {all.length > 0 && count('rate') + count('decide') === 0 && (
                <Text type="supporting">
                  None fit? <Link href="/input-sheet">Refine the input sheet</Link> and run
                  discovery again.
                </Text>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={scoreVariant(selected.score)}
                    label={
                      selected.assessedBy === 'keywords'
                        ? `Keyword score: ${selected.score}/100`
                        : `Scout: ${selected.score}/100`
                    }
                  />
                  <Badge variant="neutral" label={selected.eventType} />
                  {selected.assessedBy === 'keywords' && (
                    <Badge variant="warning" label="Matched by keywords, not reviewed by Scout" />
                  )}
                  {selected.foundVia === 'sample' && (
                    <Badge variant="warning" label="Sample event, not real" />
                  )}
                  {selected.decision === 'attend' && <Badge variant="success" label="Attending" />}
                  {selected.decision === 'skip' && <Badge variant="neutral" label="Skipped" />}
                </div>
                <Heading level={2}>{selected.name}</Heading>
                <Text>
                  {when(selected)} · {selected.city} · {FORMAT[selected.format]}
                </Text>
                <Text type="supporting" size="sm">
                  {[selected.organizer, selected.ticketCost, selected.industries.join(', ')]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
                <Text type="supporting" size="sm">
                  Found on {SOURCE[selected.source]}
                  {safeEventUrl(selected.url) && (
                    <>
                      {' · '}
                      <Link href={safeEventUrl(selected.url)!} isExternalLink>
                        Event page
                      </Link>
                    </>
                  )}
                </Text>
              </div>

              <Text size="sm">{selected.description}</Text>

              <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3">
                <div className="flex flex-col gap-0.5">
                  <Text size="sm" weight="semibold">
                    Why it fits
                  </Text>
                  <Text size="sm">{selected.why}</Text>
                </div>
                <div className="flex flex-col gap-0.5">
                  <Text size="sm" weight="semibold">
                    Is it worth the spend?
                  </Text>
                  <Text size="sm">{selected.spendCase}</Text>
                </div>
              </div>

              <WhosThere event={selected} onChanged={load} />

              <SegmentedControl
                label="How relevant is it?"
                size="sm"
                value={selected.rating ?? ''}
                isDisabled={busy}
                onChange={(v) => void change(selected, { rating: v as Relevance })}
              >
                <SegmentedControlItem value="high" label="High" />
                <SegmentedControlItem value="medium" label="Medium" />
                <SegmentedControlItem value="low" label="Low" />
              </SegmentedControl>

              <div className="flex flex-col gap-1">
                <Text size="sm" weight="semibold">
                  Who goes?
                </Text>
                {team.length === 0 && (
                  <Text type="supporting" size="sm">
                    Nobody else has signed up yet.
                  </Text>
                )}
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {team.map((m) => {
                    const going = selected.attendees.some(
                      (a) => a.email.toLowerCase() === m.email.toLowerCase(),
                    );
                    return (
                      <CheckboxInput
                        key={m.email}
                        label={m.name}
                        value={going}
                        isDisabled={busy}
                        onChange={(checked) => {
                          const emails = selected.attendees.map((a) => a.email);
                          void change(selected, {
                            attendees: checked
                              ? [...emails, m.email]
                              : emails.filter((x) => x.toLowerCase() !== m.email.toLowerCase()),
                          });
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selected.decision === 'new' ? (
                  <>
                    <Button
                      label="Attend"
                      variant="primary"
                      isDisabled={busy || !canAttend(selected.rating, selected.attendees)}
                      onClick={() => void change(selected, { decision: 'attend' }, true)}
                    />
                    <Button
                      label="Skip"
                      variant="ghost"
                      isDisabled={busy}
                      onClick={() => void change(selected, { decision: 'skip' }, true)}
                    />
                    {!canAttend(selected.rating, selected.attendees) && (
                      <Text type="supporting" size="sm">
                        To attend, rate it high or medium and pick who goes.
                      </Text>
                    )}
                  </>
                ) : (
                  <Button
                    label="Undo decision"
                    variant="ghost"
                    isDisabled={busy}
                    onClick={() => void change(selected, { decision: 'undo' })}
                  />
                )}
              </div>
              {selected.decision === 'attend' && (
                <Text type="supporting" size="sm">
                  Next: the leads you meet here go to outreach (flowchart 2). That hand-off is not
                  connected yet.
                </Text>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
