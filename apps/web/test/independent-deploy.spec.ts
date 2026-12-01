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

describe('addresses', () => {
  it('uses BETTER_AUTH_URL as the public address when set', () => {
    expect(publicBaseUrl({ BETTER_AUTH_URL: 'https://scout.example' } as never)).toBe(
      'https://scout.example',
    );
    expect(publicBaseUrl({} as never)).toBeUndefined();
  });

  it('reaches a directly-called agent at MASTRA_INTERNAL_URL, or the local default', () => {
    expect(directAgentsBase({ MASTRA_INTERNAL_URL: 'http://127.0.0.1:47319/' } as never)).toBe(
      'http://127.0.0.1:47319',
    );
    expect(directAgentsBase({} as never)).toBe('http://localhost:47319');
  });
});
