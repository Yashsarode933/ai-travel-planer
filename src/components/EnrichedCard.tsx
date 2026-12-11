'use client';

import { useEffect, useRef, useState } from 'react';
import type { EnrichedPlace, EnrichedRestaurant } from '@/lib/types';
import { PlaceCard } from './PlaceCard';
import { RestaurantCard } from './RestaurantCard';

interface EnrichedPlaceCardProps {
  place: EnrichedPlace;
  onRequestEnrich: (id: string, kind: 'place' | 'restaurant') => void;
}

/**
 * Wraps a card and fires a one-time enrichment request when it scrolls into
 * view (IntersectionObserver). Only visible cards spend Google calls.
 */
export function useEnrichOnVisible(ref: React.RefObject<HTMLElement | null>, onVisible: () => void) {
  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          onVisible();
          observer.disconnect();
        }
      },
      { rootMargin: '200px' }
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref, onVisible]);
}

export function EnrichedPlaceCard({ place, onRequestEnrich, ...cardProps }: EnrichedPlaceCardProps & Record<string, any>) {
  const ref = useRef<HTMLDivElement>(null);
  const requested = useRef(false);

  useEnrichOnVisible(ref, () => {
    if (requested.current) return;
    requested.current = true;
    // Fresh coords from the server response (or stale/absent) → enrich so the
    // card can show live Google rating/photos.
    onRequestEnrich(place.id, 'place');
  });

  return (
    <div ref={ref}>
      <PlaceCard place={place} {...cardProps} />
    </div>
  );
}

export function EnrichedRestaurantCard({ restaurant, onRequestEnrich, ...cardProps }: { restaurant: EnrichedRestaurant; onRequestEnrich: (id: string, kind: 'place' | 'restaurant') => void } & Record<string, any>) {
  const ref = useRef<HTMLDivElement>(null);
  const requested = useRef(false);

  useEnrichOnVisible(ref, () => {
    if (requested.current) return;
    requested.current = true;
    onRequestEnrich(restaurant.id, 'restaurant');
  });

  return (
    <div ref={ref}>
      <RestaurantCard restaurant={restaurant} {...cardProps} />
    </div>
  );
}
