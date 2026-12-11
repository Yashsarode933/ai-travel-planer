import { NextRequest, NextResponse } from 'next/server';
import { generateTripPlan } from '@/lib/openai';
import { GenerateTripInputSchema } from '@/lib/schema';
import type { GenerateTripInput, AITripResponse, EnrichedPlace, EnrichedRestaurant } from '@/lib/types';
import { enrichBatch, mergeEnrichment } from '@/lib/enrichPlaces';
import { checkRateLimit } from '@/lib/rateLimit';

export const runtime = 'nodejs';

const RATE_LIMIT_WINDOW = 60 * 1000; // ms
const RATE_LIMIT_MAX = 10; // requests per window

export async function POST(request: NextRequest) {
  // Shared rate limiter: Redis when REDIS_URL is set, in-memory fallback otherwise.
  const rateLimit = await checkRateLimit(request, {
    max: RATE_LIMIT_MAX,
    windowMs: RATE_LIMIT_WINDOW,
  });
  if (!rateLimit.allowed) {
    const retryAfter = Math.max(1, Math.ceil((rateLimit.resetTime - Date.now()) / 1000));
    return NextResponse.json(
      { error: 'Rate limit exceeded. Please try again later.' },
      { status: 429, headers: { 'Retry-After': retryAfter.toString() } }
    );
  }

  try {
    const body = await request.json();

    // Validate input
    const validated = GenerateTripInputSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: validated.error.message },
        { status: 400 }
      );
    }

    const input = validated.data as GenerateTripInput;

    // Generate trip plan using the AI provider
    const aiResponse = await generateTripPlan(input);

    // Enrich in one batch (deduped, capped, concurrency-limited).
    // We have no destination coordinates here, so searches run without a
    // location bias; the client's chosen destination was geocoded via
    // /api/places/details and re-enrichment with coords happens lazily.
    const { results } = await enrichBatch({
      destination: { name: input.destinations[0] },
      places: aiResponse.places.map((p) => ({ id: p.id, name: p.name, kind: 'place' as const })),
      restaurants: aiResponse.restaurants.map((r) => ({ id: r.id, name: r.name, kind: 'restaurant' as const })),
    });

    const places = mergeEnrichment(aiResponse.places, results) as EnrichedPlace[];
    const restaurants = mergeEnrichment(aiResponse.restaurants, results) as EnrichedRestaurant[];

    const response: AITripResponse = {
      ...aiResponse,
      destination: input.destinations[0],
      places,
      restaurants,
    };

    return NextResponse.json(response, {
      headers: {
        'X-RateLimit-Remaining': rateLimit.remaining.toString(),
      },
    });
  } catch (error) {
    console.error('Error generating trip:', error);
    return NextResponse.json(
      { error: 'Failed to generate trip plan. Please try again.' },
      { status: 500 }
    );
  }
}
