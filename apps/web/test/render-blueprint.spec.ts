import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Guards on render.yaml (ADR-003): Render hosts only the website; Scout's agent is hosted
 * by AgentBase and reached through its proxy with the Application's credentials; sign-up
 * stays limited; no secret value is ever written into the file.
 */
const text = readFileSync(join(__dirname, '../../../render.yaml'), 'utf-8');

describe('render.yaml', () => {
  it('hosts only the website, not the agent', () => {
    expect(text).toMatch(/type: web\n\s+name: scout-web/);
    expect(text).not.toMatch(/type: pserv/);
  });

  it('reaches Scout through the AgentBase proxy, with every AgentBase value asked for', () => {
    expect(text).toMatch(/key: PRECAST_LOCAL_AGENTS\n\s+value: '0'/);
    for (const key of [
      'AGENTBASE_URL',
      'AGENTBASE_TOKEN_URL',
      'AGENTBASE_CLIENT_ID',
      'AGENTBASE_CLIENT_SECRET',
    ]) {
      expect(text).toMatch(new RegExp(`key: ${key}\\n\\s+sync: false`));
    }
  });

  it('limits sign-up and generates the session secret', () => {
    expect(text).toMatch(/key: SIGNUP_ALLOWED_DOMAINS\n\s+value: 917ventures\.com/);
    expect(text).toMatch(/key: BETTER_AUTH_SECRET\n\s+generateValue: true/);
  });

  it('never contains a secret value', () => {
    const lines = text.split('\n');
    lines.forEach((line, i) => {
      if (/key: \S*(SECRET|API_KEY|DATABASE_URL|CLIENT_ID|TOKEN)/.test(line)) {
        expect(lines[i + 1] ?? '', line).toMatch(/sync: false|generateValue: true/);
      }
    });
  });
});
