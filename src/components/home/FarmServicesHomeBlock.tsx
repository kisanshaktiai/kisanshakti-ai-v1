import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight, ClipboardList, Tractor } from 'lucide-react';
import { useOfflineStatus } from '@/hooks/useOfflineStatus';
import { useServiceIcons } from '@/hooks/useServiceIcons';
import { farmServicesService } from '@/services/farmServicesService';
import { useFarmServicesStore } from '@/stores/farmServicesStore';
import { FARM_SERVICES_ROUTES } from '@/lib/farmServicesRoutes';
import { familyLabel, requestsSummary } from '@/lib/farmServicesText';
import { servicePicture } from '@/lib/servicePictures';
import '@/living/living.css';
import { toneStyle } from '@/living/featureLook';

/** Kinds of work shown on the home screen: the ones with the most providers near the farmer. */
const TILES = 4;

/**
 * "Services near me" on the farmer's home screen: the kinds of work with the
 * most providers near his land as one-tap tiles, and his requests with a mark
 * when an answer waits for him. Rendered only while the farm_services_search
 * flag is on; shows the last answer at once and refreshes it when online.
 */
export function FarmServicesHomeBlock() {
  const { t } = useTranslation();
  const isOnline = useOfflineStatus();
  const iconFor = useServiceIcons();
  const nearby = useFarmServicesStore((s) => s.nearby);

  useEffect(() => {
    if (!isOnline) return;
    let cancelled = false;
    farmServicesService.nearby()
      .then((answer) => { if (!cancelled) useFarmServicesStore.getState().setNearby(answer); })
      .catch(() => { /* the block keeps what it had; the page itself shows the error */ });
    return () => { cancelled = true; };
  }, [isOnline]);

  const tiles = [...(nearby?.families ?? [])].filter((f) => f.count > 0).sort((a, b) => b.count - a.count).slice(0, TILES);
  const counts = nearby?.requests;
  const waiting = counts?.offers_waiting ?? 0;
  const hasRequests = !!counts && counts.offers_waiting + counts.open + counts.booked + counts.to_rate > 0;

  return (
    <section className="overflow-hidden rounded-[20px] border border-border bg-card" aria-label={t('farmServices.title')}>
      <Link to={FARM_SERVICES_ROUTES.home} className="flex min-h-[var(--lf-tap)] items-center gap-3 p-3">
        <span className="lf-ico" style={toneStyle('chart-5')}>
          <Tractor className="h-6 w-6" strokeWidth={1.9} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="lf-lab block text-foreground">{t('farmServices.title')}</span>
          <span className="lf-cap block break-words text-muted-foreground">{t('farmServices.home.hint')}</span>
        </span>
        <span className="lf-cap flex shrink-0 items-center font-semibold text-primary">
          {t('farmServices.home.seeAll')}
          <ChevronRight className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
        </span>
      </Link>

      {tiles.length > 0 && (
        <div className="lf-ftiles lf-ftiles-narrow1 border-t border-border bg-muted/40 p-3">
          {tiles.map((f) => {
            const Icon = iconFor(f.code);
            const picture = servicePicture(f.code);
            return (
              <Link key={f.code} to={FARM_SERVICES_ROUTES.family(f.code)} className="lf-ftile">
                {picture ? (
                  <img src={picture} alt="" loading="lazy" className="h-12 w-14 shrink-0 object-contain" />
                ) : (
                  <span className="lf-ico" style={toneStyle('success')}>
                    <Icon className="h-[22px] w-[22px]" strokeWidth={1.9} aria-hidden="true" />
                  </span>
                )}
                <span className="lf-ftile-label">
                  {familyLabel(f.code, f.label_en)}
                  <span className="lf-cap block font-bold text-primary">{t('farmServices.plan.near', { count: f.count })}</span>
                </span>
              </Link>
            );
          })}
        </div>
      )}

      {hasRequests && (
        <Link
          to={FARM_SERVICES_ROUTES.requests}
          className={`flex min-h-[56px] items-center gap-3 border-t border-border px-3 py-2 ${waiting > 0 ? 'bg-warning/10' : ''}`}
        >
          <ClipboardList className="h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="lf-lab block text-foreground">{t('farmServices.requests.title')}</span>
            <span className="lf-cap block break-words text-muted-foreground">{requestsSummary(counts)}</span>
          </span>
          {waiting > 0 && (
            <span className="grid h-7 min-w-[28px] shrink-0 place-items-center rounded-full bg-primary px-2 text-sm font-bold text-primary-foreground">
              {waiting}
            </span>
          )}
          <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground rtl:rotate-180" aria-hidden="true" />
        </Link>
      )}
    </section>
  );
}
