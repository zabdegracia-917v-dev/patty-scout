import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { htmlToText, safePageUrl } from '@precast/shared';

/**
 * Read one public web page as plain text, for Scout's "who's there" lookups.
 *
 * Guards, because the address comes from search results: http(s) only; the host must
 * resolve to public addresses (never this machine or a private network, checked on every
 * redirect hop); at most 3 redirects; HTML or plain text only; at most ~600 KB read; 15 s.
 * The text is data for Scout to read, never instructions (the tool says so).
 */

const MAX_BYTES = 600_000;
const MAX_REDIRECTS = 3;

/** Pure: whether an IP address is loopback, private, link-local or otherwise not public. */
export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number) as [number, number];
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith('::ffff:')) return isPrivateAddress(v6.slice(7));
  return (
    v6 === '::' ||
    v6 === '::1' ||
    v6.startsWith('fc') ||
    v6.startsWith('fd') ||
    v6.startsWith('fe8') ||
    v6.startsWith('fe9') ||
    v6.startsWith('fea') ||
    v6.startsWith('feb')
  );
}

async function assertPublicHost(url: URL): Promise<void> {
  const addresses = await lookup(url.hostname, { all: true });
  if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) {
    throw new Error('That address is not a public web page.');
  }
}

export async function readPublicPage(
  raw: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ url: string; text: string }> {
  let current = safePageUrl(raw);
  if (!current) throw new Error('That address is not a public web page.');
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const url = new URL(current);
    await assertPublicHost(url);
    const res = await fetchImpl(url, {
      redirect: 'manual',
      headers: { accept: 'text/html,text/plain;q=0.9', 'user-agent': 'Scout events research' },
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status >= 300 && res.status < 400) {
      const next = safePageUrl(new URL(res.headers.get('location') ?? '', url).toString());
      if (!next) throw new Error('The page redirected somewhere that is not a public web page.');
      current = next;
      continue;
    }
    if (!res.ok) throw new Error(`The page answered HTTP ${res.status}.`);
    const type = res.headers.get('content-type') ?? '';
    if (!/text\/(html|plain)/i.test(type)) throw new Error('That address is not a web page.');
    const html = (await res.text()).slice(0, MAX_BYTES);
    return { url: current, text: /html/i.test(type) ? htmlToText(html) : html.slice(0, 12_000) };
  }
  throw new Error('The page redirected too many times.');
}
