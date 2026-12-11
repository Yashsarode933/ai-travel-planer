import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import crypto from 'crypto';

export async function POST(request: NextRequest) {
  try {
    // Require authentication: only owners may mint share tokens
    const user = await getAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { tripId, makePublic = false } = body;

    if (!tripId) {
      return NextResponse.json(
        { error: 'Trip ID is required' },
        { status: 400 }
      );
    }

    // Verify the trip exists and belongs to the caller
    const existingTrip = await prisma.trip.findUnique({
      where: { id: tripId },
    });

    if (!existingTrip) {
      return NextResponse.json(
        { error: 'Trip not found' },
        { status: 404 }
      );
    }

    if (existingTrip.userId !== user.id) {
      return NextResponse.json(
        { error: 'You do not have permission to share this trip' },
        { status: 403 }
      );
    }

    // Generate a unique share token
    const shareToken = crypto.randomBytes(16).toString('hex');

    // Update the trip with share token
    const trip = await prisma.trip.update({
      where: { id: tripId },
      data: {
        shareToken,
        isPublic: makePublic,
      },
    });

    const response = NextResponse.json({
      shareToken,
      shareUrl: `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/shared/${shareToken}`,
    });

    // Add caching headers
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    
    return response;
  } catch (error) {
    console.error('Error sharing trip:', error);
    return NextResponse.json(
      { error: 'Failed to share trip' },
      { status: 500 }
    );
  }
}