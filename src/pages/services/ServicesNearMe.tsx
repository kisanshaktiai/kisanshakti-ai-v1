import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight, ClipboardList, MapPinOff } from 'lucide-react';
import { EmptyState } from '@/components/layout/EmptyState';
import { NavRow, ProviderPage, StatusBadge } from '@/components/provider/ProviderUi';
import { useOfflineStatus } from '@/hooks/useOfflineStatus';
import { useServiceCatalogue } from '@/hooks/useServiceCatalogue';
import { useServiceIcons } from '@/hooks/useServiceIcons';
import { farmServicesService, type NearbyFamilies } from '@/services/farmServicesService';
import { FARM_SERVICES_ROUTES } from '@/lib/farmServicesRoutes';
import { farmServicesErrorMessage, requestsSummary } from '@/lib/farmServicesText';
import { useFarmServicesStore } from '@/stores/farmServicesStore';
import { catalogueLabel } from '@/lib/providerText';
import { cn } from '@/lib/utils';

/**
 * "Services near me": the farmer picks the kind of work he needs and sees how
 * many providers near his land offer it. Counts come from the server, which
 * knows his lands from the session; nothing about him goes anywhere.
 *
 * Every kind of work is one small tile, three in a row, so all of them fit on
 * about one screen. A kind with providers near carries their number on its
 * picture; a kind with none is paler but still opens.
 */
export default function ServicesNearMe() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isOnline = useOfflineStatus();
  const { catalogue, error: catalogueError } = useServiceCatalogue();
  const iconFor = useServiceIcons();
  const [nearby, setNearby] = useState<NearbyFamilies | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const answer = await farmServicesService.nearby();
      setNearby(answer);
      useFarmServicesStore.getState().setNearby(answer);
    } catch (e) {
      setError(farmServicesErrorMessage(e));
    }
  }, []);

  useEffect(() => { if (isOnline) void load(); }, [isOnline, load]);

  const families = (catalogue?.categories ?? []).filter((c) => c.parent_code === null);
  const counts = new Map((nearby?.families ?? []).map((f) => [f.code, f.count]));
  const withCount = families.map((c) => ({ ...c, count: counts.get(c.code) ?? 0 }));
  const waiting = nearby?.requests?.offers_waiting ?? 0;

  return (
    <ProviderPage
      title={t('farmServices.title')}
      eyebrow={t('farmServices.subtitle')}
      backTo="/app"
      pending={!catalogue || (!nearby && !error && isOnline)}
      loadError={error ?? catalogueError}
      onRetry={load}
      isOnline={isOnline}
    >
      {catalogue && nearby && (
        <div className="space-y-3">
          {!nearby.located && (
            <EmptyState
              icon={MapPinOff}
              title={t('farmServices.notLocatedTitle')}
              description={t('farmServices.notLocatedDescription')}
            />
          )}
          <NavRow
            icon={ClipboardList}
            title={t('farmServices.requests.title')}
            summary={requestsSummary(nearby.requests)}
            onClick={() => navigate(FARM_SERVICES_ROUTES.requests)}
            badge={waiting > 0
              ? <StatusBadge tone="busy">{waiting}</StatusBadge>
              : <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
          />
          <h2 className="lf-lab text-foreground">{t('farmServices.whatQuestion')}</h2>
          <div role="group" aria-label={t('farmServices.whatQuestion')} className="lf-grid3">
            {withCount.map((c) => {
              const Icon = iconFor(c.code);
              return (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => navigate(FARM_SERVICES_ROUTES.family(c.code))}
                  className="flex min-h-[96px] min-w-0 flex-col items-center gap-1.5 rounded-[var(--lf-r)] border border-border bg-card px-1 py-2.5 text-center active:scale-[0.98]"
                >
                  <span className={cn('relative grid h-11 w-11 place-items-center rounded-2xl', c.count > 0 ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground')}>
                    <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                    {c.count > 0 && (
                      <span className="absolute -right-2 -top-2 grid h-6 min-w-[24px] place-items-center rounded-full bg-primary px-1 text-xs font-bold text-primary-foreground" aria-hidden="true">
                        {c.count}
                      </span>
                    )}
                  </span>
                  <span className="lf-cap max-w-full hyphens-auto break-words font-semibold leading-tight text-foreground">
                    {catalogueLabel('category', c.code, c.label_en)}
                  </span>
                  <span className="sr-only">{t('farmServices.nearCount', { count: c.count })}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </ProviderPage>
  );
}
