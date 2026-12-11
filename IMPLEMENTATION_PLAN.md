# Implementation Plan: Roadmap Features for AI Travel Planner

## Overview
This document outlines the detailed implementation plan for adding the roadmap features to the existing AI Travel Planner project. The project is a Next.js 16 application with Prisma ORM, SQLite (with Redis fallback), and OpenAI/Groq AI integration.

## Current State Assessment

### Existing Architecture
- **Frontend**: Next.js 16 with React 19, Tailwind CSS v4, shadcn-ui components
- **Backend**: Next.js API routes, Prisma ORM with SQLite adapter
- **AI**: OpenAI/Groq integration for trip plan generation
- **Authentication**: next-auth with JWT tokens
- **Storage**: localStorage fallback when database not configured
- **Key Models**: Trip, User, Place, Restaurant, Itinerary, Favorite, UserActivity

### Roadmap Features to Implement
1. Multi-destination trips
2. Flight/hotel integration, weather, events, traffic
3. Voice/AR/offline/mobile
4. Calendar export (iCal/Google), packing lists, embeddable maps
5. i18n, currency conversion, cultural tips
6. Booking.com/OpenTable/Skyscanner/Uber/Weather APIs
7. White-label, carbon footprint, social/blogging
8. Admin dashboard, plugin architecture, webhooks
9. Redis caching, CDN, Sentry, rate limiting upgrade

---

## Phase 1: Multi-Destination Trips

### Problem
Current implementation supports single-destination trips only. The `Trip` model has a `destination String` field, and the AI generates plans for one location.

### Changes Required

#### 1. Database Schema (`prisma/schema.prisma`)
- Add `multiDestination` Boolean field to `Trip` model
- Add `destinations` String[] field to store multiple destinations
- Add `routePreferences` String field (driving, public_transit, walking)
- Modify `Trip` relation to handle multiple places per destination

```prisma
model Trip {
  id            String   @id @default(cuid())
  destinations  String[] // Array of destination names
  budgetTier    BudgetTier
  days          Int
  interests     String?
  travelDates   String?
  currency      String
  totalEstimatedCost Float
  shareToken    String? @unique
  isPublic      Boolean @default(false)
  notes         String?  // User's personal notes for this trip
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
  userId        String?
  user          User?    @relation(fields: [userId], references: [id], onDelete: SetNull)
  
  // Multi-destination support
  route         Route[]  // Optional route legs between destinations
  
  places        Place[]
  restaurants   Restaurant[]
  itinerary     Itinerary[]
}
```

#### 2. AI Prompt Update (`src/lib/openai.ts`)
- Update `buildUserPrompt` to handle multiple destinations
- Add system prompt instructions for multi-destination routing

#### 3. API Route Updates (`src/app/api/generate-trip/route.ts`)
- Accept `destinations` array in input
- Pass to AI generation
- Handle routing between destinations

#### 4. Frontend Updates (`src/components/TripInputForm.tsx`)
- Add multi-destination input field
- Allow adding/removing destinations
- Update `TripPreview` type to support multiple destinations

#### 5. Trip Page Updates (`src/app/trip/[id]/page.tsx`)
- Display route/overview between destinations
- Update itinerary to span multiple days/destinations

### Testing
- Update existing trip tests to cover multi-destination scenarios
- Add new tests for multi-destination trip generation

---

## Phase 2: Flight/Hotel Integration & External APIs

### Problem
No external service integrations exist. Need to add flight, hotel, and other API integrations.

### Changes Required

#### 1. API Client Layer (`src/lib/externalServices.ts`)
Create a unified external services module:

