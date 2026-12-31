import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, ChevronDown, ChevronRight, ClipboardList, MapPinOff, NotebookPen } from 'lucide-react';
import '@/living/living.css';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/layout/EmptyState';
import { NavRow, ProviderPage } from '@/components/provider/ProviderUi';
import { LandNeedCard } from '@/components/services/LandNeedCard';
import { WorkTiles } from '@/components/services/WorkTiles';
import { useLandNeed, type NeedLand } from '@/hooks/useLandNeed';
import { useLands } from '@/hooks/useLands';
import { useOfflineStatus } from '@/hooks/useOfflineStatus';
import { useServiceCatalogue } from '@/hooks/useServiceCatalogue';
import { useChosenLand } from '@/living/useChosenLand';
import { farmServicesService, type NearbyFamilies } from '@/services/farmServicesService';
import { useMyCredit } from '@/hooks/useCredit';
import { formatMoney } from '@/lib/providerText';
import { FARM_SERVICES_ROUTES } from '@/lib/farmServicesRoutes';
import { farmServicesErrorMessage, requestsSummary } from '@/lib/farmServicesText';
import { PERSON_PICTURE, servicePicture } from '@/lib/servicePictures';
import { useFarmServicesStore } from '@/stores/farmServicesStore';

/** Kinds of work shown before "show all". */
const FIRST_TILES = 6;

/**
 * "Services near me". On top the next work of the farmer's own field with one
 * button to call for help (from its crop schedule, or from his answer about
 * what comes after the harvest); under it every kind of work as a picture
 * with how many people are near. Counts come from the server, which knows his
 * lands from the session; nothing about him goes anywhere.
 */
export default function ServicesNearMe() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isOnline = useOfflineStatus();
  const { catalogue, error: catalogueError } = useServiceCatalogue();
  const { lands } = useLands();
  const fields = (lands ?? []).filter((l) => !!l.id) as unknown as NeedLand[];
  const { land, choose } = useChosenLand(fields);
  const need = useLandNeed(land);
  const [nearby, setNearby] = useState<NearbyFamilies | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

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

  const counts = new Map((nearby?.families ?? []).map((f) => [f.code, f.count]));
  const countOf = (code: string) => counts.get(code) ?? 0;
  // Work someone near offers comes first, then the kinds with a picture; the catalogue's order inside each.
  const rank = (c: { code: string; count: number }) => (c.count > 0 ? 0 : servicePicture(c.code) ? 1 : 2);
  const tiles = (catalogue?.categories ?? [])
    .filter((c) => c.parent_code === null)
    .map((c) => ({ code: c.code, label_en: c.label_en, count: countOf(c.code) }))
    .sort((a, b) => rank(a) - rank(b));
  const shown = showAll ? tiles : tiles.slice(0, FIRST_TILES);
  const requests = nearby?.requests;
  const waiting = requests?.offers_waiting ?? 0;
  const toConfirm = requests?.to_confirm ?? 0;
  const credit = useMyCredit();
  const hasRequests = !!requests && requests.offers_waiting + requests.open + requests.booked + requests.to_rate > 0;
  const openRequests = () => navigate(FARM_SERVICES_ROUTES.requests);

  return (
    <ProviderPage
      title={t('farmServices.title')}
      backTo="/app"
      pending={!catalogue || (!nearby && !error && isOnline)}
      loadError={error ?? catalogueError}
      onRetry={load}
      isOnline={isOnline}
    >
      {catalogue && nearby && (
        <div className="space-y-4">
          {toConfirm > 0 && (
            <button type="button" onClick={openRequests} className="flex w-full items-center gap-3 rounded-[26px] bg-accent p-3.5 text-left text-accent-foreground active:scale-[0.99]">
              <img src={PERSON_PICTURE.SERVICE_PROVIDER} alt="" className="h-12 w-12 shrink-0 rounded-full bg-card object-cover" />
              <span className="min-w-0 flex-1">
                <span className="lf-head block leading-snug">{t('farmServices.both.askTitle')}</span>
                <span className="lf-cap block">{t('farmServices.both.askSub')}</span>
              </span>
              <span className="lf-ink grid h-12 w-12 shrink-0 place-items-center rounded-full"><ArrowRight className="h-6 w-6" aria-hidden="true" /></span>
            </button>
          )}

          {waiting > 0 && (
            <button type="button" onClick={openRequests} className="flex w-full items-center gap-3 rounded-[26px] bg-accent p-3.5 text-left text-accent-foreground active:scale-[0.99]">
              <span className="min-w-0 flex-1">
                <span className="lf-head block leading-snug">{t('farmServices.need.answersCame', { count: waiting })}</span>
                <span className="lf-cap block">{t('farmServices.need.answersSub')}</span>
              </span>
              <span className="lf-ink grid h-12 w-12 shrink-0 place-items-center rounded-full">
                <ArrowRight className="h-6 w-6" aria-hidden="true" />
              </span>
            </button>
          )}

          {!nearby.located ? (
            <EmptyState
              icon={MapPinOff}
              title={t('farmServices.notLocatedTitle')}
              description={t('farmServices.notLocatedDescription')}
            />
          ) : land && (
            <LandNeedCard
              lands={fields.map((l) => ({ id: l.id, name: l.name }))}
              land={land}
              onChoose={choose}
              need={need}
              categories={catalogue.categories}
              countOf={countOf}
            />
          )}

          {waiting === 0 && hasRequests && (
            <NavRow
              icon={ClipboardList}
              title={t('farmServices.requests.title')}
              summary={requestsSummary(requests)}
              onClick={openRequests}
              badge={<ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
            />
          )}

          {credit.accounts > 0 && (
            <NavRow
              icon={NotebookPen}
              title={t('farmServices.credit.title')}
              summary={credit.toCheck > 0 ? t('farmServices.credit.toCheck', { count: credit.toCheck }) : t('provider.credit.dueNow', { amount: formatMoney(credit.due, credit.currency) })}
              onClick={() => navigate(FARM_SERVICES_ROUTES.credit)}
              badge={<ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
            />
          )}

          <h2 className="lf-head text-foreground">{t(land && nearby.located ? 'farmServices.need.other' : 'farmServices.whatQuestion')}</h2>
          <WorkTiles tiles={shown} onOpen={(code) => navigate(FARM_SERVICES_ROUTES.family(code))} label={t('farmServices.whatQuestion')} />
          {!showAll && tiles.length > FIRST_TILES && (
            <Button variant="outline" className="h-12 w-full rounded-full text-base font-semibold" onClick={() => setShowAll(true)}>
              {t('farmServices.need.more')}
              <ChevronDown className="ml-1.5 h-5 w-5 shrink-0" aria-hidden="true" />
            </Button>
          )}
        </div>
      )}
    </ProviderPage>
  );
}
