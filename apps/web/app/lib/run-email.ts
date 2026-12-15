import type { DiscoveryRun, TrackedEvent } from '@precast/shared';

/** The run report as a person reads it: dates in Manila time, plain words, no IDs. */
export const REPORT_TIME_ZONE = 'Asia/Manila';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "15 Dec 2026, 2:19 PM" for an instant, in Manila time. */
export function formatDateTime(iso: string): string {
  if (Number.isNaN(Date.parse(iso))) return iso;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: REPORT_TIME_ZONE,
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const month = MONTHS[Number(get('month')) - 1] ?? '';
  const period = get('dayPeriod').toUpperCase();
  return `${get('day')} ${month} ${get('year')}, ${get('hour')}:${get('minute')} ${period}`;
}

/** "17 Mar 2027" for a calendar day written as YYYY-MM-DD. Not shifted by time zones. */
export function formatDay(day: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (!m) return day;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

/** A search error, said in plain words. The technical name is kept out of the email. */
export function plainFailure(error: string): string {
  if (/timeout/i.test(error)) return 'the search took too long to answer';
  if (/quota|limit|credit|402|429/i.test(error)) return 'the search service is out of searches for now';
  return 'the search service did not answer';
}

/** Scout's own notes, with markdown removed and any ISO dates made readable. */
export function cleanNotes(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/^#+\s*/gm, '')
    .replace(/`/g, '')
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, y, mo, d) => formatDay(`${y}-${mo}-${d}`))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

export interface RunEmail {
  subject: string;
  text: string;
  html: string;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function buildRunEmail(
  run: DiscoveryRun,
  events: TrackedEvent[] = [],
  appUrl = 'http://localhost:47320',
): RunEmail {
  const when = formatDateTime(run.startedAt);
  const failures = run.failures ?? [];
  const mode = run.mode === 'ai' ? 'Scout reviewed each event' : 'Matched by keywords (Scout did not review)';
  const searchName = run.provider === 'sample' ? 'sample events (no search key set)' : run.provider ? 'live Google Events search' : 'no search';
  const subject =
    `Scout: ${plural(run.added, 'new event')} added${failures.length ? `, ${plural(failures.length, 'search')} failed` : ''} · ${formatDateTime(run.startedAt).split(',')[0]}`;

  const added = events.filter((e) => e.runId === run.id && e.decision === 'new');
  const eventLines = added.flatMap((e) => [
    `• ${e.name}`,
    `  ${formatDay(e.startsOn)}${e.endsOn && e.endsOn !== e.startsOn ? ` to ${formatDay(e.endsOn)}` : ''} · ${e.city} · score ${e.score}/100`,
    `  Why: ${e.why}`,
    `  Worth the spend: ${e.spendCase}`,
    e.url ? `  Link: ${e.url}` : '',
    '',
  ]);
  const failureLines = failures.map((f) => `• "${f.query}": ${plainFailure(f.error)}`);

  const text = [
    `Scout discovery run · ${when}`,
    `Started by ${run.startedBy}`,
    '',
    `Found ${run.found} · Added ${run.added} · Already on the tracker ${run.duplicates} · Reviewed earlier events ${run.reviewed}`,
    `Search: ${searchName} · ${mode}`,
    '',
    added.length ? `NEW EVENTS (${added.length})` : 'NEW EVENTS',
    ...(added.length ? eventLines : ['No new events this run.', '']),
    ...(failures.length ? ['SEARCHES THAT DID NOT WORK', ...failureLines, ''] : []),
    ...(!added.length && run.summary ? ["SCOUT'S NOTES", cleanNotes(run.summary), ''] : []),
    `Next: rate the events and choose who goes at ${appUrl}`,
  ]
    .filter((l, i, all) => !(l === '' && all[i - 1] === ''))
    .join('\n');

  const h = escapeHtml;
  const eventHtml = added
    .map(
      (e) => `
      <tr><td style="padding:14px 0;border-top:1px solid #e5e7eb">
        <div style="font-weight:600;font-size:15px;color:#111827">${h(e.name)}</div>
        <div style="color:#4b5563;font-size:13px;margin:4px 0">${h(formatDay(e.startsOn))}${e.endsOn && e.endsOn !== e.startsOn ? ` to ${h(formatDay(e.endsOn))}` : ''} · ${h(e.city)} · score ${e.score}/100</div>
        <div style="font-size:14px;color:#111827"><b>Why:</b> ${h(e.why)}</div>
        <div style="font-size:14px;color:#111827;margin-top:4px"><b>Worth the spend:</b> ${h(e.spendCase)}</div>
        ${e.url ? `<div style="margin-top:6px"><a href="${h(e.url)}" style="color:#4837ff">View event</a></div>` : ''}
      </td></tr>`,
    )
    .join('');
  const failureHtml = failures.length
    ? `<h2 style="font-size:15px;margin:24px 0 6px;color:#92400e">Searches that did not work</h2>
       <ul style="margin:0;padding-left:18px;font-size:14px;color:#374151">${failures.map((f) => `<li>“${h(f.query)}”: ${h(plainFailure(f.error))}</li>`).join('')}</ul>`
    : '';
  const notesHtml =
    !added.length && run.summary
      ? `<h2 style="font-size:15px;margin:24px 0 6px">Scout’s notes</h2><div style="font-size:14px;color:#374151;white-space:pre-line">${h(cleanNotes(run.summary))}</div>`
      : '';
  const html = `<!doctype html><html><body style="margin:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif">
  <div style="max-width:640px;margin:0 auto;padding:24px">
    <div style="background:#ffffff;border-radius:12px;padding:24px 28px">
      <div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#4837ff;font-weight:700">Scout · event discovery</div>
      <h1 style="font-size:20px;margin:6px 0 4px;color:#111827">${h(plural(run.added, 'new event'))} added</h1>
      <div style="font-size:13px;color:#6b7280">Run on ${h(when)} (Manila time) · started by ${h(run.startedBy)}</div>
      <table role="presentation" style="width:100%;margin:18px 0;border-collapse:separate;border-spacing:8px 0">
        <tr>
          ${[
            ['Found', run.found],
            ['Added', run.added],
            ['Already tracked', run.duplicates],
            ['Reviewed earlier', run.reviewed],
          ]
            .map(
              ([label, n]) =>
                `<td style="background:#f5f3ff;border-radius:8px;padding:10px;text-align:center"><div style="font-size:22px;font-weight:700;color:#3730a3">${n}</div><div style="font-size:12px;color:#4b5563">${label}</div></td>`,
            )
            .join('')}
        </tr>
      </table>
      <div style="font-size:13px;color:#4b5563">Search: ${h(searchName)} · ${h(mode)}</div>
      <h2 style="font-size:15px;margin:24px 0 0;color:#111827">New events</h2>
      ${added.length ? `<table role="presentation" style="width:100%;border-collapse:collapse">${eventHtml}</table>` : '<div style="font-size:14px;color:#4b5563;margin-top:6px">No new events this run.</div>'}
      ${failureHtml}
      ${notesHtml}
      <div style="margin-top:28px"><a href="${h(appUrl)}" style="display:inline-block;background:#4837ff;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-size:14px;font-weight:600">Rate the events and choose who goes</a></div>
    </div>
    <div style="font-size:12px;color:#9ca3af;text-align:center;margin-top:14px">Sent by Scout. Scout never contacts clients; the growth team decides what happens next.</div>
  </div></body></html>`;

  return { subject, text, html };
}
