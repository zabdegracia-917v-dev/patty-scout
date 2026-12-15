/**
 * Send an email through the Gmail API as the Google account that granted the refresh token.
 *
 * Needs a Google Cloud OAuth client with the Gmail API enabled and the `gmail.send` scope,
 * and a refresh token for it: GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN.
 * Nothing here reads a password or a key that is not one of those three.
 */
export interface GmailConfig {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}

export function gmailConfigFromEnv(env: NodeJS.ProcessEnv = process.env): GmailConfig | null {
  const clientId = env.GMAIL_CLIENT_ID?.trim();
  const clientSecret = env.GMAIL_CLIENT_SECRET?.trim();
  const refreshToken = env.GMAIL_REFRESH_TOKEN?.trim();
  if (!clientId || !clientSecret || !refreshToken) return null;
  return { clientId, clientSecret, refreshToken };
}

const EMAIL = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

/**
 * `SCOUT_REPORT_EMAIL_TO`: one address, or several separated by commas. Returns the valid
 * addresses and the ones that look wrong, so a typo is reported rather than silently dropped.
 */
export function parseRecipients(raw: string | null | undefined): { valid: string[]; invalid: string[] } {
  const items = (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    valid: items.filter((s) => EMAIL.test(s)),
    invalid: items.filter((s) => !EMAIL.test(s)),
  };
}

/** A body part, base64 with Gmail-safe 76-column lines, so any characters survive. */
function part(contentType: string, body: string): string[] {
  return [
    `Content-Type: ${contentType}; charset="UTF-8"`,
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(body, 'utf8').toString('base64').replace(/.{1,76}/g, '$&\r\n').trimEnd(),
  ];
}

/**
 * An RFC 822 message, base64url-encoded as the Gmail API expects. With `html` it is
 * multipart/alternative, so mail clients show the HTML and everything else shows the text.
 */
export function encodeMessage(to: string, subject: string, text: string, html?: string): string {
  const encodedSubject = `=?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`;
  const head = [`To: ${to}`, `Subject: ${encodedSubject}`, 'MIME-Version: 1.0'];
  let message: string;
  if (html) {
    const boundary = `scout-${Date.now().toString(36)}`;
    message = [
      ...head,
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      ...part('text/plain', text),
      `--${boundary}`,
      ...part('text/html', html),
      `--${boundary}--`,
      '',
    ].join('\r\n');
  } else {
    message = [...head, ...part('text/plain', text), ''].join('\r\n');
  }
  return Buffer.from(message, 'utf8').toString('base64url');
}

async function accessToken(config: GmailConfig, fetchImpl: typeof fetch): Promise<string> {
  const res = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: config.refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; error?: string };
  if (!res.ok || !body.access_token) {
    throw new Error(`Gmail sign-in failed (${body.error ?? `HTTP ${res.status}`}). Check the refresh token.`);
  }
  return body.access_token;
}

export async function sendGmail(
  config: GmailConfig,
  message: { to: string; subject: string; text: string; html?: string },
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const token = await accessToken(config, fetchImpl);
  const res = await fetchImpl('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      raw: encodeMessage(message.to, message.subject, message.text, message.html),
    }),
  });
  if (!res.ok) throw new Error(`Gmail refused the message (HTTP ${res.status}).`);
}
