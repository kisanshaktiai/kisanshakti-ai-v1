import React, { useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface CropImageProps {
  /** public.crops.id (UUID) — the only lookup key for the photo. */
  cropId?: string | null;
  /** Accessible alt text. */
  cropName: string;
  /** Existing crops.icon emoji, shown when no photo exists. */
  fallbackIcon?: string | null;
  className?: string;
  /** Square edge in px; omit to size via className. */
  size?: number;
}

/**
 * Deterministic, UUID-keyed crop photo with emoji fallback.
 * Sources, in order: the photo shipped with the app (crop-icons/v1/{id}.webp, works offline),
 * then the same path in the crop-icons storage bucket (for crops added after a release).
 */
export const CropImage: React.FC<CropImageProps> = ({ cropId, cropName, fallbackIcon, className, size }) => {
  // State is keyed by the photo address itself. A reset in an effect could run after a cached photo
  // had already loaded, leaving the emoji on screen for good.
  const [failed, setFailed] = useState<string[]>([]);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);

  const sources = useMemo(() => {
    if (!cropId || !UUID_RE.test(cropId)) return [];
    const path = `v1/${cropId.toLowerCase()}.webp`;
    return [
      `${import.meta.env.BASE_URL}crop-icons/${path}`,
      supabase.storage.from('crop-icons').getPublicUrl(path).data.publicUrl,
    ];
  }, [cropId]);

  const style = size ? { width: size, height: size } : undefined;
  const src = sources.find((candidate) => !failed.includes(candidate));
  const loaded = !!src && loadedSrc === src;
  const showImage = !!src;

  return (
    <span
      className={cn('relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-card', className)}
      style={style}
    >
      {(!showImage || !loaded) && (
        <span aria-hidden={showImage} role={showImage ? undefined : 'img'} aria-label={showImage ? undefined : cropName} className="leading-none text-[1.5em]">
          {fallbackIcon || '🌱'}
        </span>
      )}
      {showImage && (
        <img
          key={src}
          src={src}
          alt={cropName}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoadedSrc(src)}
          onError={() => setFailed((prev) => (prev.includes(src) ? prev : [...prev, src]))}
          className={cn('absolute inset-0 h-full w-full object-cover', loaded ? 'opacity-100' : 'opacity-0')}
        />
      )}
    </span>
  );
};

export default CropImage;
