import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDestinationDetails } from '@/lib/googlePlacesNew';
import { ipRateLimit, clientIp } from '@/lib/placesUsage';

export const runtime = 'nodejs';

const DetailsSchema = z.object({
  placeId: z.string().min(1),
  sessionToken: z.string().uuid(),
  // Prediction mainText from autocomplete — used as display name (no Pro-tier displayName needed)
  name: z.string().max(200).optional(),
});

export async function POST(request: NextRequest) {
  const ipCheck = ipRateLimit(clientIp(request), 'details');
  if (!ipCheck.allowed) {
    const retryAfter = Math.max(1, Math.ceil((ipCheck.resetTime - Date.now()) / 1000));
    return NextResponse.json(
      { error: 'Too many requests. Please slow down.' },
      { status: 429, headers: { 'Retry-After': retryAfter.toString() } }
    );
  }

  try {
    const body = await request.json();
    const parsed = DetailsSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { placeId, sessionToken, name } = parsed.data;
    const details = await getDestinationDetails({ placeId, sessionToken, name });

    if (!details) {
      return NextResponse.json(
        { error: 'Failed to get destination details or quota exceeded' },
        { status: 429 }
      );
    }

    return NextResponse.json(details);
  } catch (error) {
    console.error('[place details] error:', error);
    return NextResponse.json(
      { error: 'Failed to get place details' },
      { status: 500 }
    );
  }
}