# AI Travel Planner

A full-stack web app that lets users input a destination, budget, and trip preferences, then generates a curated list of places to visit, restaurants to try, and a day-by-day itinerary.

## Features

- **User Authentication**: Email/password sign up/login with JWT session management
- **Destination Search**: Autocomplete powered by Google Places API
- **Budget Selection**: Choose from Budget, Mid-range, or Luxury tiers
- **AI-Generated Itineraries**: OpenAI GPT-4o or compatible models generate realistic travel plans
- **Places Enrichment**: Google Places API (New) enriches AI output with real photos, ratings, and coordinates — quota-safe with in-app usage guards
- **Interactive Map**: Visualizes all trip locations on a Google Map (lazy-loaded, singleton instance)
- **Trip Summary**: Displays destination, dates, budget, and estimated costs
- **Save & Share**: Save trips to database (optional) or browser storage, share with friends via link
- **Export**: Export itineraries as PDF

## Tech Stack

- **Frontend**: Next.js 16 (App Router), TypeScript, Tailwind CSS
- **UI Components**: shadcn/ui with Radix UI primitives
- **AI Integration**: OpenAI API (GPT-4o-mini), easily swappable with Groq/Gemini
- **Maps**: Google Maps JavaScript API + Places API
- **Database**: Prisma ORM with SQLite (local) or PostgreSQL (production)
- **Deployment**: Vercel-ready

## Getting Started

### Prerequisites

- Node.js 18+ 
- npm or yarn
- OpenAI API key (or compatible alternative)
- Google Maps API key

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd ai-travel-planer
```

2. Install dependencies:
```bash
npm install
```

3. Set up environment variables:
Create a `.env.local` file in the root directory with:

```bash
# Database (optional - trips saved to localStorage if not set)
DATABASE_URL="file:./dev.db"

# OpenAI API (or set OPENAI_MODEL to use different provider)
OPENAI_API_KEY="your-openai-api-key"

# Google Maps APIs
GOOGLE_MAPS_SERVER_API_KEY="your-server-api-key"
NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_API_KEY="your-browser-api-key"

# Optional: Override the AI model (defaults to gpt-4o-mini)
# OPENAI_MODEL="gpt-4o-mini"
# OPENAI_MODEL="llama-3.1-70b"  # for Groq
```

4. Initialize the database (optional):
```bash
npx prisma generate
npx prisma migrate dev --name init
```

5. (Optional) Set up authentication:
Create a `.env.local` file with these additional variables:

```bash
# Authentication
JWT_SECRET="your-jwt-secret-key"  # Generate with: openssl rand -base64 32

# Google OAuth (optional - for future implementation)
NEXTAUTH_SECRET="your-nextauth-secret"
GOOGLE_CLIENT_ID="your-google-client-id"
GOOGLE_CLIENT_SECRET="your-google-client-secret"
```

6. Run the development server:
```bash
npm run dev
```

7. Open [http://localhost:3000](http://localhost:3000) in your browser.

### API Keys Setup

#### OpenAI API Key
1. Go to [platform.openai.com](https://platform.openai.com)
2. Create an API key
3. Add it to `.env.local` as `OPENAI_API_KEY`

### API Keys Setup

#### OpenAI API Key
1. Go to [platform.openai.com](https://platform.openai.com)
2. Create an API key
3. Add it to `.env.local` as `OPENAI_API_KEY`

#### Google Maps API Keys (Two Keys Required)

**Server Key** (`GOOGLE_MAPS_SERVER_API_KEY`):
- Used ONLY by server route handlers (autocomplete, place details, text search, photo proxy)
- **Restrict by IP address** (your deployment IP) in Cloud Console
- Enable **Places API (New)** only

**Browser Key** (`NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_API_KEY`):
- Used ONLY to load the Maps JavaScript API for the interactive map
- **Restrict by HTTP referrer** (your domain)
- Enable **Maps JavaScript API** only

> **Never mix these keys.** The server key must never reach the browser; the browser key must never call Places API endpoints.

1. Go to [console.cloud.google.com](https://console.cloud.google.com)
2. Create a new project (or select existing)
3. Enable the following APIs:
   - Maps JavaScript API
   - Places API (New)  — **not** the legacy Places API
3. Create two API keys with the restrictions above
4. Add both keys to `.env.local`

### Switching AI Providers

The app supports both OpenAI and Groq APIs. Configure via `.env.local`:

#### Using Groq (Free Tier)
```bash
# Set provider to groq
AI_PROVIDER="groq"

# Use Groq API key (get from groq.com)
GROQ_API_KEY="gsk_..."

# Optional: Choose model (defaults to llama-3.1-70b-toolcall)
# OPENAI_MODEL="llama-3.1-70b-toolcall"
# OPENAI_MODEL="llama-3.1-8b-instant"
```

#### Using OpenAI
```bash
# Set provider to openai (default)
AI_PROVIDER="openai"

# Use OpenAI API key
OPENAI_API_KEY="sk-..."

