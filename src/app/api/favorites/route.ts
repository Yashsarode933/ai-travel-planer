import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';

// Get user favorites (authenticated; userId always comes from the JWT)
export async function GET(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const favorites = await prisma.favorite.findMany({
      where: { userId: user.id },
      orderBy: { addedAt: 'desc' },
    });

    return NextResponse.json(favorites);
  } catch (error) {
    console.error('Error fetching favorites:', error);
    return NextResponse.json(
      { error: 'Failed to fetch favorites' },
      { status: 500 }
    );
  }
}

// Add or remove a favorite
export async function POST(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { userId, type, itemId } = body;

    if (!type || !itemId) {
      return NextResponse.json(
        { error: 'type and itemId are required' },
        { status: 400 }
      );
    }

    // Client-supplied userId is rejected unless it matches the caller
    if (userId && userId !== user.id) {
      return NextResponse.json(
        { error: 'You can only modify your own favorites' },
        { status: 403 }
      );
    }

    // Check if already favorited - use findFirst due to composite key
    const existing = await prisma.favorite.findFirst({
      where: {
        userId: user.id,
        type: type as any,
        itemId,
      },
    });

    if (existing) {
      // Remove favorite
      await prisma.favorite.delete({
        where: {
          id: existing.id,
        },
      });
      return NextResponse.json({ favorited: false });
    }

    // Add favorite
    await prisma.favorite.create({
      data: {
        userId: user.id,
        type: type as any,
        itemId,
      },
    });

    return NextResponse.json({ favorited: true });
  } catch (error) {
    console.error('Error updating favorite:', error);
    return NextResponse.json(
      { error: 'Failed to update favorite' },
      { status: 500 }
    );
  }
}

// Delete a favorite
export async function DELETE(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const userId = request.nextUrl.searchParams.get('userId');
    const type = request.nextUrl.searchParams.get('type') as string;
    const itemId = request.nextUrl.searchParams.get('itemId');

    if (!type || !itemId) {
      return NextResponse.json(
        { error: 'type and itemId are required' },
        { status: 400 }
      );
    }

    if (userId && userId !== user.id) {
      return NextResponse.json(
        { error: 'You can only modify your own favorites' },
        { status: 403 }
      );
    }

    const favorite = await prisma.favorite.findFirst({
      where: {
        userId: user.id,
        type: type as any,
        itemId,
      },
    });

    if (favorite) {
      await prisma.favorite.delete({
        where: {
          id: favorite.id,
        },
      });
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error('Error deleting favorite:', error);
    return NextResponse.json(
      { error: 'Failed to delete favorite' },
      { status: 500 }
    );
  }
}
