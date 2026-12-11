// Google Places API (New) Client - Server-side only
// All calls go through this module; never call Google directly from components.
// Uses X-Goog-Api-Key + minimal X-Goog-FieldMask headers.
// FAIL CLOSED: if usage guard denies, return status "limited" without calling Google.

import { checkPlacesUsage } from './placesUsage';

const SERVER_API_KEY = process.env.GOOGLE_MAPS_SERVER_API_KEY;
const BASE_URL = 'https://places.googleapis.com/v1';

// ============================================================================
// SKU-to-FieldMask mapping (single source of truth)
// Verify against https://developers.google.com/maps/documentation/places/web-service/data-fields
// ============================================================================

const FIELD_MASKS = {
  // Autocomplete (Essentials) - no-charge SKU
  autocomplete: 'places.id,places.displayName,places.formattedAddress',

  // Place Details (Essentials - IDs Only) - 10k/mo free
  // Used to close an autocomplete session and get coords/address
  placeDetailsEssentials: 'places.id,places.location,places.formattedAddress,places.viewport',

  // Text Search / Place Details (Enterprise) - 1k/mo free (7k India)
  // One field mask for ALL enrichment data we need in one call
  enrichment: [
    'places.id',
    'places.displayName',
    'places.formattedAddress',
    'places.location',
    'places.rating',
    'places.userRatingCount',
    'places.priceLevel',
    'places.googleMapsUri',
    'places.photos',
    'places.types',
  ].join(','),
} as const;

// ============================================================================
// Type Definitions
// ============================================================================

export interface AutocompletePrediction {
  placeId: string;
  mainText: string;
  secondaryText: string;
  fullText: string;
}

export interface DestinationDetails {
  placeId: string;
  name: string;
  formattedAddress: string;
  lat: number;
  lng: number;
}

export interface EnrichedPlaceData {
  status: 'ok' | 'not_found' | 'limited' | 'skipped' | 'error';
  googlePlaceId?: string;
  rating?: number;
  userRatingCount?: number;
  priceLevel?: number;
  googleMapsUri?: string;
  lat?: number;
  lng?: number;
  photos?: PlacePhoto[];
  error?: string;
}

export interface PlacePhoto {
  name: string; // e.g. "places/ChIJ.../photos/AUacShh..."
  widthPx: number;
  heightPx: number;
  authorAttributions?: PhotoAttribution[];
}

export interface PhotoAttribution {
  displayName: string;
  uri: string;
  photoUri?: string;
}

export interface PhotoMediaResponse {
  photoUri: string;
}

// ============================================================================
// Internal Helpers
// ============================================================================

function assertServerKey(): void {
  if (!SERVER_API_KEY) {
    throw new Error('GOOGLE_MAPS_SERVER_API_KEY is not set');
  }
}

async function placesFetch<T>(
  path: string,
  options: RequestInit & { fieldMask: string; sku?: keyof typeof FIELD_MASKS }
): Promise<T> {
  assertServerKey();

  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  headers.set('X-Goog-Api-Key', SERVER_API_KEY!);
  headers.set('X-Goog-FieldMask', options.fieldMask);

  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');
    const error = new Error(`Google Places API ${response.status}: ${errorBody}`) as Error & {
      status: number;
      googleResponse?: unknown;
    };
    error.status = response.status;
    try {
      error.googleResponse = JSON.parse(errorBody);
    } catch {
      // ignore
    }
    throw error;
  }

  return response.json();
}

// Normalize name for matching: lowercase, strip punctuation/diacritics, tokenize
function normalizeName(name: string): string[] {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // strip diacritics
    .replace(/[^\p{L}\p{N}\s]/gu, ' ') // replace punctuation with space
    .split(/\s+/)
    .filter((t) => t.length > 1); // drop single-char tokens
}

// Check if two names refer to the same place (token overlap)
function namesMatch(aiName: string, googleName: string): boolean {
  const aiTokens = new Set(normalizeName(aiName));
  const googleTokens = new Set(normalizeName(googleName));
  if (aiTokens.size === 0 || googleTokens.size === 0) return false;

  // Containment check: all AI tokens present in Google name (or vice versa for short names)
  const overlap = [...aiTokens].filter((t) => googleTokens.has(t)).length;
  const minTokens = Math.min(aiTokens.size, googleTokens.size);
  return overlap >= Math.max(1, Math.ceil(minTokens * 0.6)); // 60% token overlap threshold
}

// Haversine distance in km
function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// ============================================================================
// Public API Functions
// ============================================================================

/**
 * Autocomplete for destination search.
 * Returns predictions; caller must pass same sessionToken to details call to close session (no charge).
 */
