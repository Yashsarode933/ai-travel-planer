import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';

async function getRestaurant(id: string) {
  return prisma.restaurant.findUnique({
    where: { id },
    include: { trip: true },
  });
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    if (!id) {
      return NextResponse.json(
        { error: 'Restaurant ID is required' },
        { status: 400 }
      );
    }

    const restaurant = await getRestaurant(id);

    if (!restaurant) {
      return NextResponse.json(
        { error: 'Restaurant not found' },
        { status: 404 }
      );
    }

    // Readable only when the trip is public or the caller is its owner
    if (!restaurant.trip.isPublic) {
      const user = await getAuthenticatedUser(request);
      if (!user || restaurant.trip.userId !== user.id) {
        return NextResponse.json(
          { error: 'Access denied. This restaurant belongs to a private trip.' },
          { status: 403 }
        );
      }
    }

    return NextResponse.json(restaurant);
  } catch (error) {
    console.error('Error fetching restaurant:', error);
    return NextResponse.json(
      { error: 'Failed to fetch restaurant' },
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
        { error: 'Restaurant ID is required' },
        { status: 400 }
      );
    }

    const existing = await getRestaurant(id);

    if (!existing) {
      return NextResponse.json(
        { error: 'Restaurant not found' },
        { status: 404 }
      );
    }

    if (existing.trip.userId !== user.id) {
      return NextResponse.json(
        { error: 'You do not have permission to update this restaurant' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { notes } = body;

    const restaurant = await prisma.restaurant.update({
      where: { id },
      data: {
        notes: notes ?? null,
      },
    });

    return NextResponse.json(restaurant);
  } catch (error) {
    console.error('Error updating restaurant:', error);
    return NextResponse.json(
      { error: 'Failed to update restaurant' },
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
        { error: 'Restaurant ID is required' },
        { status: 400 }
      );
    }

    // Check if restaurant exists and belongs to the caller's trip
    const existing = await getRestaurant(id);

    if (!existing) {
      return NextResponse.json(
        { error: 'Restaurant not found' },
        { status: 404 }
      );
    }

    if (existing.trip.userId !== user.id) {
      return NextResponse.json(
        { error: 'You do not have permission to delete this restaurant' },
        { status: 403 }
      );
    }

    await prisma.restaurant.delete({
      where: { id },
    });

    return NextResponse.json({
      deleted: true,
      message: 'Restaurant deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting restaurant:', error);
    return NextResponse.json(
      { error: 'Failed to delete restaurant' },
      { status: 500 }
    );
  }
}
