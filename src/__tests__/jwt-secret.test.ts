import { signToken, verifyToken, JwtPayload } from '@/lib/auth';

jest.mock('@/lib/prisma', () => ({
  prisma: { user: { findUnique: jest.fn() } },
}));

const payload: JwtPayload = { id: 'user_1', email: 'test@example.com' };

describe('JWT secret handling', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  // @types/node declares NODE_ENV as a read-only literal; route around it
  function setNodeEnv(value: string) {
    (process.env as Record<string, string | undefined>).NODE_ENV = value;
  }

  function stripJtiClaims(verified: unknown) {
    if (!verified) return null;
    const { iat, exp, ...rest } = verified as JwtPayload & { iat?: number; exp?: number };
    return rest;
  }

  afterEach(() => {
    setNodeEnv(originalNodeEnv);
    delete process.env.JWT_SECRET;
  });

  it('signs and verifies with an explicit JWT_SECRET', () => {
    process.env.JWT_SECRET = 'a-real-secret';
    const token = signToken(payload);
    expect(stripJtiClaims(verifyToken(token))).toEqual(payload);
  });

  it('falls back to a dev secret outside production', () => {
    delete process.env.JWT_SECRET;
    setNodeEnv('test');
    const token = signToken(payload);
    expect(stripJtiClaims(verifyToken(token))).toEqual(payload);
  });

  it('refuses to sign in production without JWT_SECRET', () => {
    delete process.env.JWT_SECRET;
    setNodeEnv('production');
    expect(() => signToken(payload)).toThrow('JWT_SECRET must be set in production');
  });

  it('rejects all tokens in production without JWT_SECRET (fail-safe)', () => {
    delete process.env.JWT_SECRET;
    // A token signed under the dev fallback must not verify in production
    setNodeEnv('test');
    const devToken = signToken(payload);
    setNodeEnv('production');
    expect(verifyToken(devToken)).toBeNull();
  });
});
