import { describe, expect, it } from 'vitest';
import { growthLeadEmails, growthLeadRefusal, isGrowthLead } from '../app/lib/growth-lead';

/**
 * Fix gate (Growth spec): only the growth lead may change the playbook. Failing closed matters
 * most here: an empty or missing list must refuse everyone, not admit everyone.
 */
describe('growth lead gate', () => {
  const env = {
    SCOUT_GROWTH_LEAD_EMAILS: ' Lead@Team.example , second@team.example ',
  } as unknown as NodeJS.ProcessEnv;

  it('reads a comma-separated list, trimmed and lowercased', () => {
    expect(growthLeadEmails(env)).toEqual(['lead@team.example', 'second@team.example']);
  });

  it('admits a listed lead regardless of case', () => {
    expect(isGrowthLead('LEAD@team.example', env)).toBe(true);
    expect(growthLeadRefusal('second@team.example', env)).toBeNull();
  });

  it('refuses a signed-in member who is not on the list', () => {
    expect(isGrowthLead('member@team.example', env)).toBe(false);
    expect(growthLeadRefusal('member@team.example', env)).toMatch(/Only the growth lead/);
  });

  it('refuses everyone when the list is empty or unset (fails closed)', () => {
    for (const e of [{}, { SCOUT_GROWTH_LEAD_EMAILS: '' }, { SCOUT_GROWTH_LEAD_EMAILS: ' , ' }]) {
      const cfg = e as NodeJS.ProcessEnv;
      expect(isGrowthLead('lead@team.example', cfg)).toBe(false);
      expect(growthLeadRefusal('lead@team.example', cfg)).toMatch(/No growth lead is set/);
    }
  });
});
