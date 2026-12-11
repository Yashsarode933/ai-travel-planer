'use client';

import Image from 'next/image';
import { useState, useEffect, useRef } from 'react';
import { MapPin, Image as ImageIcon } from 'lucide-react';
import type { PlacePhoto, PhotoAttribution, EnrichmentStatus } from '@/lib/types';

interface PlacePhotoProps {
  photos?: Array<{
    name: string;
    widthPx: number;
    heightPx: number;
    authorAttributions?: Array<{
      displayName: string;
      uri: string;
    }>;
  }>;
  enrichmentStatus?: 'ok' | 'not_found' | 'limited' | 'skipped' | 'error';
  fallbackIcon?: React.ReactNode;
  className?: string;
  showAttribution?: boolean;
  maxPhotos?: number; // 1 for cards, more for detail view
}

export function PlacePhoto({
  photos,
  enrichmentStatus,
  fallbackIcon,
  className = '',
  showAttribution = false,
  maxPhotos = 1,
}: PlacePhotoProps) {
  const [visible, setVisible] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  // IntersectionObserver for lazy loading
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '100px' }
    );

    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  if (!photos || photos.length === 0 || enrichmentStatus !== 'ok') {
    return (
      <div
        ref={ref}
        className={`relative aspect-[4/3] overflow-hidden bg-gradient-to-br from-muted to-accent/50 flex items-center justify-center ${className}`}
      >
        {fallbackIcon || <MapPin className="h-8 w-8 text-muted-foreground" />}
        {enrichmentStatus === 'limited' && (
          <div className="absolute bottom-2 left-2 right-2 text-center">
            <span className="text-xs text-muted-foreground bg-black/50 px-2 py-1 rounded">
              Photos temporarily unavailable
            </span>
          </div>
        )}
        {enrichmentStatus === 'not_found' && (
          <div className="absolute bottom-2 left-2 right-2 text-center">
            <span className="text-xs text-muted-foreground bg-black/50 px-2 py-1 rounded">
              No Google photos for this place
            </span>
          </div>
        )}
      </div>
    );
  }

  const displayPhotos = photos.slice(0, maxPhotos);
  const currentPhoto = displayPhotos[currentIndex];

  return (
    <div
      ref={ref}
      className={`relative aspect-[4/3] overflow-hidden ${className}`}
    >
      {visible && currentPhoto ? (
        <>
          <Image
            src={`/api/places/photo?name=${encodeURIComponent(currentPhoto.name)}&w=800`}
            alt=""
            fill
            sizes="(max-width: 768px) 100vw, 400px"
            className="object-cover transition-transform duration-300 hover:scale-105"
            placeholder="blur"
            loading="lazy"
          />
          {displayPhotos.length > 1 && (
            <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1">
              {displayPhotos.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setCurrentIndex(i)}
                  className={`w-2 h-2 rounded-full transition-colors ${
                    i === currentIndex ? 'bg-white' : 'bg-white/50'
                  }`}
                  aria-label={`View photo ${i + 1}`}
                />
              ))}
            </div>
          )}
          {showAttribution && currentPhoto.authorAttributions?.length && (
            <div className="absolute bottom-2 left-2 right-2">
              <div className="bg-black/60 text-white text-xs px-2 py-1 rounded flex flex-wrap gap-2">
                {currentPhoto.authorAttributions.map((attr, i) => (
                  <a
                    key={i}
                    href={attr.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-amber-200"
                  >
                    {attr.displayName}
                  </a>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-muted to-accent/50">
          <ImageIcon className="h-8 w-8 text-muted-foreground" />
        </div>
      )}
    </div>
  );
}

// Small attribution component for cards
export function PhotoAttributionList({ attributions }: { attributions?: PhotoAttribution[] }) {
  if (!attributions?.length) return null;

  return (
    <div className="absolute bottom-1 left-1 right-1">
      <div className="bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded truncate">
        {attributions.map((a, i) => (
          <a
            key={i}
            href={a.uri}
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-amber-200"
          >
            {a.displayName}
          </a>
        ))}
      </div>
    </div>
  );
}