import React, { useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import sheet from './cropPhotoSheet.json';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SHEET_URL = `${import.meta.env.BASE_URL}crop-icons/v1-sheet.webp`;
const SHEET_INDEX = new Map<string, number>(sheet.ids.map((id, index) => [id, index]));

// One small image holds a tile for every crop (scripts/build-crop-photo-sheet.py). It is fetched and decoded
// once, as soon as any screen that shows crops is loaded, and kept referenced so the phone does not drop it.
// Every crop tile is then painted from memory with no request of its own.
let sheetImage: HTMLImageElement | null = null;
if (typeof Image !== 'undefined') {
  sheetImage = new Image();
  sheetImage.decoding = 'async';
  sheetImage.src = SHEET_URL;
}

// On a data-saver or 2G connection the sheet tile is all that is shown; the full photos are not fetched.
const connection = typeof navigator !== 'undefined'
  ? (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  : undefined;
const SHEET_ONLY = !!connection && (connection.saveData === true || /2g/.test(connection.effectiveType ?? ''));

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
  /** Small spots (icons, mosaics): the sheet tile is sharp enough, so the full photo is never requested. */
  thumbOnly?: boolean;
}

/**
 * Deterministic, UUID-keyed crop photo.
 * 1. Painted at once from the shared sheet (no request per crop).
 * 2. Large tiles then swap in the full photo: shipped with the app (crop-icons/v1/{id}.webp), else the same
 *    path in the crop-icons storage bucket (crops added after a release).
 * 3. The emoji shows only for a crop that has neither.
 */
export const CropImage: React.FC<CropImageProps> = ({ cropId, cropName, fallbackIcon, className, size, thumbOnly }) => {
  // Keyed by the photo address itself, so a cached photo that loads at once is never missed.
  const [failed, setFailed] = useState<string[]>([]);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);

  const id = cropId && UUID_RE.test(cropId) ? cropId.toLowerCase() : null;
  const sheetIndex = id ? SHEET_INDEX.get(id) : undefined;
  const inSheet = sheetIndex !== undefined;

  const sources = useMemo(() => {
    if (!id) return [];
    const path = `v1/${id}.webp`;
    const remote = supabase.storage.from('crop-icons').getPublicUrl(path).data.publicUrl;
    // A crop in the sheet has its photo shipped with the app; any other crop can only be in the bucket.
    return inSheet ? [`${import.meta.env.BASE_URL}crop-icons/${path}`, remote] : [remote];
  }, [id, inSheet]);

  const src = (thumbOnly || SHEET_ONLY) && inSheet ? undefined : sources.find((candidate) => !failed.includes(candidate));
  const loaded = !!src && loadedSrc === src;

  const style: React.CSSProperties = size ? { width: size, height: size } : {};
  if (inSheet) {
    const col = sheetIndex % sheet.cols;
    const row = Math.floor(sheetIndex / sheet.cols);
    style.backgroundImage = `url("${SHEET_URL}")`;
    style.backgroundSize = `${sheet.cols * 100}% ${sheet.rows * 100}%`;
    style.backgroundPosition = `${(col / (sheet.cols - 1)) * 100}% ${sheet.rows > 1 ? (row / (sheet.rows - 1)) * 100 : 0}%`;
  }

  return (
    <span
      role={!src ? 'img' : undefined}
      aria-label={!src ? cropName || undefined : undefined}
      className={cn('relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-card bg-no-repeat', className)}
      style={style}
    >
      {!inSheet && !loaded && (
        <span aria-hidden className="leading-none text-[1.5em]">{fallbackIcon || '🌱'}</span>
      )}
      {src && (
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
