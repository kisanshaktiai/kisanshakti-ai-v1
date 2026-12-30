import { useEffect, useMemo } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, CalendarCheck, Check, ChevronRight, Pencil, Recycle, Sprout } from 'lucide-react';
import '@/living/living.css';
import { EmptyState } from '@/components/layout/EmptyState';
import { Panel, ProviderPage } from '@/components/provider/ProviderUi';
import { useCropRegrows, useLandNeed, type NeedLand } from '@/hooks/useLandNeed';
import { useLands } from '@/hooks/useLands';
import { useOfflineStatus } from '@/hooks/useOfflineStatus';
import { useServiceCatalogue } from '@/hooks/useServiceCatalogue';
import { useFarmServicesStore } from '@/stores/farmServicesStore';
import { DateField } from '@/living/DateField';
import { farmServicesService } from '@/services/farmServicesService';
import { PLAN_STEPS, type PlanChoice } from '@/lib/landPlan';
import { FARM_SERVICES_ROUTES } from '@/lib/farmServicesRoutes';
import { amountText } from '@/lib/farmServicesText';
import { hapticFeedback } from '@/lib/haptics';
import { localDayIso, parseDay } from '@/lib/harvestCard';
import { formatDay } from '@/lib/providerText';
import { LAND_PICTURE, servicePicture } from '@/lib/servicePictures';
import { cn } from '@/lib/utils';

const SCENE: Record<PlanChoice, { wash: string; picture: string }> = {
  new_crop: { wash: 'lf-paint-sun', picture: LAND_PICTURE.till },
  regrow: { wash: 'lf-paint-leaf', picture: LAND_PICTURE.regrow },
  rest: { wash: 'lf-paint-sun', picture: LAND_PICTURE.bare },
  undecided: { wash: 'lf-paint-sun', picture: LAND_PICTURE.harvested },
};

/**
 * One land between two crops. First one question: a new crop, the same crop
 * again from its stubble (only for a crop that grows again, as the crop tables
 * say), or empty for now. Then the work that fits the answer, each with one
 * button to call someone; the farmer picks what he needs and ticks what is
 * done. Nothing here has a day of its own: only the farmer knows when his land
 * is ready. The crop schedule starts from its own page once he has planted.
 */