# Optional: Choose model
OPENAI_MODEL="gpt-4o-mini"  # default
OPENAI_MODEL="gpt-4o"
OPENAI_MODEL="gpt-3.5-turbo"
```

## Project Structure

```
src/
├── app/
│   ├── page.tsx                      # Landing page with trip form
│   ├── dashboard/page.tsx            # User trips dashboard
│   ├── shared/[token]/page.tsx       # Public shared trip view
│   ├── trip/[id]/page.tsx            # Trip results page
│   ├── api/
│   │   ├── generate-trip/route.ts    # AI trip generation + initial enrichment
│   │   ├── enrich-places/route.ts    # Batch enrichment (deduped, capped, concurrent)
│   │   ├── places/
│   │   │   ├── autocomplete/route.ts # Destination autocomplete (Places API New)
│   │   │   ├── details/route.ts      # Place details + coords (closes session)
│   │   │   └── photo/route.ts        # Photo proxy (302 → signed Google URI)
│   │   ├── auth/route.ts             # User authentication (signup, login, verify)
│   │   └── trip/
│   │       ├── save/route.ts
│   │       ├── share/route.ts        # Share trip links
│   │       └── [id]/route.ts
│   └── layout.tsx
├── components/
│   ├── TripInputForm.tsx             # Main input form with multi-destination support
│   ├── BudgetSelector.tsx            # Budget tier selection with visual cards
│   ├── DestinationAutocomplete.tsx   # Server-backed autocomplete (session tokens)
│   ├── TripMap.tsx                   # Singleton Google Maps (one instance per page)
│   ├── PlaceCard.tsx                 # Individual place card (lazy photos, attribution)
│   ├── RestaurantCard.tsx            # Individual restaurant card (lazy photos, attribution)
│   ├── EnrichedCard.tsx              # IntersectionObserver wrapper for lazy enrichment
│   ├── ItineraryDay.tsx              # Day-by-day itinerary display
│   ├── LoadingState.tsx              # Loading animations and progress
│   ├── ExpenseSummary.tsx            # Cost breakdown summary
│   ├── TripSummary.tsx               # Trip summary card (multi-destination)
│   ├── UserProfile.tsx               # User profile display
│   ├── theme-provider.tsx            # Theme provider for dark/light mode
│   └── ui/                           # shadcn/ui component library
├── lib/
│   ├── openai.ts                     # AI generation logic (OpenAI & Groq)
│   ├── googlePlacesNew.ts            # Places API (New) client — server only
│   ├── enrichPlaces.ts               # Shared enrichment orchestration (dedupe, cap, merge)
│   ├── placesUsage.ts                # In-app usage guard (monthly + daily per SKU, FAIL CLOSED)
│   ├── schema.ts                     # Zod validation schemas
│   ├── types.ts                      # TypeScript types (EnrichedData, EnrichmentStatus)
│   ├── auth.ts                       # Authentication utilities
│   ├── prisma.ts                     # Prisma client singleton
│   ├── pdfExport.ts                  # PDF generation
│   └── utils.ts                      # Utility functions
├── hooks/
│   ├── useAuth.ts                    # Zustand auth state store
│   └── useLazyEnrichment.ts          # Per-visible-card lazy enrichment hook
├── stores/
│   └── auth.ts                       # Zustand auth state store
└── generated/
    └── prisma/                       # Prisma client (generated)
```

## UI Design

The application features a modern, professional UI with:

- **Clean, minimal design**: Uses Tailwind CSS with a light/dark theme system
- **Consistent component styling**: All cards, buttons, and inputs follow a unified design language
- **Gradient backgrounds**: Hero sections use subtle gradients for visual appeal
- **Enhanced cards**: With improved shadow, hover effects, and visual hierarchy
- **Responsive layout**: Adapts to different screen sizes with proper grid systems
- **Professional forms**: Well-organized input forms with proper spacing and icons
- **Interactive elements**: Map with legend, tabbed navigation, and smooth transitions

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/generate-trip` | POST | Generate a trip plan |
| `/api/enrich-places` | POST | Enrich places with Google Places API (New) data |
| `/api/places/autocomplete` | POST | Destination autocomplete (Places API New) |
| `/api/places/details` | POST | Get destination coordinates (closes autocomplete session) |
| `/api/places/photo` | GET | Photo proxy (302 → signed Google URI) |
| `/api/auth` | POST | User signup/login |
| `/api/auth/verify` | PUT | Verify JWT token |
| `/api/trip/save` | POST | Save a trip to database |
| `/api/trip/[id]` | GET | Fetch a saved trip |
| `/api/trip/share` | POST | Generate shareable link for a trip |
| `/api/trip/shared/[token]` | GET | Fetch a public shared trip |

## Database Schema

The Prisma schema defines:
- `Trip` - Main trip entity with destination(s), budget, dates
- `Place` - Places to visit with **stored** Google Place ID + confirmed coords; ratings/photos re-fetched live
- `Restaurant` - Restaurants with cuisine type, price range, **stored** Google Place ID + confirmed coords
- `Itinerary` - Day-by-day schedule
- `ApiUsage` - In-app usage guard counters (monthly + daily per SKU)

> See [docs/places-usage.md](docs/places-usage.md) for the full billable-call map, SKU-to-field-mask mapping, and persistence rules.

## Deployment

1. Push to Vercel or your preferred platform
2. Set environment variables in the dashboard
3. Ensure DATABASE_URL is set for production (PostgreSQL recommended)

## License

MIT

## Acknowledgments

- Groq for the AI text generation API
- OpenAI for AI generation compatibility
- Google Maps for location services
- shadcn/ui for beautiful components
- Radix UI for accessible primitives
- Tailwind CSS for styling