```typescript
// Flight integration (Skyscanner-style)
export async function searchFlights(origin: string, destination: string, 
                                  departureDate: string, returnDate?: string) {
  // Implementation
}

// Hotel integration (Booking.com-style)  
export async function searchHotels(destination: string, checkIn: string, 
                                  checkOut: string, guests: number) {
  // Implementation
}

// Weather API
export async function getWeatherForecast(location: { lat: number; lng: number }, 
                                       days: number) {
  // Implementation
}

// Events API
export async function getEvents(destination: string, dateRange: { start: string; end: string }) {
  // Implementation
}

// Traffic API
export async function getTrafficInfo(origin: string, destination: string) {
  // Implementation
}
```

#### 2. New API Routes
- `src/app/api/flights/route.ts` - Flight search
- `src/app/api/hotels/route.ts` - Hotel search  
- `src/app/api/weather/route.ts` - Weather forecast
- `src/app/api/events/route.ts` - Events listing

#### 3. Schema Updates (`src/lib/schema.ts`)
- Add validation schemas for each external API response
- Add types for flight/hotel search results

#### 4. Frontend Components
- Flight search component
- Hotel search component
- Weather widget
- Events calendar

### API Keys Required
- Skyscanner/Google Flights API
- Booking.com/Expedia Hotel API
- OpenWeatherMap or WeatherAPI.com
- Eventbrite/Meetup API
- Google Maps Traffic API

---

## Phase 3: Calendar Export & Productivity Features

### Problem
No export functionality exists beyond PDF. Need iCal/Google Calendar export, packing lists.

### Changes Required

#### 1. PDF Export Enhancement (`src/lib/pdfExport.ts`)
- Add iCal export functionality
- Add Google Calendar API integration
- Add packing list generation

#### 2. New Export Types
- `src/lib/icalExport.ts` - iCal/ICS format generator
- `src/lib/packingList.ts` - Packing list generator

#### 3. API Routes
- `src/app/api/export/ical/route.ts` - Generate iCal file
- `src/app/api/export/google/route.ts` - Google Calendar integration
- `src/app/api/export/packing/route.ts` - Generate packing list

#### 4. Frontend Integration
- Add export buttons to TripPage
- Add modal for export format selection
- Add Google Calendar OAuth flow

#### 5. iCal Format Example
```
BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//AI Travel Planner//EN
BEGIN:VEVENT
UID:trip-123@example.com
DTSTAMP:20240101T120000
DTSTART:20240615T090000
DTEND:20240615T170000
SUMMARY:Visit Eiffel Tower
DESCRIPTION:Trip to Paris
LOCATION:Champ de Mars, 5 Avenue Anatole France, 75007 Paris
END:VEVENT
END:VCALENDAR
```

---

## Phase 4: i18n, Currency & Cultural Tips

### Problem
Hardcoded currency lookup and English-only content.

### Changes Required

#### 1. i18n Setup (`next-intl` or similar)
- Install and configure next-i18next
- Create locale directories: `public/locales/{en,es,fr,de,zh,ar}/`
- Update `next.config.ts` with i18n configuration

#### 2. Currency Conversion
- Enhance `src/lib/types.ts` `CURRENCY_LOOKUP` 
- Add real-time currency conversion via API (Frankfurter or similar)
- Add currency format helpers

#### 3. Cultural Tips Layer
- Create `src/lib/culturalTips.ts` with culture-specific advice
- Integrate with interests selection
- Language phrase helper

#### 4. UI Updates
- Language selector in header
- Currency display format per trip
- Cultural tip cards in trip overview

---

## Phase 5: Admin Dashboard & Plugin Architecture

### Problem
No admin functionality. Need dashboard for trip management, plugins.

### Changes Required

#### 1. Admin Dashboard (`src/app/admin/`)
- Route: `/admin`
- Trip management interface
- User statistics
- System settings

#### 2. Plugin System
- Create `src/plugins/` directory structure
- Plugin interface/base class
- Auto-discovery mechanism
- Example plugins: weather, packing, maps

#### 3. Webhook System
- `src/app/api/webhooks/route.ts` - Receive webhooks
- Event types: trip.created, trip.updated, booking.confirmed
- Signature verification for security

