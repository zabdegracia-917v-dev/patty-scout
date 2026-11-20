'use client';

import { useCallback, useEffect, useState } from 'react';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import {
  applyRuleChanges,
  type DiscoveryRun,
  type PlaybookProposal,
  type PlaybookVersion,
} from '@precast/shared';

function date(iso: string): string {
  return new Date(iso).toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** The learning loop: Scout reviews a run (L1), the growth lead approves (L2), runs follow it. */
export function Playbook() {
  const [current, setCurrent] = useState<PlaybookVersion | null>(null);
  const [history, setHistory] = useState<PlaybookVersion[]>([]);
  const [proposals, setProposals] = useState<PlaybookProposal[]>([]);
  const [lastRun, setLastRun] = useState<DiscoveryRun | null>(null);
  const [feedback, setFeedback] = useState('');
  const [working, setWorking] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const [pb, rn] = await Promise.all([fetch('/api/playbook'), fetch('/api/runs')]);
    const d = (await pb.json().catch(() => ({}))) as {
      current?: PlaybookVersion;
      history?: PlaybookVersion[];
      proposals?: PlaybookProposal[];
      error?: string;
    };
    const r = (await rn.json().catch(() => ({}))) as { runs?: DiscoveryRun[] };
    if (!pb.ok || !d.current) {
      setMessage({ ok: false, text: d.error ?? 'Could not load the playbook.' });
      return;
    }
    setCurrent(d.current);
    setHistory(d.history ?? []);
    setProposals(d.proposals ?? []);
    setLastRun((r.runs ?? []).find((x) => x.status !== 'running') ?? null);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function call(label: string, url: string, body: unknown, success: string) {
    setWorking(label);
    setMessage(null);
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    setWorking(null);
    setMessage(
      res.ok ? { ok: true, text: success } : { ok: false, text: d.error ?? 'That failed.' },
    );
    if (res.ok) setFeedback('');
    await load();
  }

  const pending = proposals.find((p) => p.status === 'pending') ?? null;
  const preview = pending && current ? applyRuleChanges(current.rules, pending.changes) : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col">
          <Text type="supporting" size="sm" weight="semibold">
            Scout
          </Text>
          <Heading level={1}>Playbook</Heading>
          <Text type="supporting">
            {current && current.version > 0
              ? `Version ${current.version} · approved by ${current.approvedBy} on ${date(current.createdAt)}`
              : 'No rules yet. Every discovery run follows the rules approved here.'}
          </Text>
        </div>
        <Button
          label={working === 'review' ? 'Scout is reviewing…' : 'Review the last run'}
          variant="primary"
          isLoading={working === 'review'}
          isDisabled={!!working || !!pending || !lastRun}
          onClick={() =>
            void call(
              'review',
              '/api/playbook/review',
              { runId: lastRun?.id ?? null },
              'Scout reviewed the run. Its suggestions are below.',
            )
          }
        />
      </div>

      {!lastRun && (
        <Text type="supporting" size="sm">
          Run discovery and rate some events first; Scout learns from your ratings.
        </Text>
      )}
      {message && (
        <Banner
          status={message.ok ? 'success' : 'error'}
          title={message.ok ? message.text : 'Something went wrong'}
          description={message.ok ? undefined : message.text}
        />
      )}

      {pending && (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="warning" label="Waiting for the growth lead" />
            <Text type="supporting" size="sm">
              Scout’s review · asked by {pending.requestedBy} · {date(pending.createdAt)}
            </Text>
          </div>
          <div className="whitespace-pre-wrap">
            <Text>{pending.review}</Text>
          </div>
          {pending.feedback && (
            <Text type="supporting" size="sm">
              Revised after feedback: “{pending.feedback}”
            </Text>
          )}
          {pending.changes.length === 0 ? (
            <Text type="supporting">Scout suggests no changes this time.</Text>
          ) : (
            <ul className="flex flex-col gap-2">
              {pending.changes.map((c, i) => (
                <li key={i} className="flex flex-col gap-0.5 rounded-lg border border-border p-2">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={c.change === 'add' ? 'success' : 'error'}
                      label={c.change === 'add' ? 'Add' : 'Remove'}
                    />
                    <Text weight="semibold">{c.rule}</Text>
                  </div>
                  <Text type="supporting" size="sm">
                    {c.reason}
                  </Text>
                </li>
              ))}
            </ul>
          )}
          {preview && pending.changes.length > 0 && (
            <Text type="supporting" size="sm">
              Approving makes version {(current?.version ?? 0) + 1} with {preview.length} rule
              {preview.length === 1 ? '' : 's'}. You can restore any earlier version later.
            </Text>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              label="Approve and update the playbook"
              variant="primary"
              isLoading={working === 'approve'}
              isDisabled={!!working}
              onClick={() =>
                void call(
                  'approve',
                  `/api/playbook/proposals/${pending.id}`,
                  { action: 'approve' },
                  'Playbook updated. The next run starts from it.',
                )
              }
            />
            <Button
              label="Reject"
              variant="ghost"
              isDisabled={!!working}
              onClick={() =>
                void call(
                  'reject',
                  `/api/playbook/proposals/${pending.id}`,
                  { action: 'reject' },
                  'Rejected. The playbook is unchanged.',
                )
              }
            />
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-64 flex-1">
              <TextInput
                label="Feedback for Scout"
                description="Say what to change, for example “keep webinars, but only free ones”."
                value={feedback}
                isDisabled={!!working}
                onChange={setFeedback}
              />
            </div>
            <Button
              label={working === 'revise' ? 'Revising…' : 'Ask Scout to revise'}
              variant="secondary"
              isLoading={working === 'revise'}
              isDisabled={!!working || !feedback.trim()}
              onClick={() =>
                void call(
                  'revise',
                  `/api/playbook/proposals/${pending.id}`,
                  { action: 'revise', feedback },
                  'Scout revised its suggestions.',
                )
              }
            />
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Heading level={2}>Current rules</Heading>
        {!current ? (
          <Text type="supporting">Loading…</Text>
        ) : current.rules.length === 0 ? (
          <EmptyState
            title="No rules yet"
            description="After a run, review it here. Rules you approve guide every run after that."
          />
        ) : (
          <ol className="flex list-decimal flex-col gap-1 pl-6">
            {current.rules.map((r) => (
              <li key={r}>
                <Text>{r}</Text>
              </li>
            ))}
          </ol>
        )}
      </div>

      {history.length > 0 && (
        <div className="flex flex-col gap-2">
          <Heading level={2}>History</Heading>
          <ul className="flex flex-col rounded-lg border border-border">
            {[
              ...history,
              // The empty start, so even the first approved version can be undone.
              {
                version: 0,
                rules: [],
                note: 'Empty playbook (the start)',
                approvedBy: '',
                proposalId: null,
                restoredFrom: null,
                createdAt: '',
              } satisfies PlaybookVersion,
            ].map((v) => (
              <li
                key={v.version}
                className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2 last:border-b-0"
              >
                <Badge
                  variant={v.version === current?.version ? 'success' : 'neutral'}
                  label={`v${v.version}`}
                />
                <span className="min-w-0 flex-1">
                  <Text size="sm">{v.note || '—'}</Text>
                  <Text type="supporting" size="sm">
                    {' '}
                    {v.approvedBy ? ` · ${v.approvedBy} · ${date(v.createdAt)}` : ''} ·{' '}
                    {v.rules.length} rule{v.rules.length === 1 ? '' : 's'}
                  </Text>
                </span>
                {v.version !== current?.version && (
                  <Button
                    label="Restore this version"
                    variant="ghost"
                    size="sm"
                    isDisabled={!!working}
                    onClick={() =>
                      void call(
                        'restore',
                        '/api/playbook/restore',
                        { version: v.version },
                        `Restored version ${v.version} as a new version.`,
                      )
                    }
                  />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
