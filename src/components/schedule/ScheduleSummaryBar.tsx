import type { ReactNode } from 'react';
import { CalendarDays, Package, Sprout } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CropImage } from '@/components/crops/CropImage';

interface ScheduleSummaryBarProps {
  cropName: string;
  /** crops.id when known; shows the crop photo instead of the plain plant icon. */
  cropId?: string | null;
  landName: string;
  variety: string;
  sowingDate: string;
  harvestDate?: string;
  farmingType?: string;
  actions?: ReactNode;
}

const dateLabel = (value: string | undefined, language: string) => {
  if (!value) return null;
  const date = new Date(value);
  // Month in the app language, Latin digits as elsewhere in the schedule.
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString(`${language || 'en'}-IN-u-nu-latn`, { day: '2-digit', month: 'short', year: 'numeric' });
};

export default function ScheduleSummaryBar({ cropName, cropId, landName, variety, sowingDate, harvestDate, farmingType, actions }: ScheduleSummaryBarProps) {
  const { t, i18n } = useTranslation();
  const farmingLabels: Record<string, string> = {
    organic_only: t('schedule.farming_type.organic'),
    organic_fertilizer: t('schedule.farming_type.organic_chemical'),
    fertilizer_pesticide: t('schedule.farming_type.chemical'),
  };
  const farming = farmingType ? farmingLabels[farmingType] : undefined;

  return (
    <section aria-label={t('schedule.title')} className="pb-2 pt-1">
      {/* Which crop on which land: photo, name, land and variety on one glance. */}
      <div className="flex items-center gap-3">
        {cropId ? (
          <CropImage thumbOnly cropId={cropId} cropName={cropName} className="h-12 w-12 rounded-2xl border border-border text-xl" />
        ) : (
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-border bg-primary/10 text-primary">
            <Sprout className="h-5 w-5" aria-hidden />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="lf-lab truncate text-foreground">{cropName}</h2>
          <p className="lf-cap line-clamp-2 break-words text-muted-foreground"><span className="whitespace-nowrap">{landName}</span><span className="mx-1.5" aria-hidden>·</span>{variety}</p>
        </div>
        {actions && <div className="shrink-0">{actions}</div>}
      </div>

      {/* Season at a glance: farming type, sowing and harvest. Wraps on small phones. */}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 lf-cap text-muted-foreground">
        {farming && <span className="rounded-full border border-primary/40 bg-primary/10 px-2.5 font-semibold text-primary">{farming}</span>}
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays className="h-4 w-4 shrink-0 text-primary" aria-hidden />
          {t('schedule.sowing')} <span className="font-semibold text-foreground">{dateLabel(sowingDate, i18n.language) || t('schedule.schedule_card.tbd')}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Package className="h-4 w-4 shrink-0 text-warning" aria-hidden />
          {t('schedule.harvest')} <span className="font-semibold text-foreground">{dateLabel(harvestDate, i18n.language) || t('schedule.schedule_card.tbd')}</span>
        </span>
      </div>
    </section>
  );
}
