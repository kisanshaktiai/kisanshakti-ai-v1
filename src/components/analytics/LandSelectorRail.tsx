import { cn } from '@/lib/utils';
import type { LandAnalytics } from '@/lib/analytics/reportEngine';
import { LayoutGrid, Sprout } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCropNames } from '@/hooks/useCropNames';
import { CropImage } from '@/components/crops/CropImage';
import { Button } from '@/components/ui/button';
import { formatNumber, latnLocale } from '@/lib/analytics/formulas';

interface Props {
  perLand: LandAnalytics[];
  selectedId: string | 'all';
  onSelect: (id: string | 'all') => void;
  totalAreaAcres: number | null;
  cropsUnavailable?: boolean;
}

const pill = (active: boolean) => cn(
  'flex min-h-11 max-w-full items-center gap-2 rounded-full border py-1 pl-1.5 pr-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
  active ? 'border-primary bg-primary/10' : 'border-border bg-card hover:bg-muted/60',
);

/** Whole farm or one land: pills with the crop photo that wrap, so nothing scrolls sideways. */
export function LandSelectorRail({ perLand, selectedId, onSelect, totalAreaAcres, cropsUnavailable = false }: Props) {
  const { t, i18n } = useTranslation();
  const cropNameOf = useCropNames();
  const locale = latnLocale(i18n.language);
  const acre = t('analytics.units.acre', 'ac');
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={t('analytics.all_farm', 'All Farm')}>
      <Button variant="quiet" type="button" aria-pressed={selectedId === 'all'} onClick={() => onSelect('all')} className={pill(selectedId === 'all')}>
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground"><LayoutGrid className="h-4 w-4" aria-hidden /></span>
        <span className="min-w-0 truncate lf-cap font-semibold text-foreground">{t('analytics.all_farm', 'All Farm')}</span>
        <span className="shrink-0 lf-cap text-muted-foreground">{formatNumber(totalAreaAcres, 1, locale)} {acre}</span>
      </Button>
      {perLand.map((a) => {
        const active = selectedId === a.land.id;
        const cropId = a.land.current_crop_id ?? null;
        const crop = cropsUnavailable ? '—' : a.land.current_crop ? cropNameOf(a.land.current_crop, cropId) : t('analytics.no_crop_short', 'fallow');
        return (
          <Button variant="quiet" key={a.land.id} type="button" aria-pressed={active} onClick={() => onSelect(a.land.id)} className={pill(active)}>
            {cropId ? (
              <CropImage thumbOnly cropId={cropId} cropName={crop} className="h-8 w-8 rounded-full border border-border text-sm" />
            ) : (
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground"><Sprout className="h-4 w-4" aria-hidden /></span>
            )}
            <span className="min-w-0 truncate lf-cap font-semibold text-foreground">{a.land.name || '—'}</span>
            <span className="min-w-0 truncate lf-cap text-muted-foreground">{crop}</span>
          </Button>
        );
      })}
    </div>
  );
}
