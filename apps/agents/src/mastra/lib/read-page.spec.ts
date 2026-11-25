import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:dns/promises', () => ({ lookup: vi.fn() }));

import { lookup } from 'node:dns/promises';
import { isPrivateAddress, readPublicPage } from './read-page';

const dns = vi.mocked(lookup) as unknown as ReturnType<typeof vi.fn>;
const html = (body: string, status = 200, headers: Record<string, string> = {}) =>
  new Response(body, { status, headers: { 'content-type': 'text/html', ...headers } });

beforeEach(() => {
  vi.resetAllMocks();
  dns.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
});

describe('isPrivateAddress', () => {
  it('flags loopback, private, link-local and unique-local addresses', () => {
    for (const ip of [
      '127.0.0.1',
      '10.1.2.3',
      '172.20.0.1',
      '192.168.1.1',
      '169.254.169.254',
      '::1',
      'fd00::1',
      '::ffff:10.0.0.1',
    ]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
    expect(isPrivateAddress('93.184.216.34')).toBe(false);
  });
});

describe('readPublicPage', () => {
  it('reads a public HTML page as text', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(html('<h1>Speakers</h1><p>Ana Cruz, GCash</p>'));
    const page = await readPublicPage('https://event.example/speakers', fetchImpl);
    expect(page.text).toBe('Speakers\nAna Cruz, GCash');
  });

  it('refuses a host that resolves to a private address', async () => {
    dns.mockResolvedValue([{ address: '10.0.0.7', family: 4 }]);
    const fetchImpl = vi.fn();
    await expect(readPublicPage('https://sneaky.example/', fetchImpl)).rejects.toThrow(
      /not a public/,
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('refuses a redirect to a local address', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(html('', 302, { location: 'http://localhost:8080/admin' }));
    await expect(readPublicPage('https://event.example/', fetchImpl)).rejects.toThrow(/redirected/);
  });

  it('refuses things that are not web pages', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(new Response('%PDF', { headers: { 'content-type': 'application/pdf' } }));
    await expect(readPublicPage('https://event.example/brochure', fetchImpl)).rejects.toThrow(
      /not a web page/,
    );
  });
});
