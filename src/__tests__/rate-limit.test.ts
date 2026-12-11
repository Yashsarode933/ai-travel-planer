import { getLimiter, rateLimitKey } from '@/lib/rateLimit';

describe('rateLimit', () => {
  describe('rateLimitKey', () => {
    function makeReq(xForwardedFor?: string) {
      return {
        headers: {
          get: (name: string) =>
            name.toLowerCase() === 'x-forwarded-for' ? xForwardedFor : null,
        },
      } as unknown as Request;
    }

    it('uses the leftmost x-forwarded-for entry', () => {
      const key = rateLimitKey(makeReq('203.0.113.5, 10.0.0.1'));
      expect(key).toBe('ip:203.0.113.5');
    });

    it('falls back to unknown when header is absent', () => {
      expect(rateLimitKey(makeReq())).toBe('ip:unknown');
    });

    it('ignores empty header values', () => {
      expect(rateLimitKey(makeReq('   '))).toBe('ip:unknown');
    });
  });

  describe('getLimiter (in-memory fallback)', () => {
    it('allows up to max requests, then rejects', async () => {
      const limiter = getLimiter();
      const key = `mem-test-${Date.now()}`;

      for (let i = 0; i < 5; i++) {
        const res = await limiter.check(key, 5, 60_000);
        expect(res.allowed).toBe(true);
        expect(res.remaining).toBe(4 - i);
      }

      const over = await limiter.check(key, 5, 60_000);
      expect(over.allowed).toBe(false);
      expect(over.remaining).toBe(0);
    });

    it('different keys do not share a counter', async () => {
      const limiter = getLimiter();
      const a = await limiter.check(`mem-a-${Date.now()}`, 3, 60_000);
      const b = await limiter.check(`mem-b-${Date.now()}`, 3, 60_000);
      expect(a.allowed).toBe(true);
      expect(b.allowed).toBe(true);
      expect(b.remaining).toBe(2);
    });
  });
});
