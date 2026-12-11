import { NextRequest, NextResponse } from 'next/server';
import type { TripWithDetails } from '@/lib/types';
import { prisma } from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    // Verify authentication
    const user = await getAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    if (!id) {
      return NextResponse.json(
        { error: 'Trip ID is required' },
        { status: 400 }
      );
    }

    // Check if it's a temp ID
    if (id.startsWith('temp_')) {
      return NextResponse.json(
        { error: 'Temporary trips cannot be updated via API' },
        { status: 400 }
      );
    }

    // Check if trip exists
    const existingTrip = await prisma.trip.findUnique({
      where: { id },
    });

    if (!existingTrip) {
      return NextResponse.json(
        { error: 'Trip not found' },
        { status: 404 }
      );
    }

    // Verify ownership
    if (existingTrip.userId !== user.id) {
      return NextResponse.json(
        { error: 'You do not have permission to update this trip' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { notes, interests, travelDates, totalEstimatedCost } = body;

    // Update trip
    const updatedTrip = await prisma.trip.update({
      where: { id },
      data: {
        notes: notes ?? existingTrip.notes,
        interests: interests ?? existingTrip.interests,
        travelDates: travelDates ?? existingTrip.travelDates,
        totalEstimatedCost: totalEstimatedCost ?? existingTrip.totalEstimatedCost,
      },
      include: {
        places: true,
        restaurants: true,
      },
    });

    return NextResponse.json(updatedTrip);
  } catch (error) {
    console.error('Error updating trip:', error);
    return NextResponse.json(
      { error: 'Failed to update trip' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    // Verify authentication
    const user = await getAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    if (!id) {
      return NextResponse.json(
        { error: 'Trip ID is required' },
        { status: 400 }
      );
    }

    // Check if it's a temp ID - cannot delete
    if (id.startsWith('temp_')) {
      return NextResponse.json(
        { error: 'Temporary trips cannot be deleted via API' },
        { status: 400 }
      );
    }

    // Check if trip exists and belongs to user
    const existingTrip = await prisma.trip.findUnique({
      where: { id },
    });

    if (!existingTrip) {
      return NextResponse.json(
        { error: 'Trip not found' },
        { status: 404 }
      );
    }

    // Verify ownership
    if (existingTrip.userId !== user.id) {
      return NextResponse.json(
        { error: 'You do not have permission to delete this trip' },
        { status: 403 }
      );
    }

    // Delete trip (cascade deletes places, restaurants, and itinerary)
    await prisma.trip.delete({
      where: { id },
    });

    return NextResponse.json({ 
      deleted: true, 
      message: 'Trip deleted successfully' 
    });
  } catch (error) {
    console.error('Error deleting trip:', error);
    return NextResponse.json(
      { error: 'Failed to delete trip' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    if (!id) {
      return NextResponse.json(
        { error: 'Trip ID is required' },
        { status: 400 }
      );
    }

    // Check if it's a temp ID (from localStorage on client)
    if (id.startsWith('temp_')) {
      return NextResponse.json(
        { 
          error: 'Temporary trip not persisted. Set up Prisma database for persistence.',
          id,
          note: 'Trip data exists in browser localStorage only'
        },
        { status: 404 }
      );
    }

    // Try database first
    try {
      const trip = await prisma.trip.findUnique({
        where: { id },
        include: {
          places: true,
          restaurants: true,
        },
      });

      if (!trip) {
        return NextResponse.json(
          { error: 'Trip not found' },
          { status: 404 }
        );
      }

      // Fetch itinerary entries
      const itineraryEntries = await prisma.itinerary.findMany({
        where: { tripId: id },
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

      // Check if trip is public or user is authenticated owner
      const isAuthenticated = await getAuthenticatedUser(request);
      const isOwner = isAuthenticated && trip.userId === isAuthenticated.id;
      const canAccess = trip.isPublic || isOwner;

      if (!canAccess) {
        return NextResponse.json(
          { error: 'Access denied. This trip is private.' },
          { status: 403 }
        );
      }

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
    } catch (dbError) {
      // Database not configured - return explanation
      return NextResponse.json(
        { 
          error: 'Database not configured.',
          help: 'Set up Prisma with a DATABASE_URL to enable trip persistence.',
          id
        },
        { status: 503 }
      );
    }
  } catch (error) {
    console.error('Error fetching trip:', error);
    return NextResponse.json(
      { error: 'Failed to fetch trip' },
      { status: 500 }
    );
  }
}