import { prisma } from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { GET as getFav, POST as postFav, DELETE as delFav } from '@/app/api/favorites/route';
import { GET as getAct, POST as postAct } from '@/app/api/activity/route';
import { GET as getPlace, PATCH as patchPlace, DELETE as delPlace } from '@/app/api/place/[id]/route';
import { GET as getRest, PATCH as patchRest, DELETE as delRest } from '@/app/api/restaurant/[id]/route';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    place: { findUnique: jest.fn(), update: jest.fn(), delete: jest.fn() },
    restaurant: { findUnique: jest.fn(), update: jest.fn(), delete: jest.fn() },
    favorite: { findFirst: jest.fn(), create: jest.fn(), delete: jest.fn(), findMany: jest.fn() },
    userActivity: { findMany: jest.fn(), create: jest.fn() },
  },
}));

jest.mock('@/lib/auth', () => ({
  getAuthenticatedUser: jest.fn(),
}));

function makeRequest(body: unknown = null, searchParams: Record<string, string> = {}) {
  const params = new URLSearchParams(searchParams);
  return {
    json: async () => body,
    nextUrl: { searchParams: params },
    headers: { get: () => null },
    cookies: { get: () => null },
  } as never;
}

function makeParams(id: string) {
  return { params: Promise.resolve({ id }) } as never;
}