#### 4. Redis Caching Layer
- Configure Redis for production
- Cache trip data, AI responses, API calls
- Update rate limiter to use Redis

#### 5. Sentry Error Tracking
- Install `@sentry/nextjs`
- Configure DSN and environment
- Add breadcrumbs and hints

---

## Phase 6: White-Label & Branding

### Problem
No white-label capabilities.

### Changes Required

#### 1. Configuration Model
- Add `brandName`, `primaryColor`, `logoUrl` to database config
- Environment variables for branding overrides

#### 2. Theming
- Replace hardcoded Tailwind colors with theme tokens
- Add dark mode enhancements
- Custom CSS variables support

#### 3. Removing Branding
- Make logos/watermarks configurable
- Add "Powered by AI Travel Planner" toggle for enterprise

---

## Phase 7: Social & Blogging Features

### Problem
No social sharing or blogging.

### Changes Required

#### 1. Sharing Enhancements
- Add Twitter/X thread generation
- Add Facebook/LinkedIn share metadata
- Add trip blog post generation via AI

#### 2. Social Features
- Like/comment on shared trips
- Follow other users
- Trip discovery feed

#### 3. Blog Integration
- AI-generated trip blog posts
- SEO metadata per trip
- Export to Medium or personal blog

---

## Implementation Roadmap Timeline

### Sprint 1: Foundation (2 weeks)
- Multi-destination schema changes
- AI prompt updates
- Basic multi-destination UI
- Redis configuration
- Sentry setup

### Sprint 2: External APIs (3 weeks)
- Flight search integration
- Hotel search integration  
- Weather API
- Events API
- API key management

### Sprint 3: Productivity & Export (2 weeks)
- iCal export
- Google Calendar integration
- Packing list generation
- Calendar UI components

### Sprint 4: i18n & i18n (2 weeks)
- next-i18next setup
- Multi-language UI
- Currency conversion
- Cultural tips

### Sprint 5: Admin & Plugins (3 weeks)
- Admin dashboard
- Plugin system skeleton
- Webhook infrastructure
- Redis caching optimization

### Sprint 6: White-Label & Social (2 weeks)
- Branding configuration
- Social sharing features
- Blog integration

### Sprint 7: Polish & QA (2 weeks)
- Testing all new features
- Performance optimization
- Bug fixes
- Documentation

---

## Risk Assessment

### High Risk
- **AI prompt changes**: Multi-destination routing may reduce AI output quality. Mitigation: thorough testing with various destination combinations.
- **External API integrations**: Rate limits, cost, reliability. Mitigation: implement caching, fallback strategies, usage monitoring.
- **Database migrations**: SQLite to production database changes. Mitigation: careful migration scripts, data backup.

### Medium Risk
- **i18n implementation**: May break existing UI. Mitigation: incremental rollout, feature flags.
- **Redis setup**: Production configuration issues. Mitigation: graceful fallback to in-memory limiter.

### Low Risk
- **White-label changes**: Mostly configuration-driven.
- **Social features**: Can be launched gradually.

---

## Success Metrics

1. **Multi-destination**: Support 2-7 destinations per trip, AI generates coherent routes
2. **API Integrations**: 80%+ success rate on external API calls, cached responses for cost control
3. **i18n**: Support 8+ languages, currency conversion accuracy >95%
4. **Export**: iCal/Google Calendar export works for 95% of trip types
5. **Admin**: Dashboard loads in <2s, webhooks deliver >99% of events
6. **Performance**: Redis caching reduces API calls by 60%, page load times improve 40%

---

## Getting Started Checklist

- [ ] Review and merge schema changes
- [ ] Update AI system prompt for multi-destination
- [ ] Add multi-destination UI components
- [ ] Configure Redis for rate limiting
- [ ] Set up Sentry error tracking
- [ ] Install next-i18next and configure locales
- [ ] Create API key storage mechanism (env vars or secret manager)
- [ ] Write implementation scripts for each phase
- [ ] Set up feature flags for gradual rollout