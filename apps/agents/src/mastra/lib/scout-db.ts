import pg from 'pg';
import { ensureScoutTables, parseApiEnv, resolvePostgresSsl } from '@precast/shared';

let pool: pg.Pool | undefined;
let ready: Promise<void> | undefined;

/** One pool for Scout's input sheet, runs and events tracker; tables are created on first use. */
export async function scoutDb(): Promise<pg.Pool> {
  if (!pool) {
    const env = parseApiEnv();
    const ssl = resolvePostgresSsl(env.DATABASE_URL);
    // node-postgres lets `sslmode` in the URL override the `ssl` object (and then
    // verifies the certificate even for `require`), so take it out of the URL.
    const url = new URL(env.DATABASE_URL);
    if (ssl !== undefined) url.searchParams.delete('sslmode');
    pool = new pg.Pool({
      connectionString: url.toString(),
      max: 3,
      ...(ssl === undefined ? {} : { ssl }),
    });
    ready = ensureScoutTables(pool);
  }
  await ready;
  return pool;
}
