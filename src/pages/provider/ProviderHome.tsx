import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, CalendarOff, Check, ChevronRight, IdCard, Inbox, Store } from 'lucide-react';
import '@/living/living.css';
import { EmptyState } from '@/components/layout/EmptyState';
import { ReachCard, ReachSheet } from '@/components/identity/ReachCard';
import { Switch } from '@/components/ui/switch';
import { NavRow, Panel, PrimaryAction, ProviderPage, SaveError } from '@/components/provider/ProviderUi';
import { useAccountStore } from '@/stores/accountStore';
import { useProviderWorkspace } from '@/hooks/useProviderWorkspace';
import { useProviderRequestsStore } from '@/stores/providerRequestsStore';
import { providerWorkspaceService, type AvailabilityState, type ProviderWorkspace } from '@/services/providerWorkspaceService';
import { PROVIDER_ROUTES } from '@/lib/providerRoutes';
import { amountText, dayParts, dayValue, familyLabel } from '@/lib/farmServicesText';
import { catalogueLabel, formatDay, formatMoney, weekdayShort } from '@/lib/providerText';
import { providerWeek } from '@/lib/providerWeek';
import { equipmentPicture, nurseryKindPicture, PERSON_PICTURE, providerTypePicture, servicePicture, THING_PICTURE } from '@/lib/servicePictures';
import { useCreditBook } from '@/hooks/useCredit';
import { cn } from '@/lib/utils';

type StepKey = 'profile' | 'service' | 'hours' | 'reach';

/** What is still needed before the listing can be sent for review, in order. */
function setupSteps(workspace: ProviderWorkspace, reachSet: boolean): { key: StepKey; done: boolean }[] {
  return [
    { key: 'profile', done: !!workspace.profile },
    { key: 'service', done: workspace.services.some((s) => s.status === 'ACTIVE') },
    { key: 'hours', done: workspace.working_hours.some((d) => d.is_working) },
    { key: 'reach', done: reachSet },
  ];
}

const STEP_PICTURES: Record<StepKey, string> = {
  profile: providerTypePicture(null), service: equipmentPicture(null), hours: THING_PICTURE.clock, reach: THING_PICTURE.pin,
};

/**
 * Home of the Provider Workspace: the work and money of this week, who waits
 * for his answer, the next job, how farmers see the provider right now
 * (worked out by the server from working hours, busy days and the accepting
 * switch), the four steps to get listed, and shortcuts into the business.
 * The fourth step done is the provider's yes: the listing is asked for at
 * once, so nobody is left set up but unseen because of a button not pressed.
 */
