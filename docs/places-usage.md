# Google Places API (New) — Usage & Billing

This document describes which user actions trigger which Google SKUs, the free caps, and how the in-app usage guard works.

## Enabled APIs (Google Cloud Console)
1. **Places API (New)** — `places.googleapis.com`
2. **Maps JavaScript API** — for the interactive trip map (`TripMap`)

**No longer needed**: Geocoding API, legacy Places API.

## Key Restrictions
- **Server key** (`GOOGLE_MAPS_SERVER_API_KEY`): used ONLY by server route handlers.
  - Restrict by **IP address** (your deployment IP) in Cloud Console.
  - Never exposed to the browser.
- **Browser key** (`NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_API_KEY`): used ONLY to load the Maps JS script.
  - Restrict by **HTTP referrer** (your domain).
  - Never used for Places API calls.

## In-App Usage Guard (`lib/placesUsage.ts`)
- **Primary hard limit**: Google Cloud quotas may not be adjustable; this guard is the effective ceiling.
- **FAIL CLOSED**: if the store (Prisma or in-memory) errors or is unavailable, **no billable call is made** and the API returns `"limited"`.
- Counts **monthly (UTC)** and **daily (UTC date)**; both must pass.
- Limits are configurable via env (see `.env.example`); defaults are ~90% of Google's free caps.
- Logs one line per billable call in dev: SKU label + daily/monthly count/limit.

## SKU Map — User Action → Endpoint → SKU → Free Cap (Global / India)

| User Action | Server Route | Google Call | FieldMask / SKU | Monthly Free (Std / India) |
|---|---|---|---|---|
| Type ≥3 chars in destination autocomplete | `POST /api/places/autocomplete` | `POST /v1/places:autocomplete` | **Autocomplete (Essentials)** — free / no charge | ∞ / ∞ |
| Select a suggestion | `POST /api/places/details` | `GET /v1/places/{placeId}?sessionToken=…` | **Place Details (Essentials – IDs Only)** — `places.id,location,formattedAddress,viewport` | 10,000 / 70,000 |
| Generate trip → enrich places/restaurants | `POST /api/enrich-places` (also called by `/api/generate-trip`) | `POST /v1/places:searchText` | **Text Search (Enterprise)** — `places.id,displayName,formattedAddress,location,rating,userRatingCount,priceLevel,googleMapsUri,photos,types` | 1,000 / 7,000 |
| Open saved/shared trip → lazy enrich visible card | `POST /api/enrich-places` (per visible card) | `GET /v1/places/{placeId}` | **Place Details (Enterprise)** — same field mask as Text Search | 1,000 / 7,000 |
| Image loads on card (first photo) | `GET /api/places/photo` (302 → signed URI) | `GET /v1/{photoName}/media` | **Photo Media** — separate SKU | 1,000 / 7,000 |

> **Note**: The "Autocomplete Session Usage" SKU is **no charge**. The Details call with the same `sessionToken` closes the session and is billed at the Essentials tier (IDs Only) — NOT Pro/Enterprise, because we only request Essentials fields.

## Field Masks (Single Source of Truth)
All field masks live in `lib/googlePlacesNew.ts` under `FIELD_MASKS`. Never use `*` (wildcard) — it upgrades to Enterprise and burns the free cap 10× faster.

## Persistence Rules (Google Terms)
- **Stored indefinitely**: `googlePlaceId` (string), coordinates (`lat`,`lng`) + `coordsFetchedAt` timestamp.
- **NOT stored** (re-fetched live on every view): rating, `userRatingCount`, photo references/URIs, `googleMapsUri`, price level, hours, address.
- On saved/shared trip load, the API returns `enrichmentStatus: "not_found"` placeholders; the client lazily re-enriches **only visible cards** via `IntersectionObserver`.
- Coordinates older than 30 days are treated as stale and re-fetched on next enrichment.

## Limits & Overrides
Env vars (`.env.example`):
- `PLACES_LIMIT_AUTOCOMPLETE` (default 9,000/mo) — autocomplete request count
- `PLACES_LIMIT_ESSENTIALS` (default 9,000/mo) — Place Details Essentials (session close)
- `PLACES_LIMIT_ENTERPRISE` (default 900/mo) — Text Search & Place Details Enterprise
- `PLACES_LIMIT_PHOTOS` (default 900/mo) — Photo Media
- Daily limits: `PLACES_DAILY_LIMIT_*` (default: monthly / 30)
- `MAX_ENRICH_PER_TRIP` (default 20) — hard cap per trip; restaurants prioritized, rest skipped

## Abuse Protection (Public Routes)
Per-IP sliding window (in-memory, independent of usage guard):
- Autocomplete: 30 req/min (min 3 chars, max 100)
- Details: 30 req/min
- Enrich: 10 req/min
- Photo: 60 req/min (photo name regex validated; max width 1200px)

## Verification Checklist
1. `npm run build` — no TypeScript errors
2. `npm test` — all tests pass
3. Prisma migration applied (`prisma db push` / `prisma migrate deploy`)
4. With `DATABASE_URL` set: Prisma `ApiUsage` table tracks counts; without it: in-memory fallback logs a one-time warning
5. Dev server: generate a trip → open saved trip → open shared trip → set `PLACES_LIMIT_ENTERPRISE=2` → confirm "Rating unavailable" + placeholders, no further Google calls

## Manual Google Cloud Console Steps
1. Enable **Places API (New)** and **Maps JavaScript API**.
2. Create two API keys:
   - **Server key**: restrict by IP, enable Places API (New) only.
   - **Browser key**: restrict by HTTP referrer (your domain), enable Maps JavaScript API only.
3. Set billing account (required for Places API New, even for free tier).
4. (Optional) Enable India pricing if your billing address is India → ~7× higher free caps.
