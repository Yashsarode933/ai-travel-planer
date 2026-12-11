import { prisma } from './prisma';

// SKU labels and their monthly limits (env-configurable, ~90% of Google's free caps)
export const SKU_CONFIG = {
  // Autocomplete (Essentials): POST /v1/places:autocomplete
  autocomplete_requests: {
    label: 'Autocomplete (Essentials)',
    monthlyLimit: Number(process.env.PLACES_LIMIT_AUTOCOMPLETE) || 9000,
    dailyLimit: Number(process.env.PLACES_DAILY_LIMIT_AUTOCOMPLETE) || 300,
  },
  // Place Details (Essentials - IDs Only): GET /v1/places/{placeId} with essentials mask
  place_details_essentials: {
    label: 'Place Details (Essentials - IDs Only)',
    monthlyLimit: Number(process.env.PLACES_LIMIT_ESSENTIALS) || 9000,
    dailyLimit: Number(process.env.PLACES_DAILY_LIMIT_ESSENTIALS) || 300,
  },
  // Text Search (Enterprise): POST /v1/places:searchText with rating fields
  text_search_enterprise: {
    label: 'Text Search (Enterprise - ratings/photos)',
    monthlyLimit: Number(process.env.PLACES_LIMIT_ENTERPRISE) || 900,
    dailyLimit: Number(process.env.PLACES_DAILY_LIMIT_ENTERPRISE) || 30,
  },
  // Place Details (Enterprise): GET /v1/places/{placeId} with rating/photo fields
  place_details_enterprise: {
    label: 'Place Details (Enterprise - ratings/photos)',
    monthlyLimit: Number(process.env.PLACES_LIMIT_ENTERPRISE) || 900,
    dailyLimit: Number(process.env.PLACES_DAILY_LIMIT_ENTERPRISE) || 30,
  },
  // Photo Media: GET /v1/{photoName}/media
  photo_media: {
    label: 'Photo Media',
    monthlyLimit: Number(process.env.PLACES_LIMIT_PHOTOS) || 900,
    dailyLimit: Number(process.env.PLACES_DAILY_LIMIT_PHOTOS) || 30,
  },
} as const;

export type SkuKey = keyof typeof SKU_CONFIG;

interface UsageCheckResult {
  allowed: boolean;
  dailyCount: number;
  dailyLimit: number;
  monthlyCount: number;
  monthlyLimit: number;
  reason?: string;
}

// In-memory fallback (resets on restart/cold start)
const memoryStore = new Map<string, { count: number; expiresAt: number }>();
let memoryWarningLogged = false;

function getMemory(key: string): { count: number; expiresAt: number } | null {
  const entry = memoryStore.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryStore.delete(key);
    return null;
  }
  return entry;
}

function setMemory(key: string, count: number, ttlMs: number) {
  memoryStore.set(key, { count, expiresAt: Date.now() + ttlMs });
}

// Build composite key for daily + monthly checks
function buildKeys(sku: SkuKey): { daily: string; monthly: string } {
  const now = new Date();
  const utcDate = now.toISOString().split('T')[0]; // YYYY-MM-DD
  const utcMonth = utcDate.slice(0, 7); // YYYY-MM
  return {
    daily: `${utcDate}:${sku}`,
    monthly: `${utcMonth}:${sku}`,
  };
}

async function checkAndIncrementPrisma(sku: SkuKey): Promise<UsageCheckResult> {
  const config = SKU_CONFIG[sku];
  const { daily, monthly } = buildKeys(sku);

  try {
    // Atomic upsert with increment for daily
    const dailyRecord = await prisma.apiUsage.upsert({
      where: { key: daily },
      create: { key: daily, count: 1 },
      update: { count: { increment: 1 } },
    });

    // Atomic upsert with increment for monthly
    const monthlyRecord = await prisma.apiUsage.upsert({
      where: { key: monthly },
      create: { key: monthly, count: 1 },
      update: { count: { increment: 1 } },
    });

    return {
      allowed: dailyRecord.count <= config.dailyLimit && monthlyRecord.count <= config.monthlyLimit,
      dailyCount: dailyRecord.count,
      dailyLimit: config.dailyLimit,
      monthlyCount: monthlyRecord.count,
      monthlyLimit: config.monthlyLimit,
    };
  } catch (error) {
    // FAIL CLOSED: if Prisma errors, make no billable call
    console.error('[placesUsage] Prisma error, failing closed:', error);
    return {
      allowed: false,
      dailyCount: 0,
      dailyLimit: config.dailyLimit,
      monthlyCount: 0,
      monthlyLimit: config.monthlyLimit,
      reason: 'usage_store_error',
    };
  }
}

