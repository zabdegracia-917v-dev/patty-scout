'use client';

import { useEffect, useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Heading } from '@astryxdesign/core/Heading';
import { Link } from '@astryxdesign/core/Link';
import { Text } from '@astryxdesign/core/Text';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import { splitList, type InputSheet as Sheet } from '@precast/shared';

interface Form {
  eventTypes: string;
  industries: string;
  clientProfiles: string;
  regions: string;
  monthsAhead: string;
  targetCompanies: string;
  maxTicketPhp: string;
  spendRules: string;
}

/** H1 — the growth team says what kinds of events and people Scout should look for. */
export function InputSheet() {
  const [form, setForm] = useState<Form | null>(null);
  const [isSample, setIsSample] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void fetch('/api/input-sheet')
      .then((r) => r.json())
      .then((d: { sheet?: Sheet; isSample?: boolean; error?: string }) => {
        if (!d.sheet) return setError(d.error ?? 'Could not load the input sheet.');
        setIsSample(!!d.isSample);
        setForm({
          eventTypes: d.sheet.eventTypes.join(', '),
          industries: d.sheet.industries.join(', '),
          clientProfiles: d.sheet.clientProfiles,
          regions: d.sheet.regions.join(', '),
          monthsAhead: String(d.sheet.monthsAhead),
          targetCompanies: (d.sheet.targetCompanies ?? []).join('\n'),
          maxTicketPhp: d.sheet.maxTicketPhp === null ? '' : String(d.sheet.maxTicketPhp),
          spendRules: d.sheet.spendRules ?? '',
        });
      })
      .catch(() => setError('Could not load the input sheet.'));
  }, []);

  async function save() {
    if (!form) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    const res = await fetch('/api/input-sheet', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        eventTypes: splitList(form.eventTypes),
        industries: splitList(form.industries),
        clientProfiles: form.clientProfiles,
        regions: splitList(form.regions),
        monthsAhead: Number(form.monthsAhead),
        targetCompanies: splitList(form.targetCompanies),
        maxTicketPhp: form.maxTicketPhp.trim() ? Number(form.maxTicketPhp.replace(/[,\s]/g, '')) : null,
        spendRules: form.spendRules,
      }),
    });
    setSaving(false);
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return setError(d.error ?? 'Could not save the input sheet.');
    setIsSample(false);
    setSaved(true);
  }

  const set = (k: keyof Form) => (v: string) => {
    setSaved(false);
    setForm((f) => (f ? { ...f, [k]: v } : f));
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col">
        <Text type="supporting" size="sm" weight="semibold">
          Scout
        </Text>
        <Heading level={1}>Input sheet</Heading>
        <Text type="supporting">
          What Scout looks for. Its next run builds its searches from this and from how you rated
          earlier events.
        </Text>
      </div>
      {isSample && (
        <Banner
          status="info"
          title="These are sample answers"
          description="Change them to what your team is going after, then save."
        />
      )}
      {!form ? (
        <Text type="supporting">{error ?? 'Loading…'}</Text>
      ) : (
        <div className="flex max-w-3xl flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <TextInput
              label="Event types"
              description="Separate with commas, for example Conference, Meetup."
              value={form.eventTypes}
              onChange={set('eventTypes')}
            />
            <TextInput
              label="Industries"
              description="Separate with commas."
              value={form.industries}
              onChange={set('industries')}
            />
            <TextInput
              label="Regions"
              description="Cities or countries, separated with commas."
              value={form.regions}
              onChange={set('regions')}
            />
            <TextInput
              label="Months ahead"
              description="How far ahead to look, 1 to 12."
              value={form.monthsAhead}
              onChange={set('monthsAhead')}
            />
          </div>
          <TextArea
            label="Client profiles"
            description="Who you want to meet: roles, company types, size."
            value={form.clientProfiles}
            rows={4}
            onChange={set('clientProfiles')}
          />
          <TextArea
            label="Companies we want to meet"
            isOptional
            description="Your target accounts, one per line or separated by commas. When an event lists one as a speaker, sponsor or exhibitor, it is marked first."
            value={form.targetCompanies}
            rows={4}
            onChange={set('targetCompanies')}
          />
          <TextInput
            label="Max ticket (PHP)"
            isOptional
            description="The highest ticket price worth the spend, in pesos. Leave blank for no limit. Events above it are flagged."
            value={form.maxTicketPhp}
            onChange={set('maxTicketPhp')}
          />
          <TextArea
            label="Spend rules"
            isOptional
            description="When is an event worth the spend? Scout applies these when it writes each event’s spend case."
            value={form.spendRules}
            rows={3}
            onChange={set('spendRules')}
          />
          {error && <Banner status="error" title={error} />}
          {saved && (
            <Banner
              status="success"
              title="Saved."
              description={
                <Link href="/">Run discovery on the events page to search with it.</Link>
              }
            />
          )}
          <div>
            <Button
              label="Save input sheet"
              variant="primary"
              isLoading={saving}
              isDisabled={saving}
              onClick={() => void save()}
            />
          </div>
        </div>
      )}
    </div>
  );
}
