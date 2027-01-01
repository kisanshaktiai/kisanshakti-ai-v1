import { useState } from 'react';
import { CropImage } from '@/components/crops/CropImage';
import type { Goods } from '@/services/produceService';
import { goodsPicture } from '@/lib/saleText';
import { cn } from '@/lib/utils';

/**
 * The picture of goods: their own when they have one (leaves, green plant and
 * dry grain of one crop look different), else the photo of the crop. The
 * caller gives the size; goods without a crop never fall back to a crop.
 */
export function GoodsImage({ goods, cropId, alt = '', className, thumbOnly }: { goods?: Goods | null; cropId?: string | null; alt?: string; className?: string; thumbOnly?: boolean }) {
  const src = goodsPicture(goods);
  const [failed, setFailed] = useState<string | null>(null);
  if (src && failed !== src) return <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(src)} className={cn('object-contain', className)} />;
  return <CropImage cropId={cropId} cropName={alt} thumbOnly={thumbOnly} className={className} />;
}
