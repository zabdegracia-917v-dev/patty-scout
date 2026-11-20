import { Pool } from 'pg';
import { ensureScoutTables, type TeamMember } from '@precast/shared';
import { AUTH_DB_SCHEMA, poolConfig } from './auth';

let pool: Pool | undefined;
let ready: Promise<void> | undefined;

/** Scout's tables (shared with the agents app through Postgres). */
export async function scoutDb(): Promise<Pool> {
  if (!pool) {
    pool = new Pool({ ...poolConfig(process.env.DATABASE_URL), max: 3 });
    ready = ensureScoutTables(pool);
  }
  await ready;
  return pool;
}

/** Everyone who has signed up to this app: the people who can be sent to an event. */
export async function listTeam(): Promise<TeamMember[]> {
  const db = await scoutDb();
  const { rows } = await db.query<{ email: string; name: string | null }>(
    `SELECT email, name FROM "${AUTH_DB_SCHEMA}"."user" ORDER BY lower(coalesce(name, email))`,
  );
  return rows.map((r) => ({ email: r.email, name: r.name?.trim() || r.email }));
}
