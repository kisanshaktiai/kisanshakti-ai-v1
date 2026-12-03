import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, CalendarOff, Check, ChevronRight, Inbox, MapPin, Store, Wrench, TreePine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/layout/EmptyState';
import { ReachCard, ReachSheet } from '@/components/identity/ReachCard';
import { Switch } from '@/components/ui/switch';
import { NavRow, Panel, PrimaryAction, ProviderPage, SaveError, StatusBadge } from '@/components/provider/ProviderUi';
import { useAccountStore } from '@/stores/accountStore';
import { useProviderWorkspace } from '@/hooks/useProviderWorkspace';
import { useProviderRequestsStore } from '@/stores/providerRequestsStore';
import { providerWorkspaceService, type AvailabilityState, type ProviderWorkspace } from '@/services/providerWorkspaceService';
import { PROVIDER_ROUTES } from '@/lib/providerRoutes';
import { formatDay } from '@/lib/providerText';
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

const STEP_ICONS = { profile: Store, service: Wrench, hours: CalendarOff, reach: MapPin } as const;

// The big statement: its colour says the state before the words do.
const STATE_TEXT: Record<AvailabilityState, string> = {
  AVAILABLE: 'text-primary',
  BUSY: 'text-warning-foreground',
  NOT_ACCEPTING: 'text-foreground',
  OFFLINE: 'text-foreground',
};

/**
 * Home of the Provider Workspace: how farmers see the provider right now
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
  const { workspace, loading, loadError, isOnline, saving, saveError, run, reload } = useProviderWorkspace();
  const [reachOpen, setReachOpen] = useState(false);
  // Read by the workspace shell every minute; shown here as one row.
  const inbox = useProviderRequestsStore((s) => s.inbox);
  const newRequests = inbox?.new.length ?? 0;
  const bookedJobs = inbox?.jobs.length ?? 0;

  const profile = workspace?.profile ?? null;
  // The Reach can be saved on this screen after the workspace was read.
  const steps = workspace ? setupSteps(workspace, workspace.reach_set || reachIsSet) : [];
  const doneCount = steps.filter((s) => s.done).length;
  const allDone = steps.length > 0 && doneCount === steps.length;
  const nextStep = steps.find((s) => !s.done);
  const listing = profile?.listing_status ?? 'DRAFT';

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

          {profile && (
            <NavRow
              icon={Inbox}
              title={t('provider.requests.title')}
              summary={newRequests + bookedJobs > 0
                ? [
                    newRequests > 0 ? t('provider.requests.newCount', { count: newRequests }) : null,
                    bookedJobs > 0 ? t('provider.requests.jobsCount', { count: bookedJobs }) : null,
                  ].filter(Boolean).join(' · ')
                : t('identity.home.SERVICE_PROVIDER.requestsDescription')}
              onClick={() => navigate(PROVIDER_ROUTES.requests)}
              badge={newRequests > 0
                ? <StatusBadge tone="busy">{newRequests}</StatusBadge>
                : <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
            />
          )}

          <div className="lf-sky-band space-y-2.5 rounded-[var(--lf-r)] border border-border p-3">
            <div className="flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="lf-cap text-muted-foreground">{t('provider.availability.title')}</p>
                <p className={cn('text-xl font-bold leading-snug break-words', STATE_TEXT[state])}>{availabilityText}</p>
              </div>
              {profile && (
                <label htmlFor="provider-accepting" className="flex min-h-[48px] shrink-0 flex-col items-center justify-center gap-0.5">
                  <Switch
                    id="provider-accepting"
                    checked={profile.accepts_requests}
                    disabled={saving || !isOnline}
                    onCheckedChange={(checked) => run(() => providerWorkspaceService.setAccepting(checked))}
                    aria-label={t('provider.availability.acceptingLabel')}
                    className="h-8 w-14 [&>span]:h-7 [&>span]:w-7 [&>span]:data-[state=checked]:translate-x-6"
                  />
                  <span className="text-xs font-semibold text-foreground">{t('provider.availability.acceptingShort')}</span>
                </label>
              )}
            </div>
            <p className="lf-cap text-muted-foreground">{t(`provider.availability.hint.${state}`)}</p>
            {profile && (
              <Button
                variant="secondary"
                className="h-12 w-full rounded-full border border-border bg-background text-base font-semibold text-foreground hover:bg-background/90"
                onClick={() => navigate(PROVIDER_ROUTES.daysOff)}
              >
                <CalendarOff className="mr-2 h-5 w-5 shrink-0" aria-hidden="true" />
                {t('provider.availability.markBusy')}
              </Button>
            )}
          </div>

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
              <ol className="grid grid-cols-4 gap-2">
                {steps.map((step) => {
                  const Icon = STEP_ICONS[step.key];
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
                        className="flex w-full min-h-[96px] flex-col items-center gap-2 rounded-2xl p-1 text-center disabled:opacity-50"
                      >
                        <span
                          className={cn(
                            'flex h-14 w-14 items-center justify-center rounded-full',
                            step.done
                              ? 'bg-primary text-primary-foreground'
                              : isNext
                                ? 'bg-warning-soft text-warning-foreground ring-2 ring-warning'
                                : 'bg-muted text-muted-foreground',
                          )}
                        >
                          {step.done ? <Check className="h-7 w-7" aria-hidden="true" /> : <Icon className="h-7 w-7" aria-hidden="true" />}
                        </span>
                        <span className={cn('text-xs leading-tight', step.done || isNext ? 'font-bold text-foreground' : 'font-medium text-muted-foreground')}>
                          {t(`provider.setup.steps.${step.key}.title`)}
                        </span>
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
            <div className="grid grid-cols-2 gap-2.5">
              {([
                { to: PROVIDER_ROUTES.services, icon: Wrench, title: t('provider.business.sections.services'), count: t('provider.home.activeCount', { count: activeServices }) },
                { to: PROVIDER_ROUTES.nursery, icon: TreePine, title: t('provider.business.sections.nursery'), count: t('provider.home.readyPlants', { count: readyPlants }) },
              ]).map(({ to, icon: Icon, title, count }) => (
                <button
                  key={to}
                  type="button"
                  onClick={() => navigate(to)}
                  className="flex min-h-[64px] flex-col justify-center gap-1.5 rounded-[var(--lf-r)] border border-border bg-card p-3 text-left active:scale-[0.98]"
                >
                  <span className="flex items-center gap-2">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
                      <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 text-base font-bold leading-tight text-foreground break-words">{title}</span>
                  </span>
                  <span className="lf-cap text-muted-foreground">{count}</span>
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