function checkAndIncrementMemory(sku: SkuKey): UsageCheckResult {
  if (!memoryWarningLogged) {
    console.warn('[placesUsage] DATABASE_URL not configured; using in-memory usage guard (resets on restart/cold start)');
    memoryWarningLogged = true;
  }

  const config = SKU_CONFIG[sku];
  const { daily, monthly } = buildKeys(sku);

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const monthMs = 30 * dayMs;

  const dailyEntry = getMemory(daily) || { count: 0, expiresAt: now + dayMs };
  const monthlyEntry = getMemory(monthly) || { count: 0, expiresAt: now + monthMs };

  dailyEntry.count += 1;
  monthlyEntry.count += 1;

  setMemory(daily, dailyEntry.count, dayMs);
  setMemory(monthly, monthlyEntry.count, monthMs);

  return {
    allowed: dailyEntry.count <= config.dailyLimit && monthlyEntry.count <= config.monthlyLimit,
    dailyCount: dailyEntry.count,
    dailyLimit: config.dailyLimit,
    monthlyCount: monthlyEntry.count,
    monthlyLimit: config.monthlyLimit,
  };
}

/**
 * Check and increment usage for a billable SKU.
 * MUST be called BEFORE making the Google API call.
 * Returns { allowed: boolean, ...counts }. If allowed=false, do NOT call Google.
 * FAIL CLOSED: on any store error, returns allowed=false.
 */
export async function checkPlacesUsage(sku: SkuKey): Promise<UsageCheckResult> {
  const hasDb = !!process.env.DATABASE_URL;
  const result = hasDb
    ? await checkAndIncrementPrisma(sku)
    : checkAndIncrementMemory(sku);

  // Dev logging: one line per billable call with both counts
  if (process.env.NODE_ENV === 'development') {
    const status = result.allowed ? 'OK' : 'LIMITED';
    console.log(
      `[placesUsage] ${SKU_CONFIG[sku].label}: ${status} | daily ${result.dailyCount}/${result.dailyLimit} | monthly ${result.monthlyCount}/${result.monthlyLimit}${result.reason ? ` | ${result.reason}` : ''}`
    );
  }

  return result;
}

/**
 * Get current usage without incrementing (for admin dashboard / debugging)
 */
export async function getPlacesUsage(sku: SkuKey): Promise<UsageCheckResult> {
  const config = SKU_CONFIG[sku];
  const { daily, monthly } = buildKeys(sku);
  const hasDb = !!process.env.DATABASE_URL;

  if (hasDb) {
    const [dailyRec, monthlyRec] = await Promise.all([
      prisma.apiUsage.findUnique({ where: { key: daily } }),
      prisma.apiUsage.findUnique({ where: { key: monthly } }),
    ]);
    return {
      allowed: true, // not incrementing
      dailyCount: dailyRec?.count || 0,
      dailyLimit: config.dailyLimit,
      monthlyCount: monthlyRec?.count || 0,
      monthlyLimit: config.monthlyLimit,
    };
  } else {
    const dailyEntry = getMemory(daily);
    const monthlyEntry = getMemory(monthly);
    return {
      allowed: true,
      dailyCount: dailyEntry?.count || 0,
      dailyLimit: config.dailyLimit,
      monthlyCount: monthlyEntry?.count || 0,
      monthlyLimit: config.monthlyLimit,
    };
  }
}

/**
 * Reset all usage (admin / testing only)
 */
export async function resetPlacesUsage(): Promise<void> {
  if (process.env.DATABASE_URL) {
    await prisma.apiUsage.deleteMany();
  } else {
    memoryStore.clear();
  }
}

// ============================================================================
// Per-IP sliding-window rate limit for the public /api/places/* routes
// (abuse protection; independent of the usage guard, which caps Google billing)
// ============================================================================

type RouteName = 'autocomplete' | 'details' | 'enrich' | 'photo';

const IP_LIMITS: Record<RouteName, { max: number; windowMs: number }> = {
  autocomplete: { max: 30, windowMs: 60_000 },
  details: { max: 30, windowMs: 60_000 },
  enrich: { max: 10, windowMs: 60_000 },
  photo: { max: 60, windowMs: 60_000 },
};

const ipWindows = new Map<string, number[]>();

export function ipRateLimit(clientIp: string, route: RouteName): { allowed: boolean; resetTime: number } {
  const { max, windowMs } = IP_LIMITS[route];
  const now = Date.now();
  const key = `${route}:${clientIp}`;
  const windowStart = now - windowMs;

  let hits = ipWindows.get(key) || [];
  hits = hits.filter((t) => t > windowStart);

  // Opportunistic cleanup so the map does not grow unbounded
  if (ipWindows.size > 5000) {
    for (const [k, v] of ipWindows) {
      if (v.every((t) => t <= windowStart)) ipWindows.delete(k);
    }
  }

  if (hits.length >= max) {
    ipWindows.set(key, hits);
    return { allowed: false, resetTime: hits[0] + windowMs };
  }

  hits.push(now);
  ipWindows.set(key, hits);
  return { allowed: true, resetTime: now + windowMs };
}

/** Leftmost x-forwarded-for entry (set by the edge LB), else 'unknown' */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return 'unknown';
}