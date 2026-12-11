import { prisma } from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { POST } from '@/app/api/trip/share/route';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
    },
    trip: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  },
}));

jest.mock('@/lib/auth', () => ({
  getAuthenticatedUser: jest.fn(),
}));

function makeRequest(body: unknown, token?: string) {
  return {
    json: async () => body,
    headers: {
      get: (name: string) =>
        name.toLowerCase() === 'authorization' && token ? `Bearer ${token}` : null,
    },
    cookies: {
      get: () => null,
    },
  } as unknown as Parameters<typeof POST>[0];
}
describe('POST /api/trip/share', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should reject with 401 when not authenticated', async () => {
    (getAuthenticatedUser as jest.Mock).mockResolvedValue(null);

    const res = await POST(makeRequest({ tripId: 'trip_1' }) as never);
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toContain('Authentication required');
    expect(prisma.trip.update).not.toHaveBeenCalled();
  });

  it('should reject with 403 when trip belongs to another user', async () => {
    (getAuthenticatedUser as jest.Mock).mockResolvedValue({ id: 'user_2' });
    (prisma.trip.findUnique as jest.Mock).mockResolvedValue({ id: 'trip_1', userId: 'user_1' });

    const res = await POST(makeRequest({ tripId: 'trip_1' }, 'jwt') as never);
    const json = await res.json();

    expect(res.status).toBe(403);
    expect(json.error).toContain('permission');
    expect(prisma.trip.update).not.toHaveBeenCalled();
  });

  it('should reject with 404 when trip does not exist', async () => {
    (getAuthenticatedUser as jest.Mock).mockResolvedValue({ id: 'user_1' });
    (prisma.trip.findUnique as jest.Mock).mockResolvedValue(null);

    const res = await POST(makeRequest({ tripId: 'nope' }, 'jwt') as never);

    expect(res.status).toBe(404);
    expect(prisma.trip.update).not.toHaveBeenCalled();
  });

  it('should mint a share token for the owner', async () => {
    (getAuthenticatedUser as jest.Mock).mockResolvedValue({ id: 'user_1' });
    (prisma.trip.findUnique as jest.Mock).mockResolvedValue({ id: 'trip_1', userId: 'user_1' });
    (prisma.trip.update as jest.Mock).mockResolvedValue({ id: 'trip_1', shareToken: 'abc' });

    const res = await POST(
      makeRequest({ tripId: 'trip_1', makePublic: true }, 'jwt') as never
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.shareToken).toMatch(/^[a-f0-9]{32}$/);
    expect(json.shareUrl).toContain(`/shared/${json.shareToken}`);
    expect(prisma.trip.update).toHaveBeenCalledWith({
      where: { id: 'trip_1' },
      data: expect.objectContaining({ isPublic: true }),
    });
  });
});
