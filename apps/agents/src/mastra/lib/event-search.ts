import { parseApiEnv, resolveEventSearch, type EventSearch } from '@precast/shared';

/** Scout's event search, with the keys from the agents app's environment. */
export function eventSearch(): EventSearch {
  const env = parseApiEnv();
  return resolveEventSearch(
    { serpApiKey: env.SERPAPI_API_KEY, searchApiKey: env.SEARCHAPI_API_KEY },
    (err) => console.warn(`SerpApi failed, using SearchApi instead: ${err.message}`),
  );
}
