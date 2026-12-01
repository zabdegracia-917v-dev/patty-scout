import { describe, expect, it } from 'vitest';
import { directAgentsBase } from '../app/lib/a2a-client';
import { allowedSignupDomains, publicBaseUrl, signupAllowed } from '../app/lib/auth';

describe('who may create an account', () => {
  const domains = allowedSignupDomains(' 917ventures.com , @Partner.example ');

  it('reads a comma-separated list, ignoring case, spaces and @', () =>
    expect(domains).toEqual(['917ventures.com', 'partner.example']));

  it('lets in only those domains, case-insensitively', () => {
    expect(signupAllowed('Patty@917Ventures.com', domains)).toBe(true);
    expect(signupAllowed('ana@partner.example', domains)).toBe(true);
    expect(signupAllowed('someone@gmail.com', domains)).toBe(false);
    expect(signupAllowed('x@917ventures.com.evil.example', domains)).toBe(false);
  });

  it('lets anyone in when no domains are set (own computer only)', () =>
    expect(signupAllowed('reviewer@outreach.test', allowedSignupDomains(''))).toBe(true));
});

describe('addresses on Render', () => {
  it('builds the public address from Render’s hostname unless one is set', () => {
    expect(publicBaseUrl({ RENDER_EXTERNAL_HOSTNAME: 'scout-web.onrender.com' } as never)).toBe(
      'https://scout-web.onrender.com',
    );
    expect(
      publicBaseUrl({
        BETTER_AUTH_URL: 'https://scout.example',
        RENDER_EXTERNAL_HOSTNAME: 'scout-web.onrender.com',
      } as never),
    ).toBe('https://scout.example');
    expect(publicBaseUrl({} as never)).toBeUndefined();
  });

  it('reaches the agent by its private host:port, or the local default', () => {
    expect(directAgentsBase({ SCOUT_AGENTS_HOSTPORT: 'scout-agents:47319' } as never)).toBe(
      'http://scout-agents:47319',
    );
    expect(directAgentsBase({ MASTRA_INTERNAL_URL: 'http://127.0.0.1:47319/' } as never)).toBe(
      'http://127.0.0.1:47319',
    );
    expect(directAgentsBase({} as never)).toBe('http://localhost:47319');
  });
});
