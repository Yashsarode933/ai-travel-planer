export type BudgetTier = 'budget' | 'mid-range' | 'luxury';

export type MealType = 'breakfast' | 'lunch' | 'dinner';

export type PriceRange = '$' | '$$' | '$$$' | '$$$$';

export interface AIPlace {
  id: string;
  name: string;
  category: string;
  description: string;
  estimatedCost: number;
  estimatedDurationMinutes: number;
  tags: string[];
}

export interface AIRestaurant {
  id: string;
  name: string;
  cuisine: string;
  priceRange: PriceRange;
  description: string;
  mealType: MealType;
}

export interface AIItineraryItem {
  type: 'place' | 'restaurant';
  refId: string;
  notes: string;
}

export interface AIItineraryDay {
  day: number;
  morning: AIItineraryItem;
  afternoon: AIItineraryItem;
  evening: AIItineraryItem;
}

export interface AITripResponse {
  destination: string; // Primary destination (backward compatible)
  destinations?: string[]; // Array of destinations for multi-destination trips
  currency: string;
  budgetTier: BudgetTier;
  totalEstimatedCost: number;
  places: AIPlace[];
  restaurants: AIRestaurant[];
  itinerary: AIItineraryDay[];
  days?: number;
  interests?: string[];
  travelDates?: string;
  notes?: string | null;
}

// Enrichment status from Google Places API (New)
export type EnrichmentStatus = 'ok' | 'not_found' | 'limited' | 'skipped' | 'error';

export interface PlacePhoto {
  name: string; // e.g. "places/ChIJ.../photos/AUacShh..."
  widthPx: number;
  heightPx: number;
  authorAttributions?: PhotoAttribution[];
}

export interface PhotoAttribution {
  displayName: string;
  uri: string;
}

export interface EnrichResult {
  id: string;
  status: EnrichmentStatus;
  googlePlaceId?: string;
  rating?: number;
  userRatingCount?: number;
  priceLevel?: number;
  googleMapsUri?: string;
  lat?: number;
  lng?: number;
  photos?: PlacePhoto[];
  error?: string;
}

/**
 * Google-provided enrichment data attached to an AI place/restaurant.
 * Never fabricated: when enrichmentStatus !== 'ok', rating/photos/coords are
 * all absent and the UI must show a placeholder, not a fallback value.
 */
export interface EnrichedData {
  enrichmentStatus: EnrichmentStatus;
  googlePlaceId?: string;
  rating?: number;
  reviewCount?: number;
  priceLevel?: number; // 0-4 from Google's priceLevel
  googleMapsUri?: string;
  photos?: PlacePhoto[];
  /** 0,0 until Google confirms a real match — never guessed coordinates */
  lat: number;
  lng: number;
  error?: string;
}

export interface EnrichedPlace extends AIPlace, EnrichedData {}

export interface EnrichedRestaurant extends AIRestaurant, EnrichedData {}

export interface TripSummary {
  id: string;
  destination: string;
  budgetTier: BudgetTier;
  days: number;
  interests: string | null;
  travelDates: string | null;
  currency: string;
  totalEstimatedCost: number;
  createdAt: Date;
}

export interface TripWithDetails {
  id: string;
  destination: string;
  destinations?: string[]; // For multi-destination trips
  budgetTier: BudgetTier;
  days: number;
  interests: string | null;
  travelDates: string | null;
  currency: string;
  totalEstimatedCost: number;
  notes?: string | null;
  places: EnrichedPlace[];
  restaurants: EnrichedRestaurant[];
  itinerary: AIItineraryDay[];
}

export interface GenerateTripInput {
  destinations: string[]; // Array of destinations for multi-destination trips
  budgetTier: BudgetTier;
  days: number;
  interests: string[];
  travelDates?: string;
}

// Interest tags for selection
export const INTEREST_TAGS = [
  'Food',
  'History',
  'Nature',
  'Nightlife',
  'Shopping',
  'Adventure',
  'Art',
  'Culture',
  'Religion',
  'Science',
  'Family',
  'Romance',
  'Wellness',
  'Sports',
] as const;

export type InterestTag = (typeof INTEREST_TAGS)[number];

// Currency lookup by country code
export const CURRENCY_LOOKUP: Record<string, string> = {
  US: 'USD',
  UK: 'GBP',
  IN: 'INR',
  EU: 'EUR',
  JP: 'JPY',
  CN: 'CNY',
  AU: 'AUD',
  CA: 'CAD',
  MX: 'MXN',
  BR: 'BRL',
  FR: 'EUR',
  DE: 'EUR',
  IT: 'EUR',
  ES: 'EUR',
  KR: 'KRW',
  SG: 'SGD',
  TH: 'THB',
  ID: 'IDR',
  PH: 'PHP',
  VN: 'VND',
  MY: 'MYR',
  AR: 'ARS',
  ZA: 'ZAR',
  RU: 'RUB',
  TR: 'TRY',
  IL: 'ILS',
  AE: 'AED',
  SA: 'SAR',
  NG: 'NGN',
  KE: 'KES',
  EG: 'EGP',
};