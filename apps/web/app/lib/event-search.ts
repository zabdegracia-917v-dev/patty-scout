import { resolveEventSearch, type EventSearch } from '@precast/shared';
import { log } from './logger';

/**
 * The same event search Scout uses, for discovery without AI (keyword runs). The keys come
 * from the root `.env`, which `pnpm poc` passes to both apps. Server-only.
 */
export function webEventSearch(): EventSearch {
  return resolveEventSearch(
    { serpApiKey: process.env.SERPAPI_API_KEY, searchApiKey: process.env.SEARCHAPI_API_KEY },
    (err) => log.warn({ err: err.message }, 'SerpApi failed, using SearchApi instead'),
  );
}
