import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { MarketPrice } from '@/hooks/useMarketPriceIntelligence';
import { MapPin, Package } from 'lucide-react';
import { CropImage } from '@/components/crops/CropImage';
import { useCropNames } from '@/hooks/useCropNames';
import { cropIndexLoaded, resolveCrop, subscribeCropIndex } from '@/lib/cropNames';

interface MarketPriceCardProps {
  price: MarketPrice;
  onClick?: () => void;
}

function formatDate(d: string | undefined, language: string) {
  if (!d) return '';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return d;
  // Farmer's language for the month, Latin digits as elsewhere on the card.
  return dt.toLocaleDateString(`${language || 'en'}-IN-u-nu-latn`, { day: '2-digit', month: 'short' });
}

/**
 * One market rate as a compact row: the crop's own picture and name from the app's crop table
 * (the same ones every other screen uses), where it was sold, and the rate with its low–high bar.
 * A crop the table does not know keeps the name the market feed gave it and shows the app's default crop icon.
 */
export function MarketPriceCard({ price, onClick }: MarketPriceCardProps) {
  const { t, i18n } = useTranslation();
  const nameOf = useCropNames();
  // redraw once the crop table has arrived, so the picture appears by itself
  useSyncExternalStore(subscribeCropIndex, cropIndexLoaded, () => false);
  const crop = resolveCrop(price.crop_name);
  const modalPrice = price.modal_price || price.price_per_unit || 0;
  const minPrice = price.min_price || modalPrice;
  const maxPrice = price.max_price || modalPrice;
  const spread = maxPrice - minPrice;
  const at = spread > 0 ? Math.min(100, Math.max(0, ((modalPrice - minPrice) / spread) * 100)) : 50;
  const rupee = (v: number) => `₹${Number(v).toLocaleString('en-IN')}`;

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full min-w-0 items-start gap-3 rounded-[var(--lf-r)] border border-border bg-card p-3 text-left touch-manipulation"
    >
      <CropImage
        thumbOnly
        cropId={crop?.id ?? null}
        cropName={nameOf(price.crop_name)}
        className="h-12 w-12 shrink-0 rounded-2xl border border-border bg-primary/10"
      />
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0">
            <span className="block break-words text-base font-bold leading-snug text-foreground">{nameOf(price.crop_name)}</span>
            {price.variety && <span className="lf-cap block break-words leading-snug text-muted-foreground">{price.variety}</span>}
          </span>
          <span className="shrink-0 text-right">
            <span className="block text-lg font-extrabold leading-tight text-foreground tabular-nums">{rupee(modalPrice)}</span>
            <span className="lf-cap block text-muted-foreground">/ {price.unit || t('market.ui.quintal')}</span>
          </span>
        </span>

        {spread > 0 && (
          <span className="lf-cap mt-1.5 flex items-center gap-2 text-muted-foreground tabular-nums">
            <span>{rupee(minPrice)}</span>
            <span className="relative h-1.5 flex-1 rounded-full bg-muted" aria-hidden>
              <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-primary" style={{ left: `${at}%` }} />
            </span>
            <span>{rupee(maxPrice)}</span>
          </span>
        )}

        <span className="lf-cap mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-muted-foreground">
          <span className="flex min-w-0 items-center gap-1 text-foreground">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
            <span className="min-w-0 break-words">{price.market_location || price.district}</span>
          </span>
          {price.distance !== undefined && (
            <span className="tabular-nums">
              {price.distanceKind === 'road' ? '' : '~'}{price.distance} {t('market.ui.km')}
              {price.distanceKind === 'road' ? ` ${t('market.ui.by_road')}` : ''}
              {price.travelMinutes !== undefined && ` · ${price.travelMinutes >= 60 ? t('market.ui.hours_minutes', { h: Math.floor(price.travelMinutes / 60), m: price.travelMinutes % 60 }) : t('market.ui.minutes', { m: price.travelMinutes })}`}
            </span>
          )}
          {price.is_major_market && <span className="rounded-full border border-border px-2 font-semibold text-foreground">{t('market.ui.major_market')}</span>}
          {price.arrival != null && Number(price.arrival) > 0 && (
            <span className="flex items-center gap-1 tabular-nums"><Package className="h-3.5 w-3.5" aria-hidden />{t('market.intelligence.arrival')} {Number(price.arrival).toLocaleString('en-IN')}</span>
          )}
          {price.price_date && <span className="tabular-nums">{formatDate(price.price_date, i18n.language)}</span>}
        </span>
      </span>
    </button>
  );
}