export async function autocompleteDestinations({
  input,
  sessionToken,
}: {
  input: string;
  sessionToken: string;
}): Promise<AutocompletePrediction[]> {
  // Check usage guard (autocomplete requests are counted)
  const usage = await checkPlacesUsage('autocomplete_requests');
  if (!usage.allowed) {
    return []; // Return empty, UI shows "temporarily unavailable"
  }

  try {
    const data = await placesFetch<{
      suggestions: Array<{
        placePrediction: {
          placeId: string;
          text: { text: string; matches: Array<{ endOffset: number }> };
          structuredFormat: { mainText: { text: string }; secondaryText: { text: string } };
        };
      }>;
    }>('/places:autocomplete', {
      method: 'POST',
      fieldMask: FIELD_MASKS.autocomplete,
      body: JSON.stringify({
        input,
        sessionToken,
        includedPrimaryTypes: ['(cities)'],
      }),
    });

    return (data.suggestions || []).map((s) => ({
      placeId: s.placePrediction.placeId,
      mainText: s.placePrediction.structuredFormat.mainText.text,
      secondaryText: s.placePrediction.structuredFormat.secondaryText.text,
      fullText: s.placePrediction.text.text,
    }));
  } catch (error) {
    console.error('[autocompleteDestinations] error:', error);
    return [];
  }
}

/**
 * Get destination details (closes autocomplete session).
 * Returns name + lat/lng using Essentials-tier fields only.
 */
export async function getDestinationDetails({
  placeId,
  sessionToken,
  name,
}: {
  placeId: string;
  sessionToken: string;
  name?: string;
}): Promise<DestinationDetails | null> {
  const usage = await checkPlacesUsage('place_details_essentials');
  if (!usage.allowed) {
    return null;
  }

  try {
    // sessionToken query param closes the autocomplete session (no extra charge)
    const data = await placesFetch<{
      id: string;
      location: { latitude: number; longitude: number };
      formattedAddress: string;
      viewport?: { low: { latitude: number; longitude: number }; high: { latitude: number; longitude: number } };
    }>(`/places/${placeId}?sessionToken=${encodeURIComponent(sessionToken)}`, {
      method: 'GET',
      fieldMask: FIELD_MASKS.placeDetailsEssentials,
    });

    return {
      placeId: data.id,
      // Use the prediction's mainText (Pro-tier displayName is not in our Essentials mask)
      name: name || data.formattedAddress.split(',')[0],
      formattedAddress: data.formattedAddress,
      lat: data.location.latitude,
      lng: data.location.longitude,
    };
  } catch (error) {
    console.error('[getDestinationDetails] error:', error);
    return null;
  }
}

/**
 * Find and enrich a place/restaurant by name near a destination.
 * Uses ONE Text Search call with the enrichment field mask.
 * Validates match by distance (<=30km) and name similarity.
 */
export async function findAndEnrichPlace({
  name,
  destinationName,
  destinationLat,
  destinationLng,
  kind = 'place',
}: {
  name: string;
  destinationName: string;
  destinationLat?: number;
  destinationLng?: number;
  kind?: 'place' | 'restaurant';
}): Promise<EnrichedPlaceData> {
  const usage = await checkPlacesUsage('text_search_enterprise');
  if (!usage.allowed) {
    return { status: 'limited' };
  }

  // Has usable destination coordinates? (0,0 means not geocoded yet)
  const hasCoords =
    destinationLat !== undefined &&
    destinationLng !== undefined &&
    (destinationLat !== 0 || destinationLng !== 0);

  try {
    const textQuery = `${name}, ${destinationName}`;
    const data = await placesFetch<{
      places: Array<{
        id: string;
        displayName: { text: string };
        formattedAddress: string;
        location: { latitude: number; longitude: number };
        rating?: number;
        userRatingCount?: number;
        priceLevel?: 'PRICE_LEVEL_FREE' | 'PRICE_LEVEL_INEXPENSIVE' | 'PRICE_LEVEL_MODERATE' | 'PRICE_LEVEL_EXPENSIVE' | 'PRICE_LEVEL_VERY_EXPENSIVE';
        googleMapsUri?: string;
        photos?: Array<{
          name: string;
          widthPx: number;
          heightPx: number;
          authorAttributions?: Array<{ displayName: string; uri: string }>;
        }>;
        types?: string[];
      }>;
    }>('/places:searchText', {
      method: 'POST',
      fieldMask: FIELD_MASKS.enrichment,
      body: JSON.stringify({
        textQuery,
        maxResultCount: 1,
        // Bias to the destination when we have coords; otherwise let Google rank
        ...(hasCoords
          ? {
              locationBias: {
                circle: {
                  center: { latitude: destinationLat, longitude: destinationLng },
                  radius: 20000, // 20 km
                },
              },
            }
          : {}),
        // Optional: restrict by type for restaurants
        ...(kind === 'restaurant' ? { includedTypes: ['restaurant', 'food', 'meal_takeaway', 'meal_delivery'] } : {}),
      }),
    });

    const place = data.places?.[0];
    if (!place) {
      return { status: 'not_found' };
    }

    // Validate match: name similarity always; distance only when we have destination coords
    const placeLat = place.location.latitude;
    const placeLng = place.location.longitude;
    const dist = hasCoords
      ? distanceKm(destinationLat as number, destinationLng as number, placeLat, placeLng)
      : 0;
    const matched = namesMatch(name, place.displayName.text) && (!hasCoords || dist <= 30);

    if (!matched) {
      console.log(`[findAndEnrichPlace] Match rejected: "${name}" vs "${place.displayName.text}", dist=${dist ? dist.toFixed(1) + 'km' : 'n/a'}`);
      return { status: 'not_found' };
    }

    // Convert price level enum to number (0-4)
    const priceLevelMap: Record<string, number> = {
      PRICE_LEVEL_FREE: 0,
      PRICE_LEVEL_INEXPENSIVE: 1,
      PRICE_LEVEL_MODERATE: 2,
      PRICE_LEVEL_EXPENSIVE: 3,
      PRICE_LEVEL_VERY_EXPENSIVE: 4,
    };

    return {
      status: 'ok',
      googlePlaceId: place.id,
      rating: place.rating,
      userRatingCount: place.userRatingCount,
      priceLevel: place.priceLevel ? priceLevelMap[place.priceLevel] : undefined,
      googleMapsUri: place.googleMapsUri,
      lat: placeLat,
      lng: placeLng,
      photos: place.photos?.map((p) => ({
        name: p.name,
        widthPx: p.widthPx,
        heightPx: p.heightPx,
        authorAttributions: p.authorAttributions?.map((a) => ({
          displayName: a.displayName,
          uri: a.uri,
        })),
      })),
    };
  } catch (error) {
    console.error(`[findAndEnrichPlace] error for "${name}":`, error);
    return { status: 'error', error: String(error) };
  }
}

