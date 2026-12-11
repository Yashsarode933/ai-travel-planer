'use client';

import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EnrichedPlace } from '@/lib/types';
import { PlacePhoto as PlacePhotoImg } from './PlacePhoto';
import { Star, Clock, DollarSign, Heart, ExternalLink, MapPin } from 'lucide-react';
import { useState } from 'react';

interface PlaceCardProps {
  place: EnrichedPlace;
  isFavorite?: boolean;
  onFavoriteToggle?: (isFavorite: boolean) => void;
}

export function PlaceCard({ place, isFavorite = false, onFavoriteToggle }: PlaceCardProps) {
  const [favState, setFavState] = useState(isFavorite);

  const toggleFavorite = () => {
    setFavState(!favState);
    onFavoriteToggle?.(!favState);
  };

  // Google's rating only counts when enrichment confirmed a real match —
  // never render a fabricated number.
  const hasRating =
    place.enrichmentStatus === 'ok' &&
    place.rating !== undefined &&
    (place.reviewCount ?? 0) > 0;

  return (
    <Card className="group hover:shadow-xl transition-all duration-300 border-border bg-card overflow-hidden">
      <div className="relative aspect-[4/3]">
        <PlacePhotoImg
          photos={place.photos}
          enrichmentStatus={place.enrichmentStatus}
          fallbackIcon={<MapPin className="h-8 w-8 text-muted-foreground" />}
          maxPhotos={1}
          showAttribution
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
              <span className="text-xs font-semibold text-foreground">{place.rating!.toFixed(1)}</span>
              <span className="text-xs text-muted-foreground">
                ({place.reviewCount!.toLocaleString('en', { notation: 'compact' })})
              </span>
            </div>
          </div>
        )}
      </div>

      <CardContent className="pt-4">
        <h3 className="text-lg font-semibold text-foreground leading-tight mb-2">{place.name}</h3>

        <Badge variant="outline" className="mb-3 text-xs font-medium">
          {place.category}
        </Badge>

        <p className="text-sm text-muted-foreground mb-4 line-clamp-3">{place.description}</p>

        <div className="flex flex-wrap gap-1.5 mb-4">
          {place.tags?.slice(0, 3).map((tag) => (
            <Badge key={tag} variant="secondary" className="text-xs">
              {tag}
            </Badge>
          ))}
        </div>

        <div className="flex items-center justify-between pt-4 mt-2 border-t border-border">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Clock className="h-4 w-4" />
            <span>{place.estimatedDurationMinutes} min</span>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <DollarSign className="h-4 w-4" />
            <span className="font-medium">${place.estimatedCost}</span>
          </div>
        </div>

        {place.enrichmentStatus !== 'ok' && (
          <p className="mt-2 text-xs text-muted-foreground italic">Rating unavailable</p>
        )}

        {/* Google display requirement: attribute the data source */}
        {place.enrichmentStatus === 'ok' && (
          <div className="mt-3 pt-3 border-t border-border text-[11px] text-muted-foreground flex items-center justify-between">
            <span>Ratings &amp; photos from Google</span>
            {place.googleMapsUri && (
              <a
                href={place.googleMapsUri}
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
