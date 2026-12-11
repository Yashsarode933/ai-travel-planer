'use client';

import { useEffect, useRef, useState } from 'react';
import { EnrichedPlace, EnrichedRestaurant, AIItineraryDay } from '@/lib/types';
import { Loader2, Layers } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface TripMapProps {
  places: EnrichedPlace[];
  restaurants: EnrichedRestaurant[];
  itinerary: AIItineraryDay[];
  destination: string;
}

// Singleton loader: the Maps JS script is loaded exactly ONCE per page,
// only by components that render a map.
let mapsPromise: Promise<any> | null = null;

function loadMaps(): Promise<any> {
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_API_KEY;
  if (!key) {
    return Promise.reject(new Error('NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_API_KEY not set'));
  }

  const w = window as any;
  if (w.google?.maps) return Promise.resolve(w.google.maps);

  if (mapsPromise) return mapsPromise;

  mapsPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[src*="maps.googleapis.com/maps/api/js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve((window as any).google.maps));
      existing.addEventListener('error', reject);
      return;
    }
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${key}&loading=async`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve((window as any).google.maps);
    script.onerror = () => {
      mapsPromise = null; // allow retry on next mount
      reject(new Error('Failed to load Google Maps'));
    };
    document.head.appendChild(script);
  });

  return mapsPromise;
}

export function TripMap({ places, restaurants, destination }: TripMapProps) {
  const [loading, setLoading] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null); // created exactly once per page mount
  const markersRef = useRef<any[]>([]);

  // Create ONE map instance; marker sets update in place when data changes.
  useEffect(() => {
    let cancelled = false;

    loadMaps()
      .then((googleMaps) => {
        if (cancelled || !containerRef.current || mapRef.current) return;
        mapRef.current = new googleMaps.Map(containerRef.current, {
          center: { lat: 20, lng: 0 },
          zoom: 2,
          mapTypeControl: true,
          streetViewControl: false,
        });
        setMapReady(true);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Update markers when enrichment results arrive (only places with a confirmed
  // match — not_found/limited items are omitted, never plotted at guessed coords)
  useEffect(() => {
    const googleMaps = (window as any).google?.maps;
    if (!mapReady || !googleMaps || !mapRef.current) return;

    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = [];

    const addMarker = (item: { lat?: number; lng?: number; name: string; enrichmentStatus?: string }, color: string) => {
      if (item.enrichmentStatus !== 'ok' || !item.lat || !item.lng || (item.lat === 0 && item.lng === 0)) return;
      markersRef.current.push(
        new googleMaps.Marker({
          position: { lat: item.lat, lng: item.lng },
          map: mapRef.current,
          title: item.name,
          icon: {
            path: googleMaps.SymbolPath.CIRCLE,
            fillColor: color,
            fillOpacity: 1,
            strokeColor: '#ffffff',
            strokeWeight: 2,
            scale: 8,
          },
        })
      );
    };

    places.forEach((p) => addMarker(p, '#3b82f6'));
    restaurants.forEach((r) => addMarker(r, '#ef4444'));

    // Fit bounds to confirmed markers
    const confirmed = markersRef.current;
    if (confirmed.length > 0) {
      const bounds = new googleMaps.LatLngBounds();
      confirmed.forEach((m: any) => bounds.extend(m.getPosition()));
      mapRef.current.fitBounds(bounds, 64);
    }
  }, [mapReady, places, restaurants]);

  if (!process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_API_KEY) {
    return (
      <Card className="border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-primary" />
            Interactive Map
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="bg-muted/30 rounded-lg p-8 text-center">
            <Layers className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">
              Google Maps API key not configured. Set NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_API_KEY to view the map.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-border bg-card overflow-hidden">
      <CardHeader className="bg-muted/30 border-b border-border">
        <CardTitle className="flex items-center gap-2">
          <Layers className="h-5 w-5 text-primary" />
          Interactive Map
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {destination} • {places.length} places, {restaurants.length} restaurants
        </p>
      </CardHeader>
      <CardContent className="p-0">
        <div className="relative w-full h-96">
          <div ref={containerRef} className="absolute inset-0" />
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center bg-background/60">
              <div className="text-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto mb-2" />
                <p className="text-muted-foreground">Loading map...</p>
              </div>
            </div>
          )}
          <div className="absolute top-3 right-3 z-10 bg-white/95 dark:bg-slate-900/95 rounded-lg p-2 shadow-md backdrop-blur-sm border border-border">
            <div className="flex items-center gap-2 mb-1">
              <div className="w-3 h-3 bg-blue-500 rounded-full" />
              <span className="text-xs font-medium text-foreground">Places</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-red-500 rounded-full" />
              <span className="text-xs font-medium text-foreground">Restaurants</span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
