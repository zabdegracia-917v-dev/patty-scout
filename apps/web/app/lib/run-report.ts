import type { DiscoveryRun, TrackedEvent } from '@precast/shared';
import { log } from './logger';
import { gmailConfigFromEnv, parseRecipients, sendGmail, type GmailConfig } from './gmail';
import { buildRunEmail } from './run-email';

export type ReportOutcome = 'sent' | 'skipped' | 'failed';

export interface ReportChannels {
  fetchImpl?: typeof fetch;
  /** Slack incoming webhook. Default: `SCOUT_REPORT_WEBHOOK_URL`. */
  slackWebhookUrl?: string | null;
  /** Gmail sender. Default: built from GMAIL_CLIENT_ID / GMAIL_CLIENT_SECRET / GMAIL_REFRESH_TOKEN. */
  gmail?: GmailConfig | null;
  /** Who receives the email report. Default: `SCOUT_REPORT_EMAIL_TO`. */
  emailTo?: string | null;
  /** Events the run added to the tracker; shown as the "New events" list. */
  events?: TrackedEvent[];
  /** Link back to the app. Default: `BETTER_AUTH_URL`. */
  appUrl?: string;
}

/**
 * Send a finished run's report to every configured channel: Slack (incoming webhook) and
 * email (Gmail, HTML with a plain-text part). A channel that fails is logged and does not
 * stop the other one.
 *
 * Returns 'sent' if any channel got the report, 'failed' if one was configured and none did,
 * and 'skipped' if no channel is configured. Never throws: the report must not fail the run.
 */
export async function sendRunReport(
  run: DiscoveryRun | null,
  channels: ReportChannels = {},
): Promise<ReportOutcome> {
  if (!run) return 'skipped';
  const fetchImpl = channels.fetchImpl ?? fetch;
  const slackUrl =
    channels.slackWebhookUrl !== undefined ? channels.slackWebhookUrl : process.env.SCOUT_REPORT_WEBHOOK_URL;
  const gmail = channels.gmail !== undefined ? channels.gmail : gmailConfigFromEnv(process.env);
  const emailTo = channels.emailTo !== undefined ? channels.emailTo : process.env.SCOUT_REPORT_EMAIL_TO;
  const appUrl = channels.appUrl ?? process.env.BETTER_AUTH_URL ?? 'http://localhost:47320';
  let email: ReturnType<typeof buildRunEmail>;
  try {
    email = buildRunEmail(run, channels.events ?? [], appUrl);
  } catch (err) {
    log.warn({ runId: run.id, err: (err as Error).message }, 'could not build the run report');
    return 'failed';
  }

  const tasks: { channel: string; send: () => Promise<void> }[] = [];
  if (slackUrl?.trim()) {
    tasks.push({
      channel: 'slack',
      send: async () => {
        const res = await fetchImpl(slackUrl.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: email.text }),
        });
        if (!res.ok) throw new Error(`webhook answered HTTP ${res.status}`);
      },
    });
  }
  const { valid: recipients, invalid } = parseRecipients(emailTo);
  if (invalid.length) {
    log.warn({ runId: run.id, invalid }, 'SCOUT_REPORT_EMAIL_TO has addresses that do not look valid');
  }
  if (gmail && recipients.length) {
    tasks.push({
      channel: 'email',
      send: () =>
        sendGmail(
          gmail,
          { to: recipients.join(', '), subject: email.subject, text: email.text, html: email.html },
          fetchImpl,
        ),
    });
  }
  if (!tasks.length) {
    log.info({ runId: run.id }, 'run report not sent: no Slack webhook or email is configured');
    return 'skipped';
  }

  const results = await Promise.all(
    tasks.map(async ({ channel, send }) => {
      try {
        await send();
        return 'sent' as const;
      } catch (err) {
        log.warn({ runId: run.id, channel, err: (err as Error).message }, 'run report failed to send');
        return 'failed' as const;
      }
    }),
  );
  return results.includes('sent') ? 'sent' : 'failed';
}
