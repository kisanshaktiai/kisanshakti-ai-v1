import type { ReactNode } from 'react';
import { Sprout } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CropImage } from '@/components/crops/CropImage';

interface ScheduleSummaryBarProps {
  cropName: string;
  /** crops.id when known; shows the crop photo instead of the plain plant icon. */
  cropId?: string | null;
  landName: string;
  variety: string;
  actions?: ReactNode;
}

/**
 * One short row in the page header, beside the back button: which crop on which land.
 * Season dates, farming type and the full variety open from the field card below.
 */
export default function ScheduleSummaryBar({ cropName, cropId, landName, variety, actions }: ScheduleSummaryBarProps) {
  const { t } = useTranslation();

  return (
    <section aria-label={t('schedule.title')} className="flex min-w-0 items-center gap-2.5">
      {cropId ? (
        <CropImage thumbOnly cropId={cropId} cropName={cropName} className="h-10 w-10 rounded-2xl border border-border text-lg" />
      ) : (
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-border bg-primary/10 text-primary">
          <Sprout className="h-5 w-5" aria-hidden />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <h2 className="lf-lab truncate leading-tight text-foreground">{cropName}</h2>
        <p className="lf-cap truncate text-muted-foreground">{landName}<span className="mx-1" aria-hidden>·</span>{variety}</p>
      </div>
      {actions && <div className="shrink-0">{actions}</div>}
    </section>
  );
}
