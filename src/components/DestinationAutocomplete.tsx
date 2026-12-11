'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { Input } from '@/components/ui/input';
import { Loader2, MapPin, X } from 'lucide-react';

interface AutocompletePrediction {
  placeId: string;
  mainText: string;
  secondaryText: string;
  fullText: string;
}

interface DestinationAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  onGeocode: (lat: number, lng: number) => void;
  placeholder?: string;
  className?: string;
}

export function DestinationAutocomplete({
  value,
  onChange,
  onGeocode,
  placeholder = "Start typing your destination...",
  className
}: DestinationAutocompleteProps) {
  const [predictions, setPredictions] = useState<AutocompletePrediction[]>([]);
  const [showPredictions, setShowPredictions] = useState(false);
  const [loading, setLoading] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  // One session token per search session: used by every autocomplete call
  // and exactly ONE details call, then discarded (new token after select/clear).
  const [sessionToken, setSessionToken] = useState(() => crypto.randomUUID());
  const [searchAborted, setSearchAborted] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  const fetchPredictions = useCallback(async (input: string) => {
    // Cancel previous request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    if (!input.trim() || input.length < 3) {
      setPredictions([]);
      return;
    }

    setLoading(true);
    setSearchAborted(false);

    try {
      const response = await fetch('/api/places/autocomplete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input, sessionToken }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        if (response.status === 429) {
          setSearchAborted(true);
        }
        setPredictions([]);
        return;
      }

      const data = await response.json();
      if (!abortControllerRef.current?.signal.aborted) {
        setPredictions(data.suggestions || []);
      }
    } catch (error) {
      if (error instanceof Error && error.name !== 'AbortError') {
        console.error('[DestinationAutocomplete] fetch error:', error);
      }
      setPredictions([]);
    } finally {
      if (!abortControllerRef.current?.signal.aborted) {
        setLoading(false);
      }
    }
  }, [sessionToken]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value;
    onChange(newValue);

    // Debounce API calls
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      fetchPredictions(newValue);
    }, 300);
  };

  const handleSelect = async (prediction: AutocompletePrediction) => {
    onChange(prediction.fullText);
    setShowPredictions(false);
    setPredictions([]);
    setFocusedIndex(-1);

    // Call details endpoint to get coordinates; closes the session (one billable call)
    try {
      const response = await fetch('/api/places/details', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ placeId: prediction.placeId, sessionToken, name: prediction.mainText }),
      });

      if (response.ok) {
        const details = await response.json();
        onGeocode(details.lat, details.lng);
      }
    } catch (error) {
      console.error('[DestinationAutocomplete] details error:', error);
    }

    // Discard the session token; new one for the next search
    setSessionToken(crypto.randomUUID());
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setShowPredictions(false);
      setPredictions([]);
      setFocusedIndex(-1);
    }
    if (e.key === 'ArrowDown' && predictions.length > 0) {
      e.preventDefault();
      setFocusedIndex(prev => Math.min(prev + 1, predictions.length - 1));
    }
    if (e.key === 'ArrowUp' && predictions.length > 0) {
      e.preventDefault();
      setFocusedIndex(prev => Math.max(prev - 1, 0));
    }
    if (e.key === 'Enter' && focusedIndex >= 0) {
      e.preventDefault();
      handleSelect(predictions[focusedIndex]);
    }
  };

  const clearInput = () => {
    onChange('');
    setPredictions([]);
    setShowPredictions(false);
    setFocusedIndex(-1);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    if (abortControllerRef.current) abortControllerRef.current.abort();
    // New session token when the field is cleared
    setSessionToken(crypto.randomUUID());
    inputRef.current?.focus();
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, []);

  return (
    <div className="space-y-2">
      <label htmlFor="destination" className="text-sm font-medium text-foreground">
        Destination
      </label>
      <div className="relative">
        <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
        <Input
          id="destination"
          ref={inputRef}
          placeholder={placeholder}
          value={value}
          onChange={handleInputChange}
          onFocus={() => setShowPredictions(predictions.length > 0)}
          onBlur={() => setTimeout(() => setShowPredictions(false), 200)}
          onKeyDown={handleKeyDown}
          className={`pl-10 pr-10 ${className || ''}`}
          autoComplete="off"
        />
        {value && (
          <button
            type="button"
            onClick={clearInput}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700"
            aria-label="Clear destination"
          >
            <X className="h-4 w-4 text-muted-foreground" />
          </button>
        )}
        {loading && (
          <Loader2 className="absolute right-10 top-1/2 -translate-y-1/2 h-5 w-5 animate-spin text-muted-foreground" />
        )}
        {searchAborted && !loading && (
          <div className="absolute right-10 top-1/2 -translate-y-1/2 text-xs text-amber-500">
            ⚠
          </div>
        )}

        {showPredictions && predictions.length > 0 && (
          <ul
            className="absolute z-50 w-full bg-white dark:bg-slate-900 border border-border rounded-md shadow-lg max-h-60 overflow-y-auto mt-1"
            role="listbox"
            aria-label="Destination suggestions"
          >
            {predictions.map((prediction, index) => (
              <li
                key={prediction.placeId}
                role="option"
                aria-selected={index === focusedIndex}
                className={`px-4 py-3 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer border-b last:border-b-0 ${
                  index === focusedIndex ? 'bg-gray-100 dark:bg-gray-800' : ''
                }`}
                onMouseEnter={() => setFocusedIndex(index)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(prediction);
                }}
              >
                <div className="font-medium text-foreground">{prediction.mainText}</div>
                <div className="text-sm text-muted-foreground">{prediction.secondaryText}</div>
              </li>
            ))}
          </ul>
        )}

        {showPredictions && predictions.length === 0 && !loading && value.length >= 3 && (
          <div className="absolute z-50 w-full bg-white dark:bg-slate-900 border border-border rounded-md shadow-lg mt-1 p-4">
            <div className="text-center text-sm text-muted-foreground">
              {searchAborted ? 'Search temporarily unavailable' : 'No destinations found'}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}