'use client';

import { useCallback, useRef, useState } from 'react';
import type {
  TripWithDetails,
  EnrichedPlace,
  EnrichedRestaurant,
  EnrichResult,
  EnrichedData,
} from '@/lib/types';
import { mergeEnrichment } from '@/lib/enrichMerge';

// Module-level cache: dedupes enrichment requests WITHIN a page session.
// Intentionally not persisted — re-fetching on each visit is what the terms
// expect (live Google data), and it keeps this from ballooning.
const sessionCache = new Map<string, EnrichResult>();

interface LazyEnrichment {
  places: EnrichedPlace[];
  restaurants: EnrichedRestaurant[];
  /** Request enrichment for one item by id (safe to call repeatedly). */
  requestEnrich: (id: string, kind: 'place' | 'restaurant') => void;
  /** Ids currently in flight or done this session (for skeleton UI). */
  knownIds: Set<string>;
}

export function useLazyEnrichment(trip: TripWithDetails | null): LazyEnrichment {
  const [overrides, setOverrides] = useState<Record<string, EnrichedData>>({});
  const [knownIds, setKnownIds] = useState<Set<string>>(() => new Set());
  const inFlight = useRef<Set<string>>(new Set());

  const requestEnrich = useCallback(
    (id: string, kind: 'place' | 'restaurant') => {
      if (!trip) return;
      // Already cached this session or in flight → skip (dedupe)
      if (sessionCache.has(id) || inFlight.current.has(id) || overrides[id]) return;

      inFlight.current.add(id);
      setKnownIds((prev) => new Set(prev).add(id));

      (async () => {
        try {
          const item =
            kind === 'place'
              ? trip!.places.find((p) => p.id === id)
              : trip!.restaurants.find((r) => r.id === id);
          if (!item) return;

          const res = await fetch('/api/enrich-places', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              destination: { name: trip!.destination },
              places: kind === 'place' ? [{ id, name: item.name, kind: 'place', googlePlaceId: item.googlePlaceId }] : undefined,
              restaurants: kind === 'restaurant' ? [{ id, name: item.name, kind: 'restaurant', googlePlaceId: item.googlePlaceId }] : undefined,
            }),
          });
          if (!res.ok) return;
          const data = await res.json();
          const results: EnrichResult[] = (data.results || []).filter((r: EnrichResult) => r.id === id);
          if (results.length === 0) return;

          sessionCache.set(id, results[0]);
          const merged = kind === 'place'
            ? mergeEnrichment([item as EnrichedPlace], results)[0]
            : mergeEnrichment([item as EnrichedRestaurant], results)[0];
          setOverrides((prev) => ({ ...prev, [id]: merged }));
        } catch (error) {
          console.error('[useLazyEnrichment] error:', error);
        } finally {
          inFlight.current.delete(id);
        }
      })();
    },
    [trip, overrides]
  );

  const places: EnrichedPlace[] = (trip?.places || []).map((p) =>
    overrides[p.id] ? { ...p, ...overrides[p.id] } : p
  );
  const restaurants: EnrichedRestaurant[] = (trip?.restaurants || []).map((r) =>
    overrides[r.id] ? { ...r, ...overrides[r.id] } : r
  );

  return { places, restaurants, requestEnrich, knownIds };
}
