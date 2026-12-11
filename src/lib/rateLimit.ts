import { createClient, RedisClient } from 'redis';

type RedisConnection = RedisClient<any, any, any, any, any>;

// Pluggable sliding-window rate limiter.
//
// If REDIS_URL is set, uses Redis (INCR + first-set EXPIRE) so the limit is
// shared across instances behind a load balancer. Otherwise falls back to an
// in-memory Map so local dev works with zero config. A Redis outage degrades
// to the in-memory limiter instead of failing requests.

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetTime: number; // epoch ms
}

interface Limiter {
  check(key: string, max: number, windowMs: number): Promise<RateLimitResult>;
}

class InMemoryLimiter implements Limiter {
  private store = new Map<string, { count: number; resetTime: number }>();

  async check(key: string, max: number, windowMs: number): Promise<RateLimitResult> {
    const now = Date.now();

    // Opportunistic cleanup of expired entries
    for (const [k, v] of this.store.entries()) {
      if (now > v.resetTime) this.store.delete(k);
    }

    const entry = this.store.get(key);
    if (!entry || now > entry.resetTime) {
      const resetTime = now + windowMs;
      this.store.set(key, { count: 1, resetTime });
      return { allowed: true, remaining: max - 1, resetTime };
    }

    if (entry.count >= max) {
      return { allowed: false, remaining: 0, resetTime: entry.resetTime };
    }

    entry.count += 1;
    return { allowed: true, remaining: max - entry.count, resetTime: entry.resetTime };
  }
}

class RedisLimiter implements Limiter {
  constructor(private client: RedisConnection) {}

  async check(key: string, max: number, windowMs: number): Promise<RateLimitResult> {
    const fullKey = `ratelimit:${key}`;
    const windowSec = Math.ceil(windowMs / 1000);
    const script = `
      local count = redis.call("INCR", KEYS[1])
      if count == 1 then
        redis.call("EXPIRE", KEYS[1], ARGV[1])
      end
      return count
    `;
    // redis v6: eval(script, { keys: string[], arguments: (string|number)[] })
    // @ts-expect-error - runtime method exists but missing from types
    const count = (await this.client.eval(script, {
      keys: [fullKey],
      arguments: [windowSec],
    })) as number;

    if (count <= max) {
      return { allowed: true, remaining: max - count, resetTime: Date.now() + windowMs };
    }

    // @ts-expect-error - runtime method exists but missing from types
    const ttl = await this.client.ttl(fullKey);
    const resetTime = Date.now() + Math.max(ttl, 0) * 1000;
    return { allowed: false, remaining: 0, resetTime };
  }
}

let redisClient: RedisConnection | null = null;
let limiter: Limiter | null = null;

function getRedis(): RedisConnection | null {
  if (!process.env.REDIS_URL) return null;
  if (!redisClient) {
    redisClient = createClient({ url: process.env.REDIS_URL });
    redisClient.on('error', (err: unknown) => {
      // Log but don't crash; the fallback limiter keeps things working.
      console.error('Redis rate limiter error:', err);
    });
    redisClient.connect().catch(() => {
      // Connection failure: fall back to in-memory for this process.
      redisClient = null;
      limiter = null;
    });
  }
  return redisClient;
}

export function getLimiter(): Limiter {
  if (limiter) return limiter;
  const redis = getRedis();
  limiter = redis ? new RedisLimiter(redis) : new InMemoryLimiter();
  return limiter;
}

// Derive the rate-limit key from the request. Uses the leftmost (originating)
// x-forwarded-for entry — the one the edge load balancer appends — which is
// what Vercel/Cloudflare set. This is still client-influenced (a raw client
// can spoof it), so it is a soft limit, not a security boundary. For a hard
// per-user limit, prefer scoping the key by the authenticated user's id
// (see the /api/auth flow) once a login is in place.
export function rateLimitKey(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return `ip:${first}`;
  }
  return 'ip:unknown';
}

export interface RateLimitOptions {
  max: number;
  windowMs: number;
}

export async function checkRateLimit(
  request: Request,
  { max, windowMs }: RateLimitOptions
): Promise<RateLimitResult> {
  const limiterInstance = getLimiter();
  const key = rateLimitKey(request);
  return limiterInstance.check(key, max, windowMs);
}
