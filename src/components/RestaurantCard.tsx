'use client';

import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EnrichedRestaurant } from '@/lib/types';
import { PlacePhoto } from './PlacePhoto';
import { Star, MapPin, Heart, ExternalLink, Utensils } from 'lucide-react';
import { useState } from 'react';

interface RestaurantCardProps {
  restaurant: EnrichedRestaurant;
  isFavorite?: boolean;
  onFavoriteToggle?: (isFavorite: boolean) => void;
}

const mealTypeLabels: Record<string, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
};

// Google priceLevel 0-4 -> display
const priceLevelDisplay: Record<number, string> = {
  1: '$',
  2: '$$',
  3: '$$$',
  4: '$$$$',
};

export function RestaurantCard({ restaurant, isFavorite = false, onFavoriteToggle }: RestaurantCardProps) {
  const [favState, setFavState] = useState(isFavorite);

  const toggleFavorite = () => {
    setFavState(!favState);
    onFavoriteToggle?.(!favState);
  };

  const hasRating =
    restaurant.enrichmentStatus === 'ok' &&
    restaurant.rating !== undefined &&
    (restaurant.reviewCount ?? 0) > 0;

  return (
    <Card className="group hover:shadow-xl transition-all duration-300 border-border bg-card overflow-hidden">
      <div className="relative aspect-[4/3]">
        <PlacePhoto
          photos={restaurant.photos}
          enrichmentStatus={restaurant.enrichmentStatus}
          fallbackIcon={<Utensils className="h-8 w-8 text-muted-foreground" />}
          maxPhotos={1}
        />

        <Button
          onClick={toggleFavorite}
          size="icon"
          className="absolute top-3 left-3 w-8 h-8 rounded-full bg-white/90 dark:bg-slate-900/90 hover:bg-white dark:hover:bg-slate-900 shadow-sm"
          aria-label={favState ? "Remove from favorites" : "Add to favorites"}
        >
          <Heart className={`h-4 w-4 ${favState ? 'fill-red-500 text-red-500' : 'text-muted-foreground'}`} />
        </Button>

        {hasRating && (
          <div className="absolute top-3 right-3">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-white/90 dark:bg-slate-900/90 rounded-full shadow-sm backdrop-blur-sm">
              <Star className="h-3 w-3 fill-current text-amber-500" />
              <span className="text-xs font-semibold text-foreground">{restaurant.rating!.toFixed(1)}</span>
              <span className="text-xs text-muted-foreground">({restaurant.reviewCount})</span>
            </div>
          </div>
        )}
      </div>

      <CardContent className="pt-4">
        <h3 className="text-lg font-semibold text-foreground leading-tight mb-2">{restaurant.name}</h3>

        <div className="flex flex-wrap gap-1.5 mb-3">
          <Badge variant="outline" className="text-xs font-medium">{restaurant.cuisine}</Badge>
          <Badge variant="outline" className="text-xs font-medium">{mealTypeLabels[restaurant.mealType]}</Badge>
          {/* Prefer Google's real price level when available; AI estimate otherwise */}
          {restaurant.enrichmentStatus === 'ok' && restaurant.priceLevel ? (
            <Badge variant="outline" className="text-xs font-medium">{priceLevelDisplay[restaurant.priceLevel]}</Badge>
          ) : (
            <Badge variant="outline" className="text-xs font-medium">{restaurant.priceRange}</Badge>
          )}
        </div>

        <p className="text-sm text-muted-foreground mb-4 line-clamp-3">{restaurant.description}</p>

        {restaurant.enrichmentStatus !== 'ok' && (
          <p className="text-xs text-muted-foreground italic">Rating unavailable</p>
        )}

        {/* Google attribution & link */}
        {(restaurant.googleMapsUri || restaurant.enrichmentStatus === 'ok') && (
          <div className="mt-3 pt-3 border-t border-border text-[11px] text-muted-foreground flex items-center justify-between">
            <span>Ratings &amp; photos from Google</span>
            {restaurant.googleMapsUri && (
              <a
                href={restaurant.googleMapsUri}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 hover:text-primary transition-colors"
              >
                <ExternalLink className="h-3 w-3" />
                View on Maps
              </a>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
