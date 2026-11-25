import { resolveEventSearch, type EventSearch } from '@precast/shared';

/**
 * The same event search Scout uses, for discovery without AI (keyword runs). The keys come
 * from the root `.env`, which `pnpm poc` passes to both apps. Server-only.
 */
export function webEventSearch(): EventSearch {
  return resolveEventSearch({
    serpApiKey: process.env.SERPAPI_API_KEY,
    searchApiKey: process.env.SEARCHAPI_API_KEY,
  });
}
