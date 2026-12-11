import { z } from 'zod';

export const BudgetTierSchema = z.enum(['budget', 'mid-range', 'luxury']);

export const PriceRangeSchema = z.enum(['$', '$$', '$$$', '$$$$']);

export const MealTypeSchema = z.enum(['breakfast', 'lunch', 'dinner']);

export const AIPlaceSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  description: z.string(),
  estimatedCost: z.number().nonnegative(),
  estimatedDurationMinutes: z.number().int().positive(),
  tags: z.array(z.string()),
});

export const AIRestaurantSchema = z.object({
  id: z.string(),
  name: z.string(),
  cuisine: z.string(),
  priceRange: PriceRangeSchema,
  description: z.string(),
  mealType: MealTypeSchema,
});

export const AIItineraryItemSchema = z.object({
  type: z.enum(['place', 'restaurant']),
  refId: z.string(),
  notes: z.string(),
});

export const AIItineraryDaySchema = z.object({
  day: z.number().int().positive(),
  morning: AIItineraryItemSchema,
  afternoon: AIItineraryItemSchema,
  evening: AIItineraryItemSchema,
});

export const AITripResponseSchema = z.object({
  destination: z.string(),
  destinations: z.array(z.string()).optional(),
  currency: z.string(),
  budgetTier: BudgetTierSchema,
  totalEstimatedCost: z.number().nonnegative(),
  places: z.array(AIPlaceSchema),
  restaurants: z.array(AIRestaurantSchema),
  itinerary: z.array(AIItineraryDaySchema),
});

// Input schema for trip generation
export const GenerateTripInputSchema = z.object({
  destinations: z.array(z.string()).min(1, 'At least one destination is required'),
  budgetTier: BudgetTierSchema,
  days: z.number().int().min(1).max(14),
  interests: z.array(z.string()).optional(),
  travelDates: z.string().optional(),
});

// Enrichment schemas
export const EnrichmentStatusSchema = z.enum(['ok', 'not_found', 'limited', 'skipped', 'error']);

export const PhotoAttributionSchema = z.object({
  displayName: z.string(),
  uri: z.string().url(),
});

export const PlacePhotoSchema = z.object({
  name: z.string(),
  widthPx: z.number().int().positive(),
  heightPx: z.number().int().positive(),
  authorAttributions: z.array(PhotoAttributionSchema).optional(),
});

export const EnrichedPlaceResponseSchema = z.object({
  id: z.string(),
  status: EnrichmentStatusSchema,
  googlePlaceId: z.string().optional(),
  rating: z.number().optional(),
  userRatingCount: z.number().optional(),
  priceLevel: z.number().optional(),
  googleMapsUri: z.string().url().optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  photos: z.array(PlacePhotoSchema).optional(),
  error: z.string().optional(),
});

export const EnrichPlacesInputSchema = z.object({
  destination: z.object({
    name: z.string().min(1),
    // Absent/0 = not geocoded; search runs without a location bias
    lat: z.number().optional(),
    lng: z.number().optional(),
  }),
  places: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      kind: z.literal('place'),
      googlePlaceId: z.string().optional(),
    })
  ).optional(),
  restaurants: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      kind: z.literal('restaurant'),
      googlePlaceId: z.string().optional(),
    })
  ).optional(),
});