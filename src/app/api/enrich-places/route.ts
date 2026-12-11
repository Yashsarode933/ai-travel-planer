import { NextRequest, NextResponse } from 'next/server';
import { enrichBatch } from '@/lib/enrichPlaces';
import { EnrichPlacesInputSchema } from '@/lib/schema';
import { ipRateLimit, clientIp } from '@/lib/placesUsage';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const ipCheck = ipRateLimit(clientIp(request), 'enrich');
  if (!ipCheck.allowed) {
    const retryAfter = Math.max(1, Math.ceil((ipCheck.resetTime - Date.now()) / 1000));
    return NextResponse.json(
      { error: 'Too many requests. Please slow down.' },
      { status: 429, headers: { 'Retry-After': retryAfter.toString() } }
    );
  }

  try {
    const body = await request.json();
    const parsed = EnrichPlacesInputSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { destination, places = [], restaurants = [] } = parsed.data;

    const { results, skippedIds } = await enrichBatch({
      destination,
      places,
      restaurants,
    });

    return NextResponse.json({
      results,
      skippedIds,
    });
  } catch (error) {
    console.error('[enrich-places] error:', error);
    return NextResponse.json(
      { error: 'Failed to enrich places' },
      { status: 500 }
    );
  }
}
