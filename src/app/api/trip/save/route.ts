import { NextRequest, NextResponse } from 'next/server';
import type { AITripResponse } from '@/lib/types';
import { prisma } from '@/lib/prisma';
import { verifyToken } from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    // Validate required fields
    if (!body.destination || !body.budgetTier || !body.days) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    const tripData = body as AITripResponse;
    const userId = (body as any).userId; // Can be passed from client
    const existingTripId = (body as any).id; // Existing trip ID for updates

    // Try to save to database
    try {
      // Check if this is an update or a new trip
      const isUpdate = existingTripId && !existingTripId.startsWith('temp_');
      
      if (isUpdate) {
        // Update existing trip (notes only for now)
        const trip = await prisma.trip.update({
          where: { id: existingTripId },
          data: {
            notes: tripData.notes ?? null,
            interests: tripData.interests?.join(',') ?? null,
            travelDates: tripData.travelDates ?? null,
            totalEstimatedCost: tripData.totalEstimatedCost,
          },
          include: {
            places: true,
            restaurants: true,
            itinerary: true,
          },
        });

        return NextResponse.json({ id: trip.id, saved: true, updated: true });
      }

      // Create new trip
      if (tripData.places && tripData.restaurants && tripData.itinerary) {
        const destinationsArray = tripData.destinations || [tripData.destination];
        const trip = await prisma.trip.create({
          data: {
            destinations: JSON.stringify(destinationsArray),
            budgetTier: tripData.budgetTier.replace('-', '_') as 'budget' | 'mid_range' | 'luxury',
            days: tripData.days || 0,
            interests: tripData.interests?.join(',') ?? null,
            travelDates: tripData.travelDates ?? null,
            currency: tripData.currency,
            totalEstimatedCost: tripData.totalEstimatedCost,
            notes: tripData.notes ?? null,
            userId: userId || undefined,
            places: {
              create: tripData.places.map((place: any) => ({
                name: place.name,
                category: place.category,
                description: place.description,
                estimatedCost: place.estimatedCost,
                estimatedDurationMinutes: place.estimatedDurationMinutes || 60,
                tags: place.tags?.join(',') ?? '',
                notes: place.notes ?? null,
                // Only the Google place ID + confirmed coords are persisted;
                // ratings/photos/hours come live from Google on view (terms).
                googlePlaceId: place.googlePlaceId ?? null,
                lat: place.enrichmentStatus === 'ok' ? (place.lat ?? 0) : null,
                lng: place.enrichmentStatus === 'ok' ? (place.lng ?? 0) : null,
                coordsFetchedAt: place.enrichmentStatus === 'ok' ? new Date() : null,
              })),
            },
            restaurants: {
              create: tripData.restaurants.map((restaurant: any) => {
                const priceRangeMap: Record<string, 'ONE' | 'TWO' | 'THREE' | 'FOUR'> = {
                  '$': 'ONE',
                  '$$': 'TWO',
                  '$$$': 'THREE',
                  '$$$$': 'FOUR'
                };
                return {
                  name: restaurant.name,
                  cuisine: restaurant.cuisine,
                  description: restaurant.description,
                  priceRange: priceRangeMap[restaurant.priceRange as string] || 'ONE',
                  mealType: restaurant.mealType,
                  notes: restaurant.notes ?? null,
                  googlePlaceId: restaurant.googlePlaceId ?? null,
                  lat: restaurant.enrichmentStatus === 'ok' ? (restaurant.lat ?? 0) : null,
                  lng: restaurant.enrichmentStatus === 'ok' ? (restaurant.lng ?? 0) : null,
                  coordsFetchedAt: restaurant.enrichmentStatus === 'ok' ? new Date() : null,
                };
              }),
            },
            itinerary: {
              create: tripData.itinerary.flatMap((dayItinerary: any) => [
                {
                  day: dayItinerary.day,
                  morningType: dayItinerary.morning.type,
                  morningRefId: dayItinerary.morning.refId,
                  morningNotes: dayItinerary.morning.notes,
                  afternoonType: dayItinerary.afternoon.type,
                  afternoonRefId: dayItinerary.afternoon.refId,
                  afternoonNotes: dayItinerary.afternoon.notes,
                  eveningType: dayItinerary.evening.type,
                  eveningRefId: dayItinerary.evening.refId,
                  eveningNotes: dayItinerary.evening.notes,
                },
              ]),
            },
          },
          include: {
            places: true,
            restaurants: true,
            itinerary: true,
          },
        });

        return NextResponse.json({ id: trip.id, saved: true }, { status: 201 });
      }
    } catch (dbError) {
      // Database not configured - this is fine, we'll use localStorage on client
      console.log('Database not configured, using localStorage alternative');
    }

    // Generate a temporary ID for localStorage storage
    const tempId = `temp_${Date.now()}`;
    
    return NextResponse.json({ id: tempId, saved: false, note: 'Saved to browser storage' }, { status: 200 });
  } catch (error) {
    console.error('Error saving trip:', error);
    return NextResponse.json(
      { error: 'Failed to save trip' },
      { status: 500 }
    );
  }
}