// Shared enrichment orchestration: de-dupe, prioritize, cap, concurrency, timeout.
// Used by /api/enrich-places and /api/generate-trip so there is one code path.

import { findAndEnrichPlace, getPlaceDetails, EnrichedPlaceData } from './googlePlacesNew';
export { mergeEnrichment } from './enrichMerge';

const MAX_ENRICH_PER_TRIP = Number(process.env.MAX_ENRICH_PER_TRIP) || 20;
const ENRICH_CONCURRENCY = 5;
const ENRICH_TIMEOUT_MS = 8000;

export interface EnrichDestination {
  name: string;
  // Optional: (0,0)/absent means "not geocoded yet" — search without location bias
  lat?: number;
  lng?: number;
}

export interface EnrichItem {
  id: string;
  name: string;
  kind: 'place' | 'restaurant';
  googlePlaceId?: string;
}

export type EnrichResult = { id: string } & EnrichedPlaceData;

// Normalize name for deduplication: lowercase, strip diacritics, drop punctuation,
// keep only multi-char tokens. "Le Café" and "le cafe" dedupe to the same key.
function normalizeName(name: string): string {
  const DIACRITICS = /[̀-ͯ]/g;
  const NON_WORD = /[^\p{L}\p{N}\s]/gu;
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(DIACRITICS, '')
    .replace(NON_WORD, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1)
    .join(' ');
}

// Per-call timeout (no retries on 4xx — 4xx never "un-fail" by retrying)
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Enrichment timeout')), ms)),
  ]);
}

// Simple bounded-concurrency runner
async function limitedMap<T, R>(items: T[], fn: (item: T) => Promise<R>, concurrency: number): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;

  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

export interface EnrichBatchInput {
  destination: EnrichDestination;
  places?: EnrichItem[];
  restaurants?: EnrichItem[];
}

export interface EnrichBatchOutput {
  results: EnrichResult[];
  /** Item IDs that were not enriched (returned with status "skipped" in results) */
  skippedIds: string[];
}

export async function enrichBatch(input: EnrichBatchInput): Promise<EnrichBatchOutput> {
  const allItems = [...(input.places || []), ...(input.restaurants || [])];

  // De-duplicate: the AI often repeats places across its own lists
  const seen = new Map<string, EnrichItem>();
  for (const item of allItems) {
    const key = normalizeName(item.name);
    if (!seen.has(key)) seen.set(key, item);
  }
  const uniqueItems = Array.from(seen.values());

  // Prioritize: restaurants first (food is the highest-value signal), then original order
  const prioritized = [...uniqueItems].sort((a, b) => {
    if (a.kind === 'restaurant' && b.kind !== 'restaurant') return -1;
    if (b.kind === 'restaurant' && a.kind !== 'restaurant') return 1;
    return allItems.indexOf(a) - allItems.indexOf(b);
  });

  const toEnrich = prioritized.slice(0, MAX_ENRICH_PER_TRIP);
  const skipped = prioritized.slice(MAX_ENRICH_PER_TRIP);

  const enriched = await limitedMap(
    toEnrich,
    async (item): Promise<EnrichResult> => {
      let result: EnrichedPlaceData;
      if (item.googlePlaceId) {
        // Known place ID: one Place Details call (re-enrich saved trips by stored ID)
        result = await withTimeout(getPlaceDetails(item.googlePlaceId), ENRICH_TIMEOUT_MS);
      } else {
        result = await withTimeout(
          findAndEnrichPlace({
            name: item.name,
            destinationName: input.destination.name,
            destinationLat: input.destination.lat,
            destinationLng: input.destination.lng,
            kind: item.kind,
          }),
          ENRICH_TIMEOUT_MS
        );
      }
      return { id: item.id, ...result };
    },
    ENRICH_CONCURRENCY
  );

  const skippedResults: EnrichResult[] = skipped.map((item) => ({
    id: item.id,
    status: 'skipped',
  }));

  return {
    results: [...enriched, ...skippedResults],
    skippedIds: skipped.map((s) => s.id),
  };
}
