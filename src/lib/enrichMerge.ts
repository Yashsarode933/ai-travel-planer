// Client-safe enrichment merge helper.
// No Prisma, no server imports — safe for 'use client' components.

import type { EnrichmentStatus, PlacePhoto, EnrichResult } from '@/lib/types';

export interface MergedData {
  enrichmentStatus: EnrichmentStatus;
  googlePlaceId?: string;
  rating?: number;
  reviewCount?: number;
  priceLevel?: number;
  googleMapsUri?: string;
  photos?: PlacePhoto[];
  lat: number;
  lng: number;
  error?: string;
}

/** Merge enrichment results back onto AI-generated items. */
export function mergeEnrichment<T extends { id: string }>(
  items: T[],
  results: EnrichResult[]
): (T & MergedData)[] {
  const map = new Map(results.map((r) => [r.id, r]));
  return items.map((item) => {
    const e = map.get(item.id);
    const ok = e && e.status === 'ok';
    return {
      ...item,
      enrichmentStatus: e?.status ?? 'not_found',
      googlePlaceId: e?.googlePlaceId,
      rating: e?.rating,
      reviewCount: e?.userRatingCount,
      photos: e?.photos,
      googleMapsUri: e?.googleMapsUri,
      priceLevel: e?.priceLevel,
      error: e?.error,
      lat: ok ? e!.lat ?? 0 : 0,
      lng: ok ? e!.lng ?? 0 : 0,
    } as T & MergedData;
  });
}