export default function ProviderHome() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const account = useAccountStore((s) => s.account);
  const reachIsSet = useAccountStore((s) => !!s.reach.SERVICE_PROVIDER?.is_set);
  const { workspace, catalogue, loading, loadError, isOnline, saving, saveError, run, reload } = useProviderWorkspace();
  const [reachOpen, setReachOpen] = useState(false);
  // Read by the workspace shell every minute; shown here as one row.
  const inbox = useProviderRequestsStore((s) => s.inbox);
  const newRequests = inbox?.new.length ?? 0;
  // Booked jobs come from the server in the order of their day.
  const nextJob = inbox?.jobs[0];
  // Booked work where the farmer has spoken last: he says it is done, or that it is not.
  const asking = inbox?.jobs.find((r) => (r.farmer_done_at && !r.provider_done_at) || r.farmer_not_done_at);
  const today = dayValue(0);
  const week = inbox ? providerWeek(inbox.jobs, inbox.past, today) : null;
  const weekMax = Math.max(1, ...(week?.days.map((d) => d.amount) ?? []));
  // What the waiting requests are worth, only when every one of them can be worked out.
  const worth = (inbox?.new ?? []).map((r) => {
    const rate = r.is_direct ? r.quoted_rate : r.my_service?.base_rate;
    const unit = r.is_direct ? r.quantity_unit : r.my_service?.pricing_unit;
    return rate != null && unit === r.quantity_unit ? Number(r.quantity) * Number(rate) : null;
  });
  const waitingMoney = worth.length > 0 && worth.every((v) => v != null) ? Math.round(worth.reduce<number>((sum, v) => sum + (v ?? 0), 0)) : 0;
  const currency = inbox?.new[0]?.currency ?? nextJob?.currency ?? inbox?.past[0]?.currency ?? 'INR';

  const profile = workspace?.profile ?? null;
  const { book, available: hasBook } = useCreditBook(!!profile);
  // The Reach can be saved on this screen after the workspace was read.
  const steps = workspace ? setupSteps(workspace, workspace.reach_set || reachIsSet) : [];
  const doneCount = steps.filter((s) => s.done).length;
  const allDone = steps.length > 0 && doneCount === steps.length;
  const nextStep = steps.find((s) => !s.done);
  const listing = profile?.listing_status ?? 'DRAFT';
  // Finished jobs whose money is not written, and payments a farmer says he made.
  const creditToDo = (book?.unwritten_jobs.length ?? 0) + (book?.people.filter((p) => p.claims > 0).length ?? 0);

  // Asks for the listing once, as soon as every step is done. A listing a
  // reviewer sent back waits for the provider's own tap; a refusal leaves the
  // button below for another try.
  const askedForListing = useRef(false);
  const sentBack = !!profile?.review_note_code;
  useEffect(() => {
    if (!allDone || listing !== 'DRAFT' || sentBack || !isOnline || saving || askedForListing.current) return;
    askedForListing.current = true;
    void run(() => providerWorkspaceService.submitForReview());
  }, [allDone, listing, sentBack, isOnline, saving, run]);

  const openStep = (key: StepKey) => {
    if (key === 'reach') { setReachOpen(true); return; }
    if (key === 'profile') navigate(PROVIDER_ROUTES.profile);
    else if (key === 'service') navigate(workspace?.services.length ? PROVIDER_ROUTES.services : PROVIDER_ROUTES.serviceNew);
    else navigate(PROVIDER_ROUTES.hours);
  };

  const availability = workspace?.availability;
  const state: AvailabilityState = availability?.state ?? 'OFFLINE';
  const availabilityText = availability
    ? state === 'BUSY' && availability.next_free_date
      ? t('provider.availability.busyUntil', { date: formatDay(availability.next_free_date) })
      : t(`provider.availability.${state}`)
    : '';
  const familyOf = (code: string | null | undefined) => catalogue?.categories.find((c) => c.code === code)?.parent_code;
  const firstService = workspace?.services.find((s) => s.status === 'ACTIVE');
  const homePicture = firstService ? servicePicture(firstService.category_code, familyOf(firstService.category_code)) : null;
  const jobPicture = nextJob ? servicePicture(nextJob.category_code ?? nextJob.family_code, nextJob.family_code) : null;
  const activeServices = workspace?.services.filter((s) => s.status === 'ACTIVE').length ?? 0;
  const readyPlants = workspace?.nursery_products.reduce(
    (sum, p) => sum + p.batches.reduce((n, b) => n + Math.max(0, b.total_qty - b.reserved_qty), 0), 0,
  ) ?? 0;

  return (
    <ProviderPage
      eyebrow={t('identity.roles.SERVICE_PROVIDER.name')}
      title={t('identity.home.greeting', { name: account?.displayName ?? '' })}
      pending={loading && !workspace}
      loadError={loadError}
      onRetry={reload}
      isOnline={isOnline}
    >
      {workspace && (
        <>
          <SaveError message={saveError} />

          <section className="lf-ink overflow-hidden rounded-[30px]" aria-label={t('provider.availability.title')}>
            <div className="flex items-center gap-3 px-4 pt-4">
              <div className="flex-1 min-w-0">
                <p className="lf-cap lf-ink-soft">{t('provider.availability.title')}</p>
                <p className={cn('text-xl font-bold leading-snug break-words', state === 'AVAILABLE' && 'lf-ink-key')}>{availabilityText}</p>
              </div>
              {profile && (
                <label htmlFor="provider-accepting" className="flex min-h-[48px] shrink-0 flex-col items-center justify-center gap-0.5">
                  <Switch
                    id="provider-accepting"
                    checked={profile.accepts_requests}
                    disabled={saving || !isOnline}
                    onCheckedChange={(checked) => run(() => providerWorkspaceService.setAccepting(checked))}
                    aria-label={t('provider.availability.acceptingLabel')}
                    className="h-8 w-14 data-[state=unchecked]:bg-muted-foreground [&>span]:h-7 [&>span]:w-7 [&>span]:data-[state=checked]:translate-x-6"
                  />
                  <span className="lf-cap font-semibold">{t('provider.availability.acceptingShort')}</span>
                </label>
              )}
            </div>
            {state !== 'AVAILABLE' && <p className="lf-cap lf-ink-soft px-4 pt-1">{t(`provider.availability.hint.${state}`)}</p>}

            {week && (
              <div className="px-4 pt-3">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="lf-cap lf-ink-soft">{t('provider.today.week')}</p>
                    <p className="lf-big break-words tabular-nums" style={{ fontSize: 'clamp(30px, 10vw, 44px)' }}>
                      {week.total > 0 ? formatMoney(week.total, currency) : t('provider.today.jobs', { count: week.jobs })}
                    </p>
                    {week.total > 0 && <p className="lf-cap lf-ink-key font-bold">{t('provider.today.about')} · {t('provider.today.jobs', { count: week.jobs })}</p>}
                  </div>
                  {homePicture && <img src={homePicture} alt="" className="h-[92px] w-[34%] shrink-0 object-contain" />}
                </div>
                {week.total > 0 && (
                  <ol className="mt-4 grid grid-cols-7 items-end gap-1.5">
                    {week.days.map((d) => (
                      <li key={d.date} className="min-w-0 text-center">
                        <span className={cn('block rounded-lg', d.amount > 0 ? 'bg-accent' : 'bg-background/20')} style={{ height: Math.max(6, Math.round((d.amount / weekMax) * 56)) }} />
                        <span className={cn('block pt-1 text-xs', d.date === today ? 'lf-ink-key font-bold' : 'lf-ink-soft font-medium')}>
                          {weekdayShort(new Date(`${d.date}T00:00:00`).getDay())}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}
            {profile && (
              <button type="button" onClick={() => navigate(PROVIDER_ROUTES.daysOff)} className="lf-lab mt-2 flex min-h-[52px] w-full items-center justify-center gap-2 border-t border-background/20 px-4">
                <CalendarOff className="h-5 w-5 shrink-0" aria-hidden="true" />
                {t('provider.availability.markBusy')}
              </button>
            )}
          </section>

          {profile && asking && (
            <button type="button" onClick={() => navigate(PROVIDER_ROUTES.requests)} className="flex w-full items-center gap-3 rounded-[26px] border-2 border-warning bg-warning-soft p-3 text-left text-foreground active:scale-[0.99]">
              <img src={PERSON_PICTURE.FARMER} alt="" className="h-14 w-14 shrink-0 rounded-full bg-card object-cover" />
              <span className="lf-lab min-w-0 flex-1 leading-snug">{t(asking.farmer_done_at ? 'provider.requests.farmerSaysDone' : 'provider.requests.farmerSaysNot')}</span>
              <ChevronRight className="h-6 w-6 shrink-0 rtl:rotate-180" aria-hidden="true" />
            </button>
          )}

          {profile && newRequests > 0 && (
            <button type="button" onClick={() => navigate(PROVIDER_ROUTES.requests)} className="flex w-full items-center gap-3 rounded-[26px] bg-accent p-3.5 text-left text-accent-foreground active:scale-[0.99]">
              <span className="min-w-0 flex-1">
                <span className="lf-head block leading-snug">{t('provider.today.waiting', { count: newRequests })}</span>
                <span className="lf-cap block">{waitingMoney > 0 ? t('provider.today.waitingMoney', { amount: formatMoney(waitingMoney, currency) }) : t('provider.today.waitingSub')}</span>
              </span>
              <span className="lf-ink grid h-12 w-12 shrink-0 place-items-center rounded-full"><ArrowRight className="h-6 w-6" aria-hidden="true" /></span>
            </button>
          )}

          {profile && nextJob && (
            <button type="button" onClick={() => navigate(PROVIDER_ROUTES.requests)} className="lf-paint-sky flex w-full items-center gap-2 overflow-hidden rounded-[26px] border border-border ps-4 text-left active:scale-[0.99]">
              <span className="min-w-0 flex-1 py-3">
                <span className="lf-cap block font-bold text-info">{t('provider.today.nextJob')}</span>
                <span className="lf-head block break-words leading-snug text-foreground">{nextJob.my_service?.title || (nextJob.category_code ? catalogueLabel('category', nextJob.category_code) : familyLabel(nextJob.family_code))}</span>
                <span className="lf-cap block text-foreground">
                  {[`${dayParts(nextJob.agreed_date ?? nextJob.needed_date).weekday}, ${formatDay(nextJob.agreed_date ?? nextJob.needed_date)}`, amountText(nextJob.quantity, nextJob.quantity_unit, !!catalogue?.pricingUnits.find((u) => u.code === nextJob.quantity_unit)?.is_negotiable), nextJob.farmer?.village].filter(Boolean).join(' · ')}
                </span>
              </span>
              {jobPicture && <img src={jobPicture} alt="" className="h-[92px] w-[36%] shrink-0 object-contain" />}
            </button>
          )}

          {profile && hasBook && book && (
            <button type="button" onClick={() => navigate(PROVIDER_ROUTES.credit)} className="lf-paint lf-paint-sun flex w-full items-center gap-2 ps-4 text-left active:scale-[0.99]">
              <span className="min-w-0 flex-1 py-3.5">
                <span className="lf-head block text-foreground">{t('provider.credit.title')}</span>
                <span className="lf-cap block text-foreground">{t('provider.credit.due')}</span>
                <span className="lf-big block tabular-nums text-foreground">{formatMoney(Number(book.due), book.currency)}</span>
                {creditToDo > 0 && (
                  <span className="lf-cap mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1 font-bold text-foreground">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-warning" aria-hidden="true" />{t('provider.credit.toDo', { count: creditToDo })}
                  </span>
                )}
              </span>
              <img src={THING_PICTURE.ledger} alt="" className="h-[104px] w-[42%] shrink-0 object-contain" />
            </button>
          )}

          {profile && listing === 'LISTED' && inbox && newRequests === 0 && !nextJob && (
            <NavRow
              icon={IdCard}
              title={t('provider.card.title')}
              summary={t('provider.today.noWork')}
              onClick={() => navigate(PROVIDER_ROUTES.card)}
              badge={<ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
            />
          )}

          {listing === 'DRAFT' && (
            <Panel className="space-y-4">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-bold text-foreground">{t('provider.setup.title')}</h2>
                <span className="text-sm font-semibold text-primary">
                  {t('provider.setup.progress', { done: doneCount, total: steps.length })}
                </span>
              </div>
              {profile?.review_note_code && (
                <p className="rounded-2xl bg-warning-soft p-3 text-base text-warning-foreground">
                  {t('provider.listing.returned')}{' '}
                  {t(`provider.listing.notes.${profile.review_note_code}`, { defaultValue: t('provider.listing.notes.generic') })}
                </p>
              )}
              <ol className="grid grid-cols-2 gap-2.5">
                {steps.map((step) => {
                  // A step opens once the business profile exists (the server needs it first).
                  const locked = step.key !== 'profile' && step.key !== 'reach' && !profile;
                  const isNext = nextStep?.key === step.key;
                  return (
                    <li key={step.key}>
                      <button
                        type="button"
                        onClick={() => openStep(step.key)}
                        disabled={locked || (step.key === 'reach' && !isOnline)}
                        aria-label={`${t(`provider.setup.steps.${step.key}.title`)}: ${t(`provider.setup.steps.${step.key}.${step.done ? 'done' : 'todo'}`)}`}
                        className={cn(
                          'relative flex h-full w-full flex-col items-center gap-1.5 rounded-[24px] border p-2.5 text-center disabled:opacity-50',
                          step.done ? 'border-primary/40 bg-primary/10' : isNext ? 'border-warning bg-warning-soft ring-1 ring-inset ring-warning' : 'border-border bg-card',
                        )}
                      >
                        <img src={STEP_PICTURES[step.key]} alt="" className={cn('h-[76px] w-full object-contain', !step.done && !isNext && 'opacity-60')} />
                        <span className="lf-lab leading-tight text-foreground">{t(`provider.setup.steps.${step.key}.title`)}</span>
                        {step.done && (
                          <span className="absolute end-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-primary text-primary-foreground">
                            <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ol>
              {nextStep ? (
                <PrimaryAction
                  onClick={() => openStep(nextStep.key)}
                  disabled={(nextStep.key !== 'profile' && nextStep.key !== 'reach' && !profile) || (nextStep.key === 'reach' && !isOnline)}
                  icon={ArrowRight}
                >
                  {t('provider.setup.next', { step: t(`provider.setup.steps.${nextStep.key}.title`) })}
                </PrimaryAction>
              ) : (
                <PrimaryAction
                  busy={saving}
                  disabled={!allDone || !isOnline}
                  onClick={() => run(() => providerWorkspaceService.submitForReview())}
                >
                  {t('provider.setup.submit')}
                </PrimaryAction>
              )}
              {!allDone && <p className="text-sm text-muted-foreground">{t('provider.setup.submitHint')}</p>}
            </Panel>
          )}

          {listing !== 'DRAFT' && (
            <Panel className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
                <Store className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="lf-cap text-muted-foreground">{t('provider.listing.title')}</p>
                <p className="text-base font-bold leading-tight text-foreground">{t(`provider.listing.${listing}.name`)}</p>
                <p className="lf-cap text-muted-foreground">{t(`provider.listing.${listing}.description`)}</p>
                {profile?.review_note_code && (
                  <p className="lf-cap pt-1 text-foreground">
                    {t(`provider.listing.notes.${profile.review_note_code}`, { defaultValue: t('provider.listing.notes.generic') })}
                  </p>
                )}
              </div>
            </Panel>
          )}

          {profile && (
            <div className="lf-ptiles">
              {([
                { to: PROVIDER_ROUTES.services, wash: 'bg-primary/10', picture: homePicture ?? equipmentPicture(null), title: t('provider.business.sections.services'), count: t('provider.home.addRemove', { count: activeServices }) },
                { to: PROVIDER_ROUTES.nursery, wash: 'bg-warning/15', picture: nurseryKindPicture(workspace.nursery_products[0]?.item_kind), title: t('provider.business.sections.nursery'), count: t('provider.home.readyPlants', { count: readyPlants }) },
              ]).map(({ to, wash, picture, title, count }) => (
                <button
                  key={to}
                  type="button"
                  onClick={() => navigate(to)}
                  className={cn('lf-ptile text-foreground', wash)}
                >
                  <span className="lf-ptile-name">{title}</span>
                  <span className="lf-cap text-muted-foreground">{count}</span>
                  <img src={picture} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          )}

          <ReachCard role="SERVICE_PROVIDER" />

          {!profile && (
            <EmptyState
              icon={Inbox}
              title={t('identity.home.SERVICE_PROVIDER.requestsTitle')}
              description={t('identity.home.SERVICE_PROVIDER.requestsDescription')}
            />
          )}
        </>
      )}
      <ReachSheet role="SERVICE_PROVIDER" open={reachOpen} onOpenChange={setReachOpen} />
    </ProviderPage>
  );
}
