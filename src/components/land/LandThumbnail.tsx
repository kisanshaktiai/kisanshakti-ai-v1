import React, { useState, useEffect, useMemo } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useGoogleMaps } from '@/contexts/GoogleMapsContext';

interface LandThumbnailProps {
  boundary?: {
    coordinates?: number[][][];
  } | null;
  centerPoint?: {
    coordinates?: number[];
  } | null;
  landName: string;
  className?: string;
}

// Cache for static map URLs to avoid regenerating
const urlCache = new Map<string, string>();

// Generate a simple SVG representation of the boundary for offline/loading display
function generateBoundarySvg(coordinates: number[][]): string {
  if (!coordinates || coordinates.length < 3) {
    return '';
  }

  // Find bounds
  let minLat = Infinity, maxLat = -Infinity;
  let minLng = Infinity, maxLng = -Infinity;

  coordinates.forEach(([lng, lat]) => {
    minLat = Math.min(minLat, lat);
    maxLat = Math.max(maxLat, lat);
    minLng = Math.min(minLng, lng);
    maxLng = Math.max(maxLng, lng);
  });

  // Add padding
  const latPad = (maxLat - minLat) * 0.1 || 0.0001;
  const lngPad = (maxLng - minLng) * 0.1 || 0.0001;
  minLat -= latPad;
  maxLat += latPad;
  minLng -= lngPad;
  maxLng += lngPad;

  // same 16:9 shape as the satellite picture, so the two never jump in size
  const width = 400;
  const height = 225;
  
  // Convert coordinates to SVG points at one scale for both directions, centred,
  // so the parcel keeps its real shape and is fully inside the picture
  const lngToMetres = Math.cos(((minLat + maxLat) / 2) * Math.PI / 180);
  const spanX = (maxLng - minLng) * lngToMetres;
  const spanY = maxLat - minLat;
  const scale = Math.min(width / spanX, height / spanY);
  const offsetX = (width - spanX * scale) / 2;
  const offsetY = (height - spanY * scale) / 2;
  const points = coordinates.map(([lng, lat]) => {
    const x = offsetX + (lng - minLng) * lngToMetres * scale;
    const y = height - offsetY - (lat - minLat) * scale;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');

  // SVG with gradient background
  return `data:image/svg+xml,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" style="stop-color:#1a472a;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#2d5a3a;stop-opacity:1" />
        </linearGradient>
      </defs>
      <rect width="100%" height="100%" fill="url(#bg)"/>
      <polygon points="${points}" fill="rgba(34,197,94,0.3)" stroke="#22c55e" stroke-width="2"/>
    </svg>
  `)}`;
}

export function LandThumbnail({ boundary, centerPoint, landName, className = '' }: LandThumbnailProps) {
  const { t } = useTranslation();
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [retryCount, setRetryCount] = useState(0);
  
  // Use context hook to get API key reactively
  const { apiKey, isLoading: isApiKeyLoading } = useGoogleMaps();

  // Listen for online/offline
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Generate fallback SVG immediately (no API key needed)
  const fallbackSvg = useMemo(() => {
    if (boundary?.coordinates?.[0]) {
      return generateBoundarySvg(boundary.coordinates[0]);
    }
    return '';
  }, [boundary]);

  // Generate static map URL when API key is available
  const mapUrl = useMemo(() => {
    // No API key yet - return empty
    if (!apiKey) return '';
    
    const cacheKey = `v2-${landName}-${JSON.stringify(boundary?.coordinates?.[0]?.slice(0, 3))}-${retryCount}`;
    
    // Check cache first
    if (urlCache.has(cacheKey)) {
      return urlCache.get(cacheKey)!;
    }

    const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;
    // 16:9, the shape of the frame it is shown in, so the whole picture is visible and nothing is cut off;
    // scale=2 gives a sharp picture on phone screens
    const imageSize = isMobile ? '400x225' : '640x360';

    // No boundary but has center point
    if (!boundary?.coordinates?.[0]?.length && centerPoint?.coordinates) {
      const center = `${centerPoint.coordinates[1]},${centerPoint.coordinates[0]}`;
      const url = `https://maps.googleapis.com/maps/api/staticmap?` +
        `center=${center}` +
        `&zoom=16` +
        `&size=${imageSize}` +
        `&scale=2` +
        `&maptype=satellite` +
        `&markers=color:green|size:medium|${center}` +
        `&key=${apiKey}`;
      urlCache.set(cacheKey, url);
      return url;
    }

    // Has boundary
    if (boundary?.coordinates?.[0]?.length) {
      const coordinates = boundary.coordinates[0];
      
      // Calculate bounds with padding
      let minLat = coordinates[0][1];
      let maxLat = coordinates[0][1];
      let minLng = coordinates[0][0];
      let maxLng = coordinates[0][0];
      
      coordinates.forEach((coord: number[]) => {
        minLat = Math.min(minLat, coord[1]);
        maxLat = Math.max(maxLat, coord[1]);
        minLng = Math.min(minLng, coord[0]);
        maxLng = Math.max(maxLng, coord[0]);
      });
      
      const latDiff = maxLat - minLat;
      const lngDiff = maxLng - minLng;
      // a small margin round the parcel, so the parcel itself fills the picture
      const paddingFactor = 0.12;
      const minBoundSize = 0.0005;
      const effectiveLatDiff = Math.max(latDiff, minBoundSize);
      const effectiveLngDiff = Math.max(lngDiff, minBoundSize);
      
      const paddedMinLat = minLat - (effectiveLatDiff * paddingFactor);
      const paddedMaxLat = maxLat + (effectiveLatDiff * paddingFactor);
      const paddedMinLng = minLng - (effectiveLngDiff * paddingFactor);
      const paddedMaxLng = maxLng + (effectiveLngDiff * paddingFactor);
      
      const visibleBounds = `${paddedMinLat},${paddedMinLng}|${paddedMaxLat},${paddedMaxLng}`;
      
      const path = coordinates
        .map((coord: number[]) => `${coord[1]},${coord[0]}`)
        .join('|');
      
      const url = `https://maps.googleapis.com/maps/api/staticmap?` +
        `visible=${visibleBounds}` +
        `&size=${imageSize}` +
        `&scale=2` +
        `&maptype=satellite` +
        `&path=color:0xffffff|weight:3|${path}` +
        `&path=color:0x00ff00|weight:2|fillcolor:0x00ff0033|${path}` +
        `&key=${apiKey}`;
      
      urlCache.set(cacheKey, url);
      return url;
    }

    return '';
  }, [boundary, centerPoint, landName, apiKey, retryCount]);

  // Handle image error with retry
  const handleImageError = () => {
    const maxRetries = 2;
    if (retryCount < maxRetries && isOnline && apiKey) {
      setTimeout(() => setRetryCount(prev => prev + 1), 1000);
    } else {
      setImageError(true);
      setImageLoaded(true);
    }
  };

  // Reset states when retry count changes
  useEffect(() => {
    if (retryCount > 0) {
      setImageLoaded(false);
      setImageError(false);
    }
  }, [retryCount]);

  // Determine what to display
  // Priority: 1) Show SVG fallback immediately while loading
  //           2) Upgrade to static map when API key is ready + online
  //           3) Fall back to SVG if image fails or offline
  // My Land always shows the parcel map. NDVI imagery belongs only in analysis views.
  const shouldUseFallback = !isOnline || !mapUrl || imageError;
  const displayUrl = shouldUseFallback ? fallbackSvg : mapUrl;

  // Handle no boundary and no center point
  if (!displayUrl && !isApiKeyLoading) {
    return (
      <div className={`bg-muted flex items-center justify-center ${className}`}>
        <div className="text-center text-muted-foreground">
          <MapPin className="h-8 w-8 mx-auto mb-2 opacity-50" />
          <p className="text-xs">{t('living.land.no_boundary')}</p>
        </div>
      </div>
    );
  }

  // Show fallback SVG while API key is loading (if available)
  if (isApiKeyLoading && fallbackSvg) {
    return (
      <div className={`relative ${className}`}>
        <img 
          src={fallbackSvg} 
          alt={`${landName} boundary`}
          className="w-full h-full object-cover"
        />
        <div className="absolute bottom-1 right-1 bg-background/80 rounded px-1.5 py-0.5">
          <span className="text-xs text-muted-foreground">{t('common.loading')}</span>
        </div>
      </div>
    );
  }

  // Show skeleton only if we have no fallback at all
  if (!displayUrl) {
    return (
      <div className={`bg-muted flex items-center justify-center ${className}`}>
        <Skeleton className="w-full h-full" />
      </div>
    );
  }

  return (
    <div className={`relative ${className}`}>
      {/* Show skeleton while loading static map (not for SVG fallback) */}
      {!imageLoaded && !shouldUseFallback && (
        <Skeleton className="absolute inset-0" />
      )}
      
      <img 
        src={displayUrl} 
        alt={`${landName} boundary`}
        className={`w-full h-full object-cover transition-opacity duration-300 ${
          imageLoaded || shouldUseFallback ? 'opacity-100' : 'opacity-0'
        }`}
        loading="lazy"
        onLoad={() => setImageLoaded(true)}
        onError={handleImageError}
      />

      {/* Offline indicator */}
      {!isOnline && (
        <div className="absolute bottom-1 right-1 bg-background/80 rounded px-1.5 py-0.5">
          <span className="text-xs text-muted-foreground">{t('common.offline')}</span>
        </div>
      )}
    </div>
  );
}
