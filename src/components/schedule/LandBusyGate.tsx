import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CropImage } from '@/components/crops/CropImage';
import { useCropNames } from '@/hooks/useCropNames';
import { formatFarmerDate } from '@/lib/dateFormat';
import { schedulesApi } from '@/services/schedulesApi';

/**
 * A land with an active crop schedule cannot take a new one: ai-smart-schedule answers LAND_NOT_AVAILABLE. That is said
 * here, before the farmer fills anything, with the way to the schedule he has. Read fresh each time, so a schedule that
 * was just removed does not hold the land. If the read fails the form opens as before and the server decides.
 */
export function LandBusyGate({ land, onView, onOther, children }: { land: { id: string; name: string }; onView: (landId: string) => void; onOther: () => void; children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const cropNameOf = useCropNames();
  const { data, isPending } = useQuery({
    queryKey: ['land-active-schedule-now', land.id],
    queryFn: async () => (await schedulesApi.fetchSchedules(land.id)).find((s) => s.land_id === land.id && s.is_active) ?? null,
    staleTime: 0, gcTime: 0, retry: 1, refetchOnWindowFocus: false, networkMode: 'always',
  });
  if (isPending) return <p role="status" className="lf-cap px-[var(--lf-gut)] py-6 text-center text-muted-foreground">{t('living.brief.loading')}</p>;
  if (!data) return <>{children}</>;
  const crop = cropNameOf(data.crop_name, data.crop_id ?? null);
  const sown = data.sowing_date ? new Date(`${data.sowing_date.slice(0, 10)}T00:00:00`) : null;
  return (
    <div className="flex flex-col items-center gap-4 px-[var(--lf-gut)] pb-6 pt-8 text-center">
      <CropImage cropId={data.crop_id ?? undefined} cropName={crop} className="h-32 w-32 rounded-[28px] border border-border text-5xl" />
      <div>
        <h2 className="lf-head text-foreground" style={{ fontSize: 21, overflowWrap: 'anywhere' }}>{t('schedule.planting.busy.title', { crop })}</h2>
        <p className="lf-cap mt-1 text-muted-foreground">{[land.name, sown && !Number.isNaN(sown.getTime()) ? t('schedule.planting.busy.since', { date: formatFarmerDate(sown, i18n.language) }) : null].filter(Boolean).join(' · ')}</p>
        <p className="lf-lab mx-auto mt-3 max-w-[34ch] font-normal text-foreground">{t('schedule.planting.busy.how')}</p>
      </div>
      <div className="grid w-full max-w-md gap-2.5">
        <Button type="button" className="h-14 w-full rounded-full text-base font-bold" onClick={() => onView(land.id)}>{t('schedule.planting.busy.view')}</Button>
        <Button type="button" variant="outline" className="h-14 w-full rounded-full border-border text-base font-bold" onClick={onOther}><ChevronLeft className="mr-1 h-5 w-5" aria-hidden />{t('schedule.planting.busy.other')}</Button>
      </div>
    </div>
  );
}