export default function LandWorkPlan() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { landId = '' } = useParams<{ landId: string }>();
  const isOnline = useOfflineStatus();
  const queryClient = useQueryClient();
  const justHarvested = !!(useLocation().state as { harvested?: boolean } | null)?.harvested;
  const { lands, isLoading: landsLoading } = useLands();
  const land = ((lands ?? []) as unknown as NeedLand[]).find((l) => l.id === landId) ?? null;
  const need = useLandNeed(land);
  const regrows = useCropRegrows(land, need.hasCrop);
  const { catalogue, error: catalogueError } = useServiceCatalogue();
  const nearby = useFarmServicesStore((s) => s.nearby);

  // The harvest was saved a moment ago: the land and its schedule on this phone are old now.
  useEffect(() => {
    if (!justHarvested) return;
    void queryClient.invalidateQueries({ queryKey: ['lands'] });
    void queryClient.invalidateQueries({ queryKey: ['schedules'] });
  }, [justHarvested, queryClient]);

  // Opened straight from the harvest card, the counts of people near are not on the phone yet.
  useEffect(() => {
    if (nearby || !isOnline) return;
    farmServicesService.nearby()
      .then((answer) => useFarmServicesStore.getState().setNearby(answer))
      .catch(() => { /* the steps are shown without counts */ });
  }, [nearby, isOnline]);

  const { plan } = need;
  const services = useMemo(() => new Set((catalogue?.categories ?? []).map((c) => c.code)), [catalogue]);
  // A step whose service was switched off in the catalogue is not offered.
  const steps = plan ? PLAN_STEPS[plan.choice].filter((s) => services.has(s.category ?? s.family)) : [];
  const countOf = (family: string) => nearby?.families.find((f) => f.code === family)?.count ?? 0;
  const acres = Number(land?.area_acres) || 0;
  const subtitle = [
    acres > 0 ? amountText(acres, 'PER_ACRE') : null,
    !need.hasCrop && land?.last_harvest_date ? t('farmServices.plan.harvestedOn', { date: formatDay(land.last_harvest_date.slice(0, 10)) }) : null,
  ].filter(Boolean).join(' · ');
  const openSchedule = () => navigate(`/app/schedule?landId=${encodeURIComponent(landId)}&new=1`);
  const pick = (choice: PlanChoice | null) => { hapticFeedback('light'); need.choose(choice); };

  const choiceTile = (choice: PlanChoice, picture: string, wash: string) => (
    <button key={choice} type="button" onClick={() => pick(choice)} className={cn('lf-paint flex flex-col text-left active:scale-[0.99]', wash)}>
      <span className="block px-4 pt-3">
        <span className="lf-head block text-foreground">{t(`farmServices.plan.choice.${choice}`)}</span>
        <span className="lf-cap block text-foreground">{t(`farmServices.plan.choiceSub.${choice}`)}</span>
      </span>
      <img src={picture} alt="" className="mt-auto w-full object-contain px-1 pb-1" />
    </button>
  );

  const question = (
    <div className="space-y-3">
      <div className="lf-paint lf-paint-sun">
        <img src={LAND_PICTURE.harvested} alt="" className="lf-paint-pic mx-auto max-h-[170px] object-contain py-1" />
      </div>
      <div>
        <h2 className="lf-big text-foreground">{t('farmServices.need.freeTitle')}</h2>
        <p className="lf-cap text-muted-foreground">{t('farmServices.need.freeSub')}</p>
      </div>
      <div className={cn('grid gap-2.5', regrows ? 'grid-cols-2' : 'grid-cols-1')}>
        {choiceTile('new_crop', LAND_PICTURE.till, 'lf-paint-sun')}
        {regrows && choiceTile('regrow', LAND_PICTURE.regrow, 'lf-paint-leaf')}
      </div>
      <button type="button" onClick={() => pick('rest')} className="flex w-full items-center gap-3 rounded-[24px] border border-border bg-card p-3 text-left active:scale-[0.99]">
        <img src={LAND_PICTURE.bare} alt="" className="w-[76px] shrink-0 object-contain" />
        <span className="min-w-0 flex-1">
          <span className="lf-head block text-foreground">{t('farmServices.plan.choice.rest')}</span>
          <span className="lf-cap block text-muted-foreground">{t('farmServices.plan.choiceSub.rest')}</span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
      <div className="grid gap-1">
        <button type="button" onClick={() => pick('undecided')} className="lf-lab min-h-[48px] rounded-full px-3 text-primary">
          {t('farmServices.plan.choice.undecided')}
        </button>
        {!need.hasCrop && (
          <button type="button" onClick={openSchedule} className="lf-lab min-h-[48px] rounded-full px-3 text-primary">
            {t('farmServices.plan.standing')}
          </button>
        )}
      </div>
    </div>
  );

  const work = plan && (
    <div className="space-y-3">
      <div className={cn('lf-paint', SCENE[plan.choice].wash)}>
        <div className="flex items-start gap-2 px-4 pt-3">
          <h2 className="lf-big min-w-0 flex-1 text-foreground">{t(`farmServices.plan.choice.${plan.choice}`)}</h2>
          <button type="button" onClick={() => pick(null)} className="lf-lab flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-full bg-card px-4 text-foreground">
            <Pencil className="h-4 w-4" aria-hidden="true" />
            {t('farmServices.plan.change')}
          </button>
        </div>
        <img src={SCENE[plan.choice].picture} alt="" className="lf-paint-pic mx-auto max-h-[200px] object-contain" />
      </div>

      {plan.choice === 'regrow' && (
        <p className="lf-lab flex items-center gap-2.5 rounded-[22px] bg-success-soft px-4 py-3 text-foreground">
          <Recycle className="h-6 w-6 shrink-0 text-success" aria-hidden="true" />
          {t('farmServices.plan.regrowSaves')}
        </p>
      )}

      {plan.choice === 'new_crop' && (
        <Panel className="space-y-2">
          <p className="lf-lab text-foreground">{t('farmServices.plan.plantOnQuestion')}</p>
          <DateField
            value={plan.plantOn ? parseDay(plan.plantOn) : undefined}
            onChange={(day) => need.setPlantOn(localDayIso(day))}
            placeholder={t('farmServices.plan.plantOnPick')}
            title={t('farmServices.plan.plantOnQuestion')}
            disabled={(day) => localDayIso(day) < localDayIso()}
          />
        </Panel>
      )}

      <div>
        <h2 className="lf-head text-foreground">{t(`farmServices.plan.works.${plan.choice}`)}</h2>
        <p className="lf-cap text-muted-foreground">{t('farmServices.plan.pickNeeded')}</p>
      </div>
      <Panel className="p-0">
        <ul className="divide-y divide-border">
          {steps.map((s) => {
            const name = t(`farmServices.plan.step.${s.key}`);
            const done = plan.done.includes(s.key);
            const near = countOf(s.family);
            return (
              <li key={s.key} className="flex items-center gap-2 px-2.5 py-2">
                <button
                  type="button"
                  aria-pressed={done}
                  aria-label={t('farmServices.plan.markDone', { work: name })}
                  onClick={() => { hapticFeedback('light'); need.toggleDone(s.key); }}
                  className="relative grid h-16 w-16 shrink-0 place-items-center"
                >
                  <img src={servicePicture(s.category ?? s.family, s.family) ?? LAND_PICTURE.field} alt="" loading="lazy" className={cn('h-14 w-16 object-contain', done && 'opacity-60')} />
                  <span className={cn('absolute -bottom-0.5 -start-0.5 grid h-7 w-7 place-items-center rounded-full border-2', done ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-transparent')}>
                    <Check className="h-4 w-4" aria-hidden="true" />
                  </span>
                </button>
                <span className={cn('min-w-0 flex-1', done && 'opacity-60')}>
                  <span className="lf-lab block leading-snug text-foreground">{name}</span>
                  <span className="lf-cap block leading-snug text-muted-foreground">{t(`farmServices.plan.stepSub.${s.key}`)}</span>
                  {near > 0 && !done && <span className="lf-cap block font-bold text-primary">{t('farmServices.plan.near', { count: near })}</span>}
                </span>
                {!done && (
                  <button
                    type="button"
                    aria-label={`${t('farmServices.plan.callOne')}: ${name}`}
                    onClick={() => navigate(FARM_SERVICES_ROUTES.family(s.family, s.category))}
                    className={cn('lf-lab min-h-[48px] shrink-0 rounded-full px-4', near > 0 ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary')}
                  >
                    {t('farmServices.plan.callOne')}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>

      {/* A schedule can start only on a free land; while the crop still stands this row waits. */}
      {!need.hasCrop && (plan.choice === 'new_crop' || plan.choice === 'regrow') && (
        <button type="button" onClick={openSchedule} className="lf-ink flex w-full items-center gap-3 rounded-[26px] p-4 text-left active:scale-[0.99]">
          {plan.choice === 'regrow' ? <Sprout className="lf-ink-key h-7 w-7 shrink-0" aria-hidden="true" /> : <CalendarCheck className="lf-ink-key h-7 w-7 shrink-0" aria-hidden="true" />}
          <span className="min-w-0 flex-1">
            <span className="lf-head block">{t(plan.choice === 'regrow' ? 'farmServices.plan.regrowStart' : 'farmServices.plan.planted')}</span>
            <span className="lf-cap lf-ink-soft block">{t(plan.choice === 'regrow' ? 'farmServices.plan.regrowStartSub' : 'farmServices.plan.plantedSub')}</span>
          </span>
          <ArrowRight className="h-6 w-6 shrink-0" aria-hidden="true" />
        </button>
      )}
      <p className="lf-cap text-center text-muted-foreground">{t('farmServices.plan.onPhone')}</p>
    </div>
  );

  return (
    <ProviderPage
      title={land?.name || t('farmServices.plan.title')}
      eyebrow={subtitle || t('farmServices.plan.title')}
      backTo={FARM_SERVICES_ROUTES.home}
      pending={!catalogue || need.isLoading || (landsLoading && !land)}
      loadError={catalogueError}
      isOnline={isOnline}
    >
      {!land
        ? <EmptyState icon={Sprout} title={t('farmServices.notLocatedTitle')} description={t('farmServices.notLocatedDescription')} />
        : plan ? work : question}
    </ProviderPage>
  );
}