/**
 * Get full place details by placeId (for re-enriching saved trips).
 * Same field mask as enrichment.
 */
export async function getPlaceDetails(placeId: string): Promise<EnrichedPlaceData> {
  const usage = await checkPlacesUsage('place_details_enterprise');
  if (!usage.allowed) {
    return { status: 'limited' };
  }

  try {
    const data = await placesFetch<{
      id: string;
      displayName: { text: string };
      formattedAddress: string;
      location: { latitude: number; longitude: number };
      rating?: number;
      userRatingCount?: number;
      priceLevel?: 'PRICE_LEVEL_FREE' | 'PRICE_LEVEL_INEXPENSIVE' | 'PRICE_LEVEL_MODERATE' | 'PRICE_LEVEL_EXPENSIVE' | 'PRICE_LEVEL_VERY_EXPENSIVE';
      googleMapsUri?: string;
      photos?: Array<{
        name: string;
        widthPx: number;
        heightPx: number;
        authorAttributions?: Array<{ displayName: string; uri: string }>;
      }>;
      types?: string[];
    }>(`/places/${placeId}`, {
      method: 'GET',
      fieldMask: FIELD_MASKS.enrichment,
    });

    const priceLevelMap: Record<string, number> = {
      PRICE_LEVEL_FREE: 0,
      PRICE_LEVEL_INEXPENSIVE: 1,
      PRICE_LEVEL_MODERATE: 2,
      PRICE_LEVEL_EXPENSIVE: 3,
      PRICE_LEVEL_VERY_EXPENSIVE: 4,
    };

    return {
      status: 'ok',
      googlePlaceId: data.id,
      rating: data.rating,
      userRatingCount: data.userRatingCount,
      priceLevel: data.priceLevel ? priceLevelMap[data.priceLevel] : undefined,
      googleMapsUri: data.googleMapsUri,
      lat: data.location.latitude,
      lng: data.location.longitude,
      photos: data.photos?.map((p) => ({
        name: p.name,
        widthPx: p.widthPx,
        heightPx: p.heightPx,
        authorAttributions: p.authorAttributions?.map((a) => ({
          displayName: a.displayName,
          uri: a.uri,
        })),
      })),
    };
  } catch (error) {
    console.error(`[getPlaceDetails] error for ${placeId}:`, error);
    return { status: 'error', error: String(error) };
  }
}

/**
 * Get a signed photo URI (short-lived, ~1 hour) for a photo resource name.
 * Does NOT count against usage guard here; the photo route handler checks.
 */
export async function getPhotoUri(photoName: string, maxWidthPx: number): Promise<string | null> {
  assertServerKey();

  const url = `${BASE_URL}/${photoName}/media?maxWidthPx=${maxWidthPx}&skipHttpRedirect=true`;
  try {
    const response = await fetch(url, {
      headers: {
        'X-Goog-Api-Key': SERVER_API_KEY!,
      },
    });

    if (!response.ok) return null;

    const data = await response.json() as PhotoMediaResponse;
    return data.photoUri || null;
  } catch (error) {
    console.error('[getPhotoUri] error:', error);
    return null;
  }
}