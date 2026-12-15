import { timingSafeEqual } from 'node:crypto';
import type { RunActor } from './discovery';

export type TriggerCheck =
  | { ok: true; actor: RunActor }
  | { ok: false; status: 401 | 503; error: string };

/**
 * Check the Apps Script trigger's request: `Authorization: Bearer <SCOUT_SHEET_TRIGGER_SECRET>`.
 * The secret is compared in constant time. Without a configured secret or trigger actor the
 * endpoint is off (503), so a missing setting never opens it.
 */
export function checkSheetTrigger(
  authorization: string | null,
  env: NodeJS.ProcessEnv = process.env,
): TriggerCheck {
  const secret = env.SCOUT_SHEET_TRIGGER_SECRET?.trim();
  const userId = env.SCOUT_TRIGGER_USER_ID?.trim();
  const email = env.SCOUT_TRIGGER_EMAIL?.trim();
  if (!secret || !userId || !email) {
    return {
      ok: false,
      status: 503,
      error:
        'The sheet trigger is not set up. Set SCOUT_SHEET_TRIGGER_SECRET, SCOUT_TRIGGER_USER_ID and SCOUT_TRIGGER_EMAIL.',
    };
  }
  const given = /^Bearer\s+(.+)$/i.exec(authorization ?? '')?.[1]?.trim() ?? '';
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  // timingSafeEqual needs equal lengths; a length mismatch is already a mismatch.
  const matches = a.length === b.length && timingSafeEqual(a, b);
  if (!matches) return { ok: false, status: 401, error: 'Wrong or missing trigger secret.' };
  return { ok: true, actor: { id: userId, email } };
}
