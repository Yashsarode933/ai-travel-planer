jest.mock('@/lib/prisma', () => ({
  prisma: { apiUsage: { upsert: jest.fn(), findUnique: jest.fn(), deleteMany: jest.fn() } },
}));

import { checkPlacesUsage, SKU_CONFIG, SkuKey, resetPlacesUsage } from '../lib/placesUsage';

describe('Places Usage Guard (lib/placesUsage.ts)', () => {
  beforeEach(async () => {
    await resetPlacesUsage();
    delete process.env.DATABASE_URL;
  });

  it('exposes the required 5 SKU keys', () => {
    const keys: SkuKey[] = [
      'autocomplete_requests',
      'place_details_essentials',
      'text_search_enterprise',
      'place_details_enterprise',
      'photo_media',
    ];
    keys.forEach((key) => {
      expect(SKU_CONFIG[key]).toBeDefined();
      expect(SKU_CONFIG[key].monthlyLimit).toBeGreaterThan(0);
      expect(SKU_CONFIG[key].dailyLimit).toBeGreaterThan(0);
    });
  });

  it('allows calls up to the limit and then denies (fails closed)', async () => {
    // Process-level in-memory guard test
    const sku: SkuKey = 'text_search_enterprise';
    const limit = SKU_CONFIG[sku].dailyLimit;

    for (let i = 0; i < limit; i++) {
      const res = await checkPlacesUsage(sku);
      expect(res.allowed).toBe(true);
    }

    const over = await checkPlacesUsage(sku);
    expect(over.allowed).toBe(false);
  });
});
