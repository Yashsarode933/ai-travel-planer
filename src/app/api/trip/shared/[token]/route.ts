import { NextRequest, NextResponse } from 'next/server';
import type { TripWithDetails } from '@/lib/types';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  try {
    if (!token) {
      return NextResponse.json(
        { error: 'Token is required' },
        { status: 400 }
      );
    }

    // Find the trip by share token and ensure it's public
    const trip = await prisma.trip.findFirst({
      where: {
        shareToken: token,
        isPublic: true,
      },
      include: {
        places: true,
        restaurants: true,
      },
    });

    if (!trip) {
      return NextResponse.json(
        { error: 'Shared trip not found or is not public' },
        { status: 404 }
      );
    }

    // Fetch itinerary entries
    const itineraryEntries = await prisma.itinerary.findMany({
      where: { tripId: trip.id },
      orderBy: { day: 'asc' },
    });

    // Build response
    const dayMap = new Map<number, any>();
    for (const entry of itineraryEntries) {
      if (!dayMap.has(entry.day)) {
        dayMap.set(entry.day, {
          day: entry.day,
          morning: {
            type: entry.morningType,
            refId: entry.morningRefId,
            notes: entry.morningNotes || '',
          },
          afternoon: {
            type: entry.afternoonType,
            refId: entry.afternoonRefId,
            notes: entry.afternoonNotes || '',
          },
          evening: {
            type: entry.eveningType,
            refId: entry.eveningRefId,
            notes: entry.eveningNotes || '',
          },
        });
      }
    }

    const itinerary = Array.from(dayMap.values()).sort((a: any, b: any) => a.day - b.day);

    // Parse destinations JSON string if present
    const destinations = trip.destinations ? JSON.parse(trip.destinations) : [];
    const primaryDestination = destinations[0] || '';

    // Google-provided content (ratings/photos/hours) is intentionally NOT read
    // from the database — the client re-fetches it lazily via /api/enrich-places.
    // Only confirmed coords + the place ID are persisted (Google terms).
    const staleMs = 30 * 24 * 60 * 60 * 1000; // coords older than 30 days: re-fetch
    const freshCoords = (row: any) =>
      row.googlePlaceId && row.coordsFetchedAt && Date.now() - row.coordsFetchedAt.getTime() <= staleMs;

    return NextResponse.json({
      id: trip.id,
      destination: primaryDestination,
      destinations: destinations,
      budgetTier: trip.budgetTier,
      days: trip.days,
      interests: trip.interests,
      travelDates: trip.travelDates,
      currency: trip.currency,
      totalEstimatedCost: Number(trip.totalEstimatedCost),
      notes: trip.notes,
      places: trip.places.map((p: any) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        description: p.description,
        estimatedCost: Number(p.estimatedCost),
        estimatedDurationMinutes: 0,
        tags: p.tags ? p.tags.split(',') : [],
        notes: p.notes,
        googlePlaceId: p.googlePlaceId ?? undefined,
        lat: freshCoords(p) ? Number(p.lat) : 0,
        lng: freshCoords(p) ? Number(p.lng) : 0,
        enrichmentStatus: 'not_found', // placeholder until the client's lazy re-enrich
      })),
      restaurants: trip.restaurants.map((r: any) => {
        const priceRangeMap: Record<string, string> = {
          ONE: '$',
          TWO: '$$',
          THREE: '$$$',
          FOUR: '$$$$'
        };
        return {
          id: r.id,
          name: r.name,
          cuisine: r.cuisine,
          priceRange: priceRangeMap[r.priceRange as string] || '$',
          description: r.description,
          mealType: r.mealType,
          notes: r.notes,
          googlePlaceId: r.googlePlaceId ?? undefined,
          lat: freshCoords(r) ? Number(r.lat) : 0,
          lng: freshCoords(r) ? Number(r.lng) : 0,
          enrichmentStatus: 'not_found', // placeholder until the client's lazy re-enrich
        };
      }),
      itinerary,
    } as unknown as TripWithDetails);
  } catch (error) {
    console.error('Error fetching shared trip:', error);
    return NextResponse.json(
      { error: 'Failed to fetch shared trip' },
      { status: 500 }
    );
  }
}