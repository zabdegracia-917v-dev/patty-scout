import { describe, expect, it } from 'vitest';
import { checkSheetTrigger } from '../app/lib/sheet-trigger';

const env = {
  SCOUT_SHEET_TRIGGER_SECRET: 'a'.repeat(64),
  SCOUT_TRIGGER_USER_ID: 'user-1',
  SCOUT_TRIGGER_EMAIL: 'owner@example.com',
} as unknown as NodeJS.ProcessEnv;

describe('checkSheetTrigger', () => {
  it('returns 503 when the secret is unset, so the endpoint is off by default', () => {
    const r = checkSheetTrigger(`Bearer ${'a'.repeat(64)}`, { ...env, SCOUT_SHEET_TRIGGER_SECRET: '' });
    expect(r).toMatchObject({ ok: false, status: 503 });
  });

  it('returns 503 when the trigger actor is not configured', () => {
    const r = checkSheetTrigger(`Bearer ${'a'.repeat(64)}`, { ...env, SCOUT_TRIGGER_USER_ID: '' });
    expect(r).toMatchObject({ ok: false, status: 503 });
  });

  it('returns 401 for a missing header', () => {
    expect(checkSheetTrigger(null, env)).toMatchObject({ ok: false, status: 401 });
  });

  it('returns 401 for a wrong secret, including one of a different length', () => {
    expect(checkSheetTrigger(`Bearer ${'b'.repeat(64)}`, env)).toMatchObject({ ok: false, status: 401 });
    expect(checkSheetTrigger('Bearer short', env)).toMatchObject({ ok: false, status: 401 });
  });

  it('returns 401 when the scheme is not Bearer', () => {
    expect(checkSheetTrigger(`Basic ${'a'.repeat(64)}`, env)).toMatchObject({ ok: false, status: 401 });
  });

  it('accepts the right secret and returns the trigger actor', () => {
    expect(checkSheetTrigger(`Bearer ${'a'.repeat(64)}`, env)).toEqual({
      ok: true,
      actor: { id: 'user-1', email: 'owner@example.com' },
    });
  });
});
