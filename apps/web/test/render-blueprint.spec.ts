import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Guards on render.yaml (ADR-003): the agent stays private and on AgentBase's AI, the
 * website calls it directly with the shared token, sign-up stays limited, and no secret
 * value is ever written into the file.
 */
const text = readFileSync(join(__dirname, '../../../render.yaml'), 'utf-8');

function service(name: string): string {
  const start = text.indexOf(`name: ${name}`);
  expect(start, `${name} is missing`).toBeGreaterThan(-1);
  const next = text.indexOf('\n  - type:', start);
  return text.slice(start, next === -1 ? undefined : next);
}

describe('render.yaml', () => {
  it('keeps the agent a private service', () => {
    expect(text).toMatch(/type: pserv\n\s+name: scout-agents/);
  });

  it('runs the AI on AgentBase, with every AgentBase value asked for, not written down', () => {
    const agents = service('scout-agents');
    for (const key of [
      'AGENTBASE_URL',
      'AGENTBASE_TOKEN_URL',
      'AGENTBASE_CLIENT_ID',
      'AGENTBASE_CLIENT_SECRET',
      'AGENTBASE_LLM_MODEL',
    ]) {
      expect(agents).toMatch(new RegExp(`key: ${key}\\n\\s+sync: false`));
    }
    expect(agents).not.toMatch(/key: ANTHROPIC_API_KEY/);
  });

  it('has the website call the agent directly, with the shared generated token', () => {
    const web = service('scout-web');
    expect(web).toMatch(/key: PRECAST_LOCAL_AGENTS\n\s+value: '1'/);
    expect(web).toMatch(/key: SCOUT_AGENTS_HOSTPORT\n\s+fromService:/);
    expect(web).toContain('fromGroup: scout-shared');
    expect(service('scout-agents')).toContain('fromGroup: scout-shared');
    expect(text).toMatch(/key: AGENT_API_TOKEN\n\s+generateValue: true/);
  });

  it('limits sign-up and generates the session secret', () => {
    const web = service('scout-web');
    expect(web).toMatch(/key: SIGNUP_ALLOWED_DOMAINS\n\s+value: 917ventures\.com/);
    expect(web).toMatch(/key: BETTER_AUTH_SECRET\n\s+generateValue: true/);
  });

  it('never contains a secret value', () => {
    for (const key of ['SECRET', 'API_KEY', 'DATABASE_URL', 'CLIENT_ID', 'TOKEN']) {
      const lines = text.split('\n').filter((l) => l.includes(`key:`) && l.includes(key));
      for (const line of lines) {
        const after = text.slice(text.indexOf(line) + line.length).split('\n')[1] ?? '';
        expect(after, line).toMatch(/sync: false|generateValue: true|fromService|^\s*$/);
      }
    }
  });
});
