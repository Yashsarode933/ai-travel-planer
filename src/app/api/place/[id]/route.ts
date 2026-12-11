import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';

async function getPlace(id: string) {
  return prisma.place.findUnique({
    where: { id },
    include: { trip: true },
  });
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    if (!id) {
      return NextResponse.json(
        { error: 'Place ID is required' },
        { status: 400 }
      );
    }

    const place = await getPlace(id);

    if (!place) {
      return NextResponse.json(
        { error: 'Place not found' },
        { status: 404 }
      );
    }

    // Readable only when the trip is public or the caller is its owner
    if (!place.trip.isPublic) {
      const user = await getAuthenticatedUser(request);
      if (!user || place.trip.userId !== user.id) {
        return NextResponse.json(
          { error: 'Access denied. This place belongs to a private trip.' },
          { status: 403 }
        );
      }
    }

    return NextResponse.json(place);
  } catch (error) {
    console.error('Error fetching place:', error);
    return NextResponse.json(
      { error: 'Failed to fetch place' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    const user = await getAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    if (!id) {
      return NextResponse.json(
        { error: 'Place ID is required' },
        { status: 400 }
      );
    }

    const existing = await getPlace(id);

    if (!existing) {
      return NextResponse.json(
        { error: 'Place not found' },
        { status: 404 }
      );
    }

    if (existing.trip.userId !== user.id) {
      return NextResponse.json(
        { error: 'You do not have permission to update this place' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { notes } = body;

    const place = await prisma.place.update({
      where: { id },
      data: {
        notes: notes ?? null,
      },
    });

    return NextResponse.json(place);
  } catch (error) {
    console.error('Error updating place:', error);
    return NextResponse.json(
      { error: 'Failed to update place' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    const user = await getAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    if (!id) {
      return NextResponse.json(
        { error: 'Place ID is required' },
        { status: 400 }
      );
    }

    // Check if place exists and belongs to the caller's trip
    const existing = await getPlace(id);

    if (!existing) {
      return NextResponse.json(
        { error: 'Place not found' },
        { status: 404 }
      );
    }

    if (existing.trip.userId !== user.id) {
      return NextResponse.json(
        { error: 'You do not have permission to delete this place' },
        { status: 403 }
      );
    }

    await prisma.place.delete({
      where: { id },
    });

    return NextResponse.json({
      deleted: true,
      message: 'Place deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting place:', error);
    return NextResponse.json(
      { error: 'Failed to delete place' },
      { status: 500 }
    );
  }
}
