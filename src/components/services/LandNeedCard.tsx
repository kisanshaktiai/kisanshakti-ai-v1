import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { LandSwitch, type SwitchLand } from '@/components/services/LandSwitch';
import type { LandNeed, NeedLand } from '@/hooks/useLandNeed';
import { PLAN_STEPS, daysUntil, nextPlanStep, serviceForTask } from '@/lib/landPlan';
import { FARM_SERVICES_ROUTES } from '@/lib/farmServicesRoutes';
import { dayValue } from '@/lib/farmServicesText';
import { LAND_PICTURE, servicePicture, taskPicture } from '@/lib/servicePictures';
import { cn } from '@/lib/utils';

/** Kinds of task after which the land will be free. */
const HARVEST_TASKS = new Set(['harvest', 'post_harvest']);

interface Props {
  lands: SwitchLand[];
  land: NeedLand;
  onChoose: (id: string) => void;
  need: LandNeed;
  categories: readonly { code: string; parent_code: string | null }[];
  countOf: (family: string) => number;
}

/**
 * The one big picture on top of the services page: the next work of the
 * farmer's own field with one button to call for help. While a crop stands it
 * comes from its schedule; on a free land the page asks what he wants to do
 * next, and then follows his answer.
 */
export function LandNeedCard({ lands, land, onChoose, need, categories, countOf }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { task, plan } = need;
  const openPlan = () => navigate(FARM_SERVICES_ROUTES.land(land.id));

  const frame = (scene: string, picture: string, when: string | null, title: string, sub: string | null, actions: ReactNode) => (
    <section className={cn('lf-paint', scene)} aria-label={title}>
      <div className="space-y-1 px-4 pt-3">
        <LandSwitch lands={lands} landId={land.id} onChoose={onChoose} label={t('farmServices.need.changeLand')} />
        {when && <p className="lf-lab pt-1 text-info">{when}</p>}
        <h2 className="lf-big text-foreground">{title}</h2>
        {sub && <p className="lf-cap text-foreground">{sub}</p>}
      </div>
      <img src={picture} alt="" className="lf-paint-pic mx-auto max-h-[230px] object-contain" />
      <div className="space-y-1 px-3 pb-3 pt-2">{actions}</div>
    </section>
  );
  const main = (label: string, onClick: () => void) => (
    <Button className="h-14 w-full rounded-full text-lg font-bold" onClick={onClick}>
      {label}
      <ArrowRight className="ml-2 h-5 w-5 shrink-0" aria-hidden="true" />
    </Button>
  );
  const link = (label: string, onClick: () => void) => (
    <button type="button" onClick={onClick} className="lf-lab flex min-h-[48px] w-full items-center justify-center gap-1 rounded-full text-primary">
      {label}
      <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
    </button>
  );

  if (need.isLoading) return <Skeleton className="h-[360px] w-full rounded-[28px]" />;

  // Nothing is said about a land whose schedule could not be read.
  if (need.isError) return null;

  if (need.hasCrop && task) {
    const today = dayValue(0);
    const left = daysUntil(task.task_date, today);
    const when = left < 0 ? t('farmServices.need.due')
      : left === 0 ? t('farmServices.need.today')
        : left === 1 ? t('farmServices.need.tomorrow') : t('farmServices.need.inDays', { count: left });
    const service = serviceForTask(task.task_type, need.taskServices, categories, countOf);
    return frame('lf-paint-sky', taskPicture(task.task_type), when, task.task_name ?? '', null, (
      <>
        {service && main(t('farmServices.need.call'), () => navigate(FARM_SERVICES_ROUTES.family(service.family, service.category)))}
        {HARVEST_TASKS.has(task.task_type ?? '') && link(t('farmServices.need.afterHarvest'), openPlan)}
      </>
    ));
  }

  if (need.hasCrop) {
    return (
      <section className="lf-paint lf-paint-leaf flex items-center gap-2 p-4" aria-label={t('farmServices.need.noneTitle')}>
        <div className="min-w-0 flex-1 space-y-1">
          <LandSwitch lands={lands} landId={land.id} onChoose={onChoose} label={t('farmServices.need.changeLand')} />
          <h2 className="lf-head pt-1 text-foreground">{t('farmServices.need.noneTitle')}</h2>
          <p className="lf-cap text-foreground">{t('farmServices.need.noneSub')}</p>
        </div>
        <img src={LAND_PICTURE.field} alt="" className="w-[34%] shrink-0 object-contain" />
      </section>
    );
  }

  if (!plan) {
    return frame('lf-paint-sun', LAND_PICTURE.harvested, null, t('farmServices.need.freeTitle'), t('farmServices.need.freeSub'),
      main(t('farmServices.need.answer'), openPlan));
  }

  const step = nextPlanStep(plan);
  const scene = plan.choice === 'regrow' ? 'lf-paint-leaf' : 'lf-paint-sun';
  const fallback = plan.choice === 'regrow' ? LAND_PICTURE.regrow : plan.choice === 'new_crop' ? LAND_PICTURE.till : LAND_PICTURE.bare;
  // An empty or undecided land gets no "next work": nothing is pushed on him.
  if (!step || plan.choice === 'rest' || plan.choice === 'undecided') {
    return frame(scene, step ? fallback : LAND_PICTURE.done, null,
      t(step ? `farmServices.plan.choice.${plan.choice}` : 'farmServices.need.stepsDone'), null,
      main(t('farmServices.need.allSteps'), openPlan));
  }
  const place = PLAN_STEPS[plan.choice].indexOf(step) + 1;
  return frame(scene, servicePicture(step.category ?? step.family, step.family) ?? fallback,
    `${t('farmServices.need.nextStep')} · ${place}/${PLAN_STEPS[plan.choice].length}`,
    t(`farmServices.plan.step.${step.key}`), t(`farmServices.plan.stepSub.${step.key}`), (
      <>
        {main(t('farmServices.need.call'), () => navigate(FARM_SERVICES_ROUTES.family(step.family, step.category)))}
        {link(t('farmServices.need.allSteps'), openPlan)}
      </>
    ));
}
