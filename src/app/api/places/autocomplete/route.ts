import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { autocompleteDestinations } from '@/lib/googlePlacesNew';
import { ipRateLimit, clientIp } from '@/lib/placesUsage';

export const runtime = 'nodejs';

// Input validation
const AutocompleteSchema = z.object({
  input: z.string().min(3).max(100),
  sessionToken: z.string().uuid(),
});

export async function POST(request: NextRequest) {
  // Per-IP abuse protection (public route)
  const ipCheck = ipRateLimit(clientIp(request), 'autocomplete');
  if (!ipCheck.allowed) {
    const retryAfter = Math.max(1, Math.ceil((ipCheck.resetTime - Date.now()) / 1000));
    return NextResponse.json(
      { error: 'Too many requests. Please slow down.' },
      { status: 429, headers: { 'Retry-After': retryAfter.toString() } }
    );
  }

  try {
    const body = await request.json();
    const parsed = AutocompleteSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { input, sessionToken } = parsed.data;
    const suggestions = await autocompleteDestinations({ input, sessionToken });

    return NextResponse.json({
      suggestions,
      // Empty + valid input likely means the usage guard limited us; flag it
      limited: suggestions.length === 0 && input.length >= 3,
    });
  } catch (error) {
    console.error('[autocomplete] error:', error);
    return NextResponse.json(
      { error: 'Autocomplete failed' },
      { status: 500 }
    );
  }
}