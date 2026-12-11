# Google Places API Rewrite Plan

## Overview
Rewrite the entire Google Places integration to:
1. Use Places API (New) exclusively (no legacy APIs)
2. Be quota-safe with in-app usage guards (primary hard limit)
3. Server-only API keys (no client leakage)
4. Ratings/photos only from Google (never fabricated)
5. Proper session token handling for Autocomplete
6. Daily + monthly limits per SKU

## Files to Create/Modify

### New Files
1. `lib/placesUsage.ts` - In-app usage guard with Prisma + in-memory fallback
2. `lib/googlePlacesNew.ts` - New central Places API (New) client
3. `app/api/places/autocomplete/route.ts` - Autocomplete endpoint
4. `app/api/places/details/route.ts` - Place details (closes session)
4. `app/api/places/photo/route.ts` - Photo proxy endpoint
5. `prisma/migrations/..._add_api_usage_and_place_fields` - Prisma migration
6. `components/PlacePhoto.tsx` - Lazy-loading photo component
7. `docs/places-usage.md` - Billable calls documentation

### Modified Files
1. `lib/googlePlaces.ts` - REPLACE entirely with new client (rename or overwrite)
2. `lib/types.ts` - Add EnrichmentStatus, Photo, Attribution types
3. `lib/openai.ts` - Remove rating/photo/coordinate requests from AI prompt
4. `lib/schema.ts` - Update Zod schemas
5. `app/api/enrich-places/route.ts` - Complete rewrite
6. `app/api/generate-trip/route.ts` - Use new enrichment
7. `components/DestinationAutocomplete.tsx` - Server-backed autocomplete with session tokens
8. `components/TripMap.tsx` - Singleton map loader, no re-mounting
9. `components/PlaceCard.tsx` - Use PlacePhoto, show attribution
10. `components/RestaurantCard.tsx` - Use PlacePhoto, show attribution
11. `prisma/schema.prisma` - Add ApiUsage model, googlePlaceId, coordsFetchedAt to Place/Restaurant
12. `.env.example` - Add new env vars
13. `README.md` - Update API documentation
14. `next.config.ts` - Add images.remotePatterns for photo proxy

## SKU-to-Field Mapping (Places API New)

| SKU | Fields (FieldMask) | Free Cap (Standard) | Free Cap (India) |
|-----|-------------------|---------------------|------------------|
| Autocomplete (Essentials) | `places.id,places.displayName,places.formattedAddress` | 10,000/mo | 70,000/mo |
| Place Details (Essentials - IDs Only) | `places.id,places.location,places.formattedAddress,places.viewport` | 10,000/mo | 70,000/mo |
| Text Search (Enterprise - ratings) | `places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.priceLevel,places.googleMapsUri,places.photos,places.types` | 1,000/mo | 7,000/mo |
| Place Details (Enterprise - ratings) | Same as Text Search | 1,000/mo | 7,000/mo |
| Place Details (Enterprise - photos) | `places.photos` | 1,000/mo | 7,000/mo |
| Photo Media | N/A (separate media endpoint) | 1,000/mo | 7,000/mo |

## Implementation Order
1. Prisma schema + migration
2. placesUsage.ts (usage guard)
3. googlePlacesNew.ts (core client)
4. API routes (autocomplete, details, photo, enrich-places)
5. Frontend components (PlacePhoto, updated autocomplete, cards, map)
6. AI prompt/schema cleanup
7. Documentation and env config