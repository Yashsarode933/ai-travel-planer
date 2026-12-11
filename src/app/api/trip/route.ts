import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const userId = request.nextUrl.searchParams.get('userId');
    if (!userId || userId !== user.id) {
      return NextResponse.json(
        { error: 'You can only access your own trips' },
        { status: 403 }
      );
    }

    const trips = await prisma.trip.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        places: true,
        restaurants: true,
      },
    });

    return NextResponse.json(trips);
  } catch (error) {
    console.error('Error fetching user trips:', error);
    return NextResponse.json(
      { error: 'Failed to fetch trips' },
      { status: 500 }
    );
  }
}
