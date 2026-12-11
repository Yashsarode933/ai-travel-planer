import { useAuth } from '@/stores/auth';

// localStorage mock for Jest (not available in Node)
const localStorageMock = {
  store: {} as Record<string, string>,
  getItem(key: string) { return this.store[key] ?? null; },
  setItem(key: string, value: string) { this.store[key] = value; },
  removeItem(key: string) { delete this.store[key]; },
  clear() { this.store = {}; },
};
Object.defineProperty(global, 'localStorage', { value: localStorageMock });

describe('auth store checkAuth', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    useAuth.getState().logout();
    localStorage.removeItem('token');
    localStorage.removeItem('auth-storage');
  });

  it('returns false and logs out when no token', async () => {
    useAuth.getState().logout();
    const ok = await useAuth.getState().checkAuth();
    expect(ok).toBe(false);
    expect(useAuth.getState().isAuthenticated).toBe(false);
  });

  it('calls PUT /api/auth with Bearer token and restores user on success', async () => {
    useAuth.getState().login({ id: 'u1', email: 'a@b.com', name: 'Test', image: null }, 'token123');

    const mockUser = { id: 'u1', email: 'a@b.com', name: 'Test', image: null };
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ user: mockUser }),
    });

    const ok = await useAuth.getState().checkAuth();

    expect(global.fetch).toHaveBeenCalledWith('/api/auth', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token123' },
    });
    expect(ok).toBe(true);
    expect(useAuth.getState().user).toEqual(mockUser);
    expect(useAuth.getState().isAuthenticated).toBe(true);
  });

  it('logs out on 401 response', async () => {
    useAuth.getState().login({ id: 'u1', email: 'a@b.com', name: 'Test', image: null }, 'badtoken');

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
    });

    const ok = await useAuth.getState().checkAuth();

    expect(ok).toBe(false);
    expect(useAuth.getState().isAuthenticated).toBe(false);
    expect(useAuth.getState().user).toBeNull();
  });

  it('logs out on network error', async () => {
    useAuth.getState().login({ id: 'u1', email: 'a@b.com', name: 'Test', image: null }, 'token123');

    global.fetch = jest.fn().mockRejectedValue(new Error('network down'));

    const ok = await useAuth.getState().checkAuth();

    expect(ok).toBe(false);
    expect(useAuth.getState().isAuthenticated).toBe(false);
  });
});
