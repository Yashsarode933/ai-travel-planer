import { prisma } from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { GET } from '@/app/api/trip/route';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    trip: {
      findMany: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
  },
}));

jest.mock('@/lib/auth', () => ({
  getAuthenticatedUser: jest.fn(),
}));

function makeReq(searchParams: Record<string, string> = {}) {
  const params = new URLSearchParams(searchParams);
  return {
    nextUrl: { searchParams: params },
    headers: { get: () => null },
    cookies: { get: () => null },
  } as never;
}

describe('GET /api/trip?userId=', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns 401 when unauthenticated', async () => {
    (getAuthenticatedUser as jest.Mock).mockResolvedValue(null);

    const res = await GET(makeReq({ userId: 'user_1' }));
    expect(res.status).toBe(401);
    expect(prisma.trip.findMany).not.toHaveBeenCalled();
  });

  it('returns 403 when userId does not match caller', async () => {
    (getAuthenticatedUser as jest.Mock).mockResolvedValue({ id: 'user_1' });

    const res = await GET(makeReq({ userId: 'user_2' }));
    expect(res.status).toBe(403);
    expect(prisma.trip.findMany).not.toHaveBeenCalled();
  });

  it('returns 403 when userId is missing', async () => {
    (getAuthenticatedUser as jest.Mock).mockResolvedValue({ id: 'user_1' });

    const res = await GET(makeReq({}));
    expect(res.status).toBe(403);
    expect(prisma.trip.findMany).not.toHaveBeenCalled();
  });

  it('returns the caller\'s trips', async () => {
    (getAuthenticatedUser as jest.Mock).mockResolvedValue({ id: 'user_1' });
    const mockTrips = [
      { id: 't1', destination: 'Paris', userId: 'user_1' },
      { id: 't2', destination: 'Tokyo', userId: 'user_1' },
    ];
    (prisma.trip.findMany as jest.Mock).mockResolvedValue(mockTrips);

    const res = await GET(makeReq({ userId: 'user_1' }));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toEqual(mockTrips);
    expect(prisma.trip.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user_1' }, orderBy: { createdAt: 'desc' } })
    );
  });
});