describe('Security guards on favorites, activity, place, restaurant routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/favorites', () => {
    it('returns 401 when unauthenticated', async () => {
      (getAuthenticatedUser as jest.Mock).mockResolvedValue(null);

      const res = await getFav(makeRequest());
      expect(res.status).toBe(401);
      expect(prisma.favorite.findMany).not.toHaveBeenCalled();
    });

    it('returns the caller\'s own favorites when authenticated', async () => {
      (getAuthenticatedUser as jest.Mock).mockResolvedValue({ id: 'user_1' });
      (prisma.favorite.findMany as jest.Mock).mockResolvedValue([]);

      const res = await getFav(makeRequest());
      expect(res.status).toBe(200);
      expect(prisma.favorite.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'user_1' } })
      );
    });
  });

  describe('POST /api/favorites', () => {
    it('returns 401 when unauthenticated', async () => {
      (getAuthenticatedUser as jest.Mock).mockResolvedValue(null);

      const res = await postFav(makeRequest({ type: 'PLACE', itemId: 'p1' }));
      expect(res.status).toBe(401);
    });

    it('returns 403 when a different userId is supplied', async () => {
      (getAuthenticatedUser as jest.Mock).mockResolvedValue({ id: 'user_1' });

      const res = await postFav(makeRequest({ userId: 'user_2', type: 'PLACE', itemId: 'p1' }));
      const json = await res.json();

      expect(res.status).toBe(403);
      expect(json.error).toContain('own favorites');
      expect(prisma.favorite.create).not.toHaveBeenCalled();
    });

    it('stores the favorite under the caller\'s id', async () => {
      (getAuthenticatedUser as jest.Mock).mockResolvedValue({ id: 'user_1' });
      (prisma.favorite.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.favorite.create as jest.Mock).mockResolvedValue({});

      const res = await postFav(makeRequest({ type: 'PLACE', itemId: 'p1' }));
      expect(res.status).toBe(200);
      expect(prisma.favorite.create).toHaveBeenCalledWith({
        data: { userId: 'user_1', type: 'PLACE', itemId: 'p1' },
      });
    });
  });

  describe('DELETE /api/favorites', () => {
    it('returns 403 when a different userId is supplied', async () => {
      (getAuthenticatedUser as jest.Mock).mockResolvedValue({ id: 'user_1' });

      const res = await delFav(
        makeRequest(null, { userId: 'user_2', type: 'PLACE', itemId: 'p1' })
      );
      expect(res.status).toBe(403);
      expect(prisma.favorite.delete).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/activity', () => {
    it('returns 401 when unauthenticated', async () => {
      (getAuthenticatedUser as jest.Mock).mockResolvedValue(null);

      const res = await getAct(makeRequest());
      expect(res.status).toBe(401);
      expect(prisma.userActivity.findMany).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/activity', () => {
    it('returns 401 when unauthenticated', async () => {
      (getAuthenticatedUser as jest.Mock).mockResolvedValue(null);

      const res = await postAct(makeRequest({ type: 'VIEW' }));
      expect(res.status).toBe(401);
    });

    it('returns 403 when a different userId is supplied', async () => {
      (getAuthenticatedUser as jest.Mock).mockResolvedValue({ id: 'user_1' });

      const res = await postAct(makeRequest({ userId: 'user_2', type: 'VIEW' }));
      expect(res.status).toBe(403);
      expect(prisma.userActivity.create).not.toHaveBeenCalled();
    });

    it('logs activity under the caller\'s id', async () => {
      (getAuthenticatedUser as jest.Mock).mockResolvedValue({ id: 'user_1' });
      (prisma.userActivity.create as jest.Mock).mockResolvedValue({ id: 'a1' });

      const res = await postAct(makeRequest({ type: 'VIEW', itemId: 'trip_1' }));
      expect(res.status).toBe(200);
      expect(prisma.userActivity.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ userId: 'user_1', type: 'VIEW' }) })
      );
    });
  });

  describe('GET /api/place/[id]', () => {
    it('allows reading places on public trips without auth', async () => {
      (prisma.place.findUnique as jest.Mock).mockResolvedValue({
        id: 'p1',
        trip: { id: 't1', isPublic: true, userId: 'user_2' },
      });

      const res = await getPlace(makeRequest(), makeParams('p1'));
      expect(res.status).toBe(200);
    });

    it('denies reading places on private trips when unauthenticated', async () => {
      (prisma.place.findUnique as jest.Mock).mockResolvedValue({
        id: 'p1',
        trip: { id: 't1', isPublic: false, userId: 'user_2' },
      });

      const res = await getPlace(makeRequest(), makeParams('p1'));
      expect(res.status).toBe(403);
    });

    it('allows the trip owner to read places on private trips', async () => {
      (prisma.place.findUnique as jest.Mock).mockResolvedValue({
        id: 'p1',
        trip: { id: 't1', isPublic: false, userId: 'user_1' },
      });
      (getAuthenticatedUser as jest.Mock).mockResolvedValue({ id: 'user_1' });

      const res = await getPlace(makeRequest(), makeParams('p1'));
      expect(res.status).toBe(200);
    });
  });

  describe('PATCH /api/place/[id]', () => {
    it('returns 401 when unauthenticated', async () => {
      (getAuthenticatedUser as jest.Mock).mockResolvedValue(null);

      const res = await patchPlace(makeRequest({ notes: 'x' }), makeParams('p1'));
      expect(res.status).toBe(401);
      expect(prisma.place.update).not.toHaveBeenCalled();
    });

    it('returns 403 when not the trip owner', async () => {
      (getAuthenticatedUser as jest.Mock).mockResolvedValue({ id: 'user_1' });
      (prisma.place.findUnique as jest.Mock).mockResolvedValue({
        id: 'p1',
        trip: { id: 't1', isPublic: false, userId: 'user_2' },
      });

      const res = await patchPlace(makeRequest({ notes: 'x' }), makeParams('p1'));
      expect(res.status).toBe(403);
      expect(prisma.place.update).not.toHaveBeenCalled();
    });

    it('updates notes for the owner', async () => {
      (getAuthenticatedUser as jest.Mock).mockResolvedValue({ id: 'user_1' });
      (prisma.place.findUnique as jest.Mock).mockResolvedValue({
        id: 'p1',
        trip: { id: 't1', isPublic: false, userId: 'user_1' },
      });
      (prisma.place.update as jest.Mock).mockResolvedValue({ id: 'p1', notes: 'x' });

      const res = await patchPlace(makeRequest({ notes: 'x' }), makeParams('p1'));
      expect(res.status).toBe(200);
      expect(prisma.place.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { notes: 'x' } });
    });
  });

  describe('DELETE /api/place/[id]', () => {
    it('returns 403 when not the trip owner', async () => {
      (getAuthenticatedUser as jest.Mock).mockResolvedValue({ id: 'user_1' });
      (prisma.place.findUnique as jest.Mock).mockResolvedValue({
        id: 'p1',
        trip: { id: 't1', isPublic: false, userId: 'user_2' },
      });

      const res = await delPlace(makeRequest(), makeParams('p1'));
      expect(res.status).toBe(403);
      expect(prisma.place.delete).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/restaurant/[id]', () => {
    it('denies reading restaurants on private trips when unauthenticated', async () => {
      (prisma.restaurant.findUnique as jest.Mock).mockResolvedValue({
        id: 'r1',
        trip: { id: 't1', isPublic: false, userId: 'user_2' },
      });

      const res = await getRest(makeRequest(), makeParams('r1'));
      expect(res.status).toBe(403);
    });

    it('allows the trip owner to read restaurants on private trips', async () => {
      (prisma.restaurant.findUnique as jest.Mock).mockResolvedValue({
        id: 'r1',
        trip: { id: 't1', isPublic: false, userId: 'user_1' },
      });
      (getAuthenticatedUser as jest.Mock).mockResolvedValue({ id: 'user_1' });

      const res = await getRest(makeRequest(), makeParams('r1'));
      expect(res.status).toBe(200);
    });
  });

  describe('PATCH /api/restaurant/[id]', () => {
    it('returns 401 when unauthenticated', async () => {
      (getAuthenticatedUser as jest.Mock).mockResolvedValue(null);

      const res = await patchRest(makeRequest({ notes: 'x' }), makeParams('r1'));
      expect(res.status).toBe(401);
      expect(prisma.restaurant.update).not.toHaveBeenCalled();
    });

    it('returns 403 when not the trip owner', async () => {
      (getAuthenticatedUser as jest.Mock).mockResolvedValue({ id: 'user_1' });
      (prisma.restaurant.findUnique as jest.Mock).mockResolvedValue({
        id: 'r1',
        trip: { id: 't1', isPublic: false, userId: 'user_2' },
      });

      const res = await patchRest(makeRequest({ notes: 'x' }), makeParams('r1'));
      expect(res.status).toBe(403);
      expect(prisma.restaurant.update).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /api/restaurant/[id]', () => {
    it('returns 403 when not the trip owner', async () => {
      (getAuthenticatedUser as jest.Mock).mockResolvedValue({ id: 'user_1' });
      (prisma.restaurant.findUnique as jest.Mock).mockResolvedValue({
        id: 'r1',
        trip: { id: 't1', isPublic: false, userId: 'user_2' },
      });

      const res = await delRest(makeRequest(), makeParams('r1'));
      expect(res.status).toBe(403);
      expect(prisma.restaurant.delete).not.toHaveBeenCalled();
    });
  });
});
