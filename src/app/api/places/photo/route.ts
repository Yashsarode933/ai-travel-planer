import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getPhotoUri } from '@/lib/googlePlacesNew';
import { checkPlacesUsage, ipRateLimit, clientIp } from '@/lib/placesUsage';

export const runtime = 'nodejs';

// Validate photo name format: places/{placeId}/photos/{photoId}
const PHOTO_NAME_REGEX = /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/;

const PhotoQuerySchema = z.object({
  name: z.string().regex(PHOTO_NAME_REGEX, 'Invalid photo name format'),
  w: z.coerce.number().int().min(200).max(1200).default(400),
});

export async function GET(request: NextRequest) {
  const ipCheck = ipRateLimit(clientIp(request), 'photo');
  if (!ipCheck.allowed) {
    // Same quiet response as a limit — this must not become an open proxy
    return new NextResponse(null, { status: 429 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const parsed = PhotoQuerySchema.safeParse({
      name: searchParams.get('name') || '',
      w: searchParams.get('w') || '400',
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid parameters', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { name, w } = parsed.data;

    // Check photo media usage guard
    const usage = await checkPlacesUsage('photo_media');
    if (!usage.allowed) {
      // Return 204 No Content so UI shows placeholder without error
      return new NextResponse(null, { status: 204 });
    }

    const photoUri = await getPhotoUri(name, w);
    if (!photoUri) {
      return new NextResponse(null, { status: 204 });
    }

    // Redirect to the signed photo URI with caching headers
    return NextResponse.redirect(photoUri, {
      status: 302,
      headers: {
        'Cache-Control': 'private, max-age=3600', // 1 hour cache
      },
    });
  } catch (error) {
    console.error('[photo] error:', error);
    return new NextResponse(null, { status: 204 });
  }
}