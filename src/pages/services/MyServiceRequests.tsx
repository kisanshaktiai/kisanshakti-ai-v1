import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  CalendarDays, Check, ChevronDown, CircleCheck, CircleHelp, ClipboardList, Droplets, Eye, Lock, MapPin, Phone, RotateCcw, Send, Star, TreePine, Users,
} from 'lucide-react';
import '@/living/living.css';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/layout/EmptyState';
import { Panel, ProviderPage, SaveError, StatusBadge } from '@/components/provider/ProviderUi';
import { useOfflineStatus } from '@/hooks/useOfflineStatus';
import { useServiceCatalogue } from '@/hooks/useServiceCatalogue';
import { useServiceIcons } from '@/hooks/useServiceIcons';
import { BothSides } from '@/components/services/BothSides';
import { RatingWordList, RatingWordPicker } from '@/components/services/RatingWords';
import { farmServicesService, type FarmerScore, type FarmRequest, type RatingTag, type RequestOffer } from '@/services/farmServicesService';
import { nurseryPhotoUrl } from '@/services/nurseryPhotoService';
import { localName, providerWorkspaceService, type LocalNames } from '@/services/providerWorkspaceService';
import { FARM_SERVICES_ROUTES } from '@/lib/farmServicesRoutes';
import {
  amountText, dayParts, dayValue, distanceText, estimateText, farmServicesErrorMessage, phoneLink, plantVarietyText, rateText,
} from '@/lib/farmServicesText';
import { publicLink, sendOnWhatsApp } from '@/lib/publicLink';
import { servicePicture } from '@/lib/servicePictures';
import { catalogueLabel, formatDay, numberLocale } from '@/lib/providerText';
import { cn } from '@/lib/utils';

/** How often the list is read again while the screen is open (an answer may have come). */
const REFRESH_MS = 60_000;

const STEPS = ['sent', 'answer', 'booked', 'done'] as const;

/** How many of the four steps a request has passed. */
function stepsReached(r: FarmRequest): number {
  if (r.status === 'DONE') return 4;
  if (r.status === 'CONFIRMED') return 3;
  if (r.status === 'OPEN' && r.offers.length > 0) return 2;
  return 1;
}

type TabKey = 'open' | 'booked' | 'past';
const TABS: TabKey[] = ['open', 'booked', 'past'];
/** Earlier requests are shown this many at a time, so a long history stays a short page. */
const PAST_STEP = 10;

/** The four steps as one thin bar, with the name of the step the request stands on. */
function StepRow({ reached }: { reached: number }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2.5">
      <ol className="grid flex-1 grid-cols-4 gap-1" aria-label={t('farmServices.requests.stepsLabel', { current: reached, total: STEPS.length })}>
        {STEPS.map((key, i) => (
          <li key={key} className={cn('h-1.5 rounded-full', i < reached ? 'bg-primary' : 'bg-muted')} />
        ))}
      </ol>
      <span className="lf-cap shrink-0 font-bold text-primary">{t(`farmServices.requests.step.${STEPS[reached - 1]}`)}</span>
    </div>
  );
}

/**
 * "My requests": everything the farmer asked for, the newest first, each with
 * where it stands in four steps. An answer that changes the rate or the day
 * waits here for his yes; a booked request shows the provider's number to
 * call; a finished one asks for stars.
 *
 * Three counters at the top (sent, booked, earlier) choose which kind shows,
 * and earlier requests are one line each, so the page stays short however
 * many requests there are.
 */
export default function MyServiceRequests() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const isOnline = useOfflineStatus();
  const { catalogue } = useServiceCatalogue();
  const iconFor = useServiceIcons();
  const [requests, setRequests] = useState<FarmRequest[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);
  /** The booked job where nobody came, waiting for his yes to look for someone else. */
  const [nobodyCame, setNobodyCame] = useState<string | null>(null);
  const [stars, setStars] = useState<Record<string, number>>({});
  const [words, setWords] = useState<Record<string, string[]>>({});
  const [ratingTags, setRatingTags] = useState<RatingTag[]>([]);
  const [myScore, setMyScore] = useState<FarmerScore | null>(null);
  const [cropNames, setCropNames] = useState<Record<string, LocalNames>>({});
  const [picked, setPicked] = useState<TabKey | null>(null);
  const [pastShown, setPastShown] = useState(PAST_STEP);
  const [openPast, setOpenPast] = useState<Record<string, boolean>>({});
  const justSent = !!(location.state as { sent?: boolean } | null)?.sent;

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setRequests(await farmServicesService.myRequests());
    } catch (e) {
      setLoadError(farmServicesErrorMessage(e));
    }
  }, []);

  useEffect(() => {
    if (!isOnline) return;
    void load();
    const again = () => { if (document.visibilityState === 'visible') void load(); };
    const timer = window.setInterval(again, REFRESH_MS);
    document.addEventListener('visibilitychange', again);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', again); };
  }, [isOnline, load]);

  // His own score as a customer is read when he has at least one finished job; the list works without it.
  const finishedJobs = (requests ?? []).filter((r) => r.status === 'DONE').length;
  useEffect(() => {
    if (finishedJobs === 0) return;
    let cancelled = false;
    Promise.resolve().then(() => farmServicesService.myScore())
      .then((score) => { if (!cancelled && score && typeof score.rating_count === 'number') setMyScore(score); })
      .catch(() => { /* the list is shown without the score */ });
    return () => { cancelled = true; };
  }, [finishedJobs]);

  // The picture words for a rating are read once, when a finished job waits for stars. Stars can be sent without them.
  const needsWords = (requests ?? []).some((r) => r.status === 'DONE' && r.farmer_rating == null);
  useEffect(() => {
    if (!needsWords || ratingTags.length > 0) return;
    let cancelled = false;
    Promise.resolve().then(() => farmServicesService.ratingTags('FARMER_TO_PROVIDER'))
      .then((tags) => { if (!cancelled && Array.isArray(tags)) setRatingTags(tags); })
      .catch(() => { /* the stars alone can still be sent */ });
    return () => { cancelled = true; };
  }, [needsWords, ratingTags.length]);
  const toggleWord = (requestId: string, code: string) => setWords((current) => {
    const mine = current[requestId] ?? [];
    return { ...current, [requestId]: mine.includes(code) ? mine.filter((c) => c !== code) : [...mine, code] };
  });

  const cropIdsKey = Array.from(new Set((requests ?? []).map((r) => r.plant?.crop_id).filter(Boolean) as string[])).sort().join(',');
  useEffect(() => {
    if (!cropIdsKey) return;
    let cancelled = false;
    providerWorkspaceService.cropNames(cropIdsKey.split(','))
      .then((names) => { if (!cancelled) setCropNames((current) => ({ ...current, ...names })); })
      .catch(() => { /* the plant shows by its variety alone */ });
    return () => { cancelled = true; };
  }, [cropIdsKey]);

  /** Runs one write; every write answers with the whole list as the server now holds it. */
  const act = async (id: string, write: () => Promise<FarmRequest[]>): Promise<boolean> => {
    if (busyId) return false;
    setBusyId(id);
    setActionError(null);
    try {
      setRequests(await write());
      setConfirmCancel(null);
      setNobodyCame(null);
      return true;
    } catch (e) {
      setActionError(farmServicesErrorMessage(e));
      void load();
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const unitIsOpen = (code: string | null | undefined) => !!catalogue?.pricingUnits.find((u) => u.code === code)?.is_negotiable;

  const titleOf = (r: FarmRequest) => {
    if (r.plant) {
      const crop = localName(cropNames[r.plant.crop_id], i18n.language);
      return [crop, plantVarietyText(r.plant.variety_names, r.plant.variety_name_local, i18n.language)].filter(Boolean).join(' · ')
        || catalogueLabel('category', r.family_code);
    }
    return r.service_title || catalogueLabel('category', r.category_code ?? r.family_code);
  };

  /** Where the same work can be asked for again. */
  const againPath = (r: FarmRequest) => (r.kind === 'NURSERY' && r.provider && r.status !== 'DECLINED'
    ? FARM_SERVICES_ROUTES.store(r.provider.account_id)
    : FARM_SERVICES_ROUTES.family(r.family_code, r.category_code ?? undefined));

  /** Tells a neighbour about the work: the work and the day only, never a name or a number. */
  const tellNeighbour = (r: FarmRequest, textKey: 'booked.tellText' | 'booked.doneText') => sendOnWhatsApp(
    t(`farmServices.${textKey}`, {
      work: titleOf(r), date: formatDay(r.agreed_date ?? r.needed_date),
      link: publicLink(FARM_SERVICES_ROUTES.family(r.family_code)) ?? '',
    }).trim(),
  );

  const offerBlock = (r: FarmRequest, o: RequestOffer) => {
    const estimate = estimateText(r.quantity, r.quantity_unit, o.rate, o.pricing_unit, r.currency);
    const dayChanged = o.offer_date !== r.needed_date;
    return (
      <div key={o.id} className="space-y-2 rounded-2xl border border-primary/40 bg-primary/5 p-2.5">
        <div>
          <p className="text-base font-bold leading-tight text-foreground break-words">{o.public_name}</p>
          <p className="lf-cap flex flex-wrap items-center gap-x-3 text-muted-foreground">
            {o.distance_km != null && <span>{distanceText(o.distance_km)}</span>}
            {o.rating_count > 0 && o.rating_average != null && (
              <span className="inline-flex items-center gap-1">
                <Star className="h-4 w-4 fill-current text-warning" aria-hidden="true" />
                {Number(o.rating_average).toFixed(1)} ({o.rating_count})
              </span>
            )}
            {o.rating_average == null && <span className="font-semibold">{t('farmServices.ratings.newProvider')}</span>}
          </p>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-base font-bold text-primary">{rateText(o.rate, o.pricing_unit, r.currency)}</p>
            {estimate && <p className="lf-cap text-muted-foreground">{t('farmServices.requests.total', { amount: estimate })}</p>}
          </div>
          <StatusBadge tone={dayChanged ? 'busy' : 'good'}>
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
            {formatDay(o.offer_date)}
          </StatusBadge>
        </div>
        {dayChanged && <p className="lf-cap font-semibold text-foreground">{t('farmServices.requests.dayChanged')}</p>}
        <div className="grid grid-cols-3 gap-2">
          <Button variant="outline" className="h-12 rounded-full text-base font-semibold" disabled={!!busyId || !isOnline} onClick={() => act(r.id, () => farmServicesService.declineOffer(o.id))}>
            {t('farmServices.requests.no')}
          </Button>
          <Button className="col-span-2 h-12 rounded-full text-base font-bold" disabled={!!busyId || !isOnline} onClick={() => act(r.id, () => farmServicesService.acceptOffer(o.id))}>
            <Check className="mr-1.5 h-5 w-5 shrink-0" aria-hidden="true" />
            {t('farmServices.requests.yesBook')}
          </Button>
        </div>
      </div>
    );
  };

  const cancelArea = (r: FarmRequest) => (
    confirmCancel === r.id ? (
      <div className="space-y-2 rounded-2xl bg-muted p-3">
        <p className="text-base font-semibold text-foreground">{t('farmServices.requests.cancelQuestion')}</p>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" className="h-12 rounded-full text-base" disabled={!!busyId} onClick={() => setConfirmCancel(null)}>
            {t('farmServices.requests.keep')}
          </Button>
          <Button variant="destructive" className="h-12 rounded-full text-base font-semibold" disabled={!!busyId || !isOnline} onClick={() => act(r.id, () => farmServicesService.cancelRequest(r.id))}>
            {t('farmServices.requests.cancelYes')}
          </Button>
        </div>
      </div>
    ) : (
      <button
        type="button"
        disabled={!!busyId}
        onClick={() => setConfirmCancel(r.id)}
        className="lf-lab -my-1 min-h-[48px] w-full rounded-full px-3 text-center text-muted-foreground underline underline-offset-4 disabled:opacity-60"
      >
        {t('farmServices.requests.cancel')}
      </button>
    )
  );

  const picture = (r: FarmRequest, size: 'h-12 w-12' | 'h-10 w-10') => {
    const FamilyIcon = iconFor(r.category_code ?? r.family_code, r.family_code);
    const painted = servicePicture(r.category_code ?? r.family_code, r.family_code);
    return r.plant?.photo_path ? (
      <img src={nurseryPhotoUrl(r.plant.photo_path)} alt="" loading="lazy" className={cn(size, 'shrink-0 rounded-2xl object-cover bg-muted')} />
    ) : painted ? (
      <img src={painted} alt="" loading="lazy" className={cn(size, 'shrink-0 object-contain')} />
    ) : (
      <span className={cn(size, 'grid shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary')}>
        {r.kind === 'NURSERY' ? <TreePine className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" /> : <FamilyIcon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
      </span>
    );
  };

  /**
   * What the two said about the finished work. The provider's "done" waits
   * here for the farmer's yes; on a server without this rule (the fields are
   * not sent) only the booking itself is shown.
   */
  const finishArea = (r: FarmRequest, name: string, dayIsHere: boolean) => {
    if (r.provider_done_at === undefined) return <BothSides me="FARMER" farmer="yes" provider="yes">{t('farmServices.both.booked')}</BothSides>;
    const sayDone = (key: string) => (
      <Button className="h-14 w-full rounded-full text-lg font-bold" disabled={!!busyId || !isOnline} onClick={() => act(r.id, () => farmServicesService.confirmWork(r.id, true))}>
        <Check className="mr-1.5 h-6 w-6 shrink-0" aria-hidden="true" />
        {t(key)}
      </Button>
    );
    if (r.provider_done_at) {
      return (
        <div className="space-y-3 rounded-[28px] border-2 border-primary p-3">
          <p className="lf-big text-center text-foreground">{t('farmServices.both.askTitle')}</p>
          <BothSides me="FARMER" farmer="wait" provider="yes">{t('farmServices.both.providerSaysDone', { name })}</BothSides>
          {sayDone('farmServices.both.yesDone')}
          <Button variant="outline" className="h-12 w-full rounded-full text-base font-semibold" disabled={!!busyId || !isOnline} onClick={() => act(r.id, () => farmServicesService.confirmWork(r.id, false))}>
            {t('farmServices.both.notYet')}
          </Button>
        </div>
      );
    }
    if (r.farmer_done_at) {
      return (
        <div className="space-y-3">
          <BothSides me="FARMER" farmer="yes" provider="wait">
            {t(r.can_close_alone ? 'farmServices.both.providerSilent' : 'farmServices.both.waitProvider', { name })}
          </BothSides>
          {r.can_close_alone && sayDone('farmServices.both.close')}
        </div>
      );
    }
    return (
      <div className="space-y-3">
        {r.farmer_not_done_at
          ? <BothSides me="FARMER" farmer="no" provider="wait">{t('farmServices.both.youSaidNotYet', { name })}</BothSides>
          : <BothSides me="FARMER" farmer="yes" provider="yes">{t('farmServices.both.booked')}</BothSides>}
        {dayIsHere && sayDone('farmServices.both.markDone')}
      </div>
    );
  };

  /**
   * A booked job, the way it matters in the village: which day, one button to
   * phone, and what to do when the field is wet or nobody comes. The day is
   * changed by talking; the server keeps the one agreed day.
   */
  const bookedCard = (r: FarmRequest, provider: NonNullable<FarmRequest['provider']>) => {
    const day = r.agreed_date ?? r.needed_date;
    const parts = dayParts(day);
    const amount = amountText(r.quantity, r.quantity_unit, unitIsOpen(r.quantity_unit));
    const estimate = estimateText(r.quantity, r.quantity_unit, r.agreed_rate, r.agreed_unit, r.currency);
    const image = r.plant?.photo_path ? nurseryPhotoUrl(r.plant.photo_path) : servicePicture(r.category_code ?? r.family_code, r.family_code);
    const dayIsHere = day <= dayValue(0);
    // Once a side has said the work is done, the card asks only about that.
    const finishing = !!r.provider_done_at || !!r.farmer_done_at;
    const helpTile = 'flex min-w-0 flex-col gap-1 rounded-[24px] p-3.5 text-left active:scale-[0.99] disabled:opacity-60';
    return (
      <article key={r.id} className="overflow-hidden rounded-[30px] border border-border bg-card">
        <div className="lf-ink px-4 pb-5 pt-4 text-center">
          <p className="lf-lab lf-ink-key">{t('farmServices.booked.title')}</p>
          {image && <img src={image} alt="" className={cn('mx-auto h-[132px] object-contain', r.plant?.photo_path && 'rounded-3xl')} />}
          <p className="lf-lab lf-ink-soft pt-1">{titleOf(r)}</p>
          <p className="lf-big">{parts.weekday}</p>
          <p className="lf-lab">{[`${parts.day} ${parts.month}`, r.land?.name, amount].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="space-y-3 p-3.5">
          {finishArea(r, provider.public_name, dayIsHere)}
          <div className="flex flex-wrap items-end justify-between gap-x-3">
            <div className="min-w-0">
              <p className="lf-cap text-muted-foreground">{t('farmServices.requests.bookedWith')}</p>
              <p className="text-lg font-bold leading-tight text-foreground break-words">{provider.public_name}</p>
            </div>
            <div className="ml-auto text-right">
              <p className="lf-lab text-primary">{rateText(r.agreed_rate, r.agreed_unit, r.currency)}</p>
              {estimate && <p className="lf-cap text-muted-foreground">{t('farmServices.requests.total', { amount: estimate })}</p>}
            </div>
          </div>
          {provider.mobile && (
            <a href={phoneLink(provider.mobile)} className="flex h-14 items-center justify-center gap-2 rounded-full bg-primary text-lg font-bold text-primary-foreground active:scale-[0.99]">
              <Phone className="h-6 w-6 shrink-0" aria-hidden="true" />
              {t('farmServices.requests.call')}
            </a>
          )}
          {finishing ? null : nobodyCame === r.id ? (
            <div className="space-y-2 rounded-2xl bg-muted p-3">
              <p className="text-base font-semibold text-foreground">{t('farmServices.booked.nobodyQuestion')}</p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" className="h-12 rounded-full text-base" disabled={!!busyId} onClick={() => setNobodyCame(null)}>
                  {t('farmServices.requests.keep')}
                </Button>
                <Button
                  className="h-12 rounded-full text-base font-bold"
                  disabled={!!busyId || !isOnline}
                  onClick={async () => { if (await act(r.id, () => farmServicesService.cancelRequest(r.id))) navigate(FARM_SERVICES_ROUTES.family(r.family_code, r.category_code ?? undefined)); }}
                >
                  {t('farmServices.requests.cancelYes')}
                </Button>
              </div>
            </div>
          ) : (
            <div className={cn('grid gap-2.5', provider.mobile && r.kind === 'SERVICE' && dayIsHere ? 'grid-cols-2' : 'grid-cols-1')}>
              {provider.mobile && r.kind === 'SERVICE' && (
                <a href={phoneLink(provider.mobile)} className={cn(helpTile, 'bg-info/15')}>
                  <Droplets className="h-6 w-6 text-info" aria-hidden="true" />
                  <span className="lf-lab leading-snug text-foreground">{t('farmServices.booked.wet')}</span>
                  <span className="lf-cap font-bold leading-snug text-info">{t('farmServices.booked.wetDo')}</span>
                </a>
              )}
              {dayIsHere && (
                <button type="button" disabled={!!busyId} onClick={() => setNobodyCame(r.id)} className={cn(helpTile, 'bg-warning/15')}>
                  <CircleHelp className="h-6 w-6 text-warning" aria-hidden="true" />
                  <span className="lf-lab leading-snug text-foreground">{t('farmServices.booked.nobody')}</span>
                  <span className="lf-cap font-bold leading-snug text-foreground">{t('farmServices.booked.nobodyDo')}</span>
                </button>
              )}
            </div>
          )}
          {r.kind === 'SERVICE' && !dayIsHere && (
            <button type="button" onClick={() => tellNeighbour(r, 'booked.tellText')} className="flex w-full items-center gap-3 rounded-[24px] bg-accent p-3.5 text-left text-accent-foreground active:scale-[0.99]">
              <Users className="h-6 w-6 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="lf-lab block">{t('farmServices.booked.tell')}</span>
                <span className="lf-cap block">{t('farmServices.booked.tellSub')}</span>
              </span>
              <Send className="h-5 w-5 shrink-0" aria-hidden="true" />
            </button>
          )}
          {!finishing && nobodyCame !== r.id && cancelArea(r)}
        </div>
      </article>
    );
  };

  /** A request that is still moving: sent, answered or booked. */
  const liveCard = (r: FarmRequest) => {
    const amount = amountText(r.quantity, r.quantity_unit, unitIsOpen(r.quantity_unit));
    const provider = r.provider;
    if (r.status === 'CONFIRMED' && provider) return bookedCard(r, provider);
    return (
      <Panel key={r.id} className={cn('space-y-2.5', r.offers.length > 0 && r.status === 'OPEN' && 'border-primary/40')}>
        <div className="flex items-start gap-3">
          {picture(r, 'h-12 w-12')}
          <div className="flex-1 min-w-0">
            <p className="text-base font-bold leading-snug text-foreground break-words">{titleOf(r)}</p>
            <p className="lf-cap flex flex-wrap items-center gap-x-2.5 text-muted-foreground">
              {amount && <span className="font-bold text-primary">{amount}</span>}
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="h-4 w-4" aria-hidden="true" />{formatDay(r.agreed_date ?? r.needed_date)}
              </span>
              {r.land?.name && (
                <span className="inline-flex min-w-0 items-center gap-1">
                  <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="break-words">{r.land.name}</span>
                </span>
              )}
            </p>
          </div>
        </div>

        <StepRow reached={stepsReached(r)} />

        {r.status === 'OPEN' && r.offers.length === 0 && (
          <p className="lf-cap text-foreground">
            {r.is_direct && provider
              ? t('farmServices.requests.waitingFor', { name: provider.public_name })
              : t('farmServices.requests.waitingAll')}
          </p>
        )}

        {r.status === 'OPEN' && r.offers.length > 0 && (
          <div className="space-y-2">
            <p className="lf-lab text-foreground">{t('farmServices.requests.answers', { count: r.offers.length })}</p>
            {r.offers.map((o) => offerBlock(r, o))}
          </div>
        )}

        {cancelArea(r)}
      </Panel>
    );
  };

  const starLine = (count: number, label: string) => (
    <p className="flex items-center gap-1" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={cn('h-5 w-5', n <= count ? 'fill-current text-warning' : 'text-muted-foreground/40')} aria-hidden="true" />
      ))}
    </p>
  );

  /** An earlier request: one line. A finished one opens to its stars; one waiting for stars is already open. */
  const pastRow = (r: FarmRequest) => {
    const provider = r.provider;
    const chosen = stars[r.id] ?? 0;
    const toRate = r.status === 'DONE' && r.farmer_rating == null;
    const rated = r.status === 'DONE' && r.farmer_rating != null;
    const open = toRate || (rated && !!openPast[r.id]);
    const unanswered = r.status === 'DECLINED' || r.status === 'EXPIRED';
    const againTo = againPath(r);
    const line = (
      <>
        {picture(r, 'h-10 w-10')}
        <span className="flex-1 min-w-0">
          <span className="block text-base font-bold leading-tight text-foreground break-words">{titleOf(r)}</span>
          <span className="lf-cap block text-muted-foreground break-words">
            {[r.status === 'DONE' ? provider?.public_name : null, formatDay(r.agreed_date ?? r.needed_date)].filter(Boolean).join(' · ')}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-1.5">
            {r.status === 'DONE' ? (
              <StatusBadge tone="good">
                {t('farmServices.requests.step.done')}
                {r.farmer_rating != null && (
                  <span className="inline-flex items-center gap-0.5">
                    <Star className="h-4 w-4 fill-current text-warning" aria-hidden="true" />{r.farmer_rating}
                  </span>
                )}
              </StatusBadge>
            ) : (
              <StatusBadge tone="off">
                {r.status === 'CANCELLED'
                  ? t(r.cancelled_by === 'PROVIDER' ? 'farmServices.requests.cancelledByProvider' : 'farmServices.requests.cancelledByYou')
                  : t(`farmServices.requests.status.${r.status}`)}
              </StatusBadge>
            )}
            {r.status === 'DONE' && <span className="text-sm font-bold text-primary">{rateText(r.agreed_rate, r.agreed_unit, r.currency)}</span>}
          </span>
        </span>
      </>
    );
    return (
      <li key={r.id}>
        {rated ? (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpenPast((current) => ({ ...current, [r.id]: !current[r.id] }))}
            className="flex min-h-[56px] w-full items-center gap-2.5 px-3 py-2 text-left"
          >
            {line}
            <ChevronDown className={cn('h-5 w-5 shrink-0 text-muted-foreground', open && 'rotate-180')} aria-hidden="true" />
          </button>
        ) : (
          <div className="flex min-h-[56px] items-center gap-2.5 px-3 py-2">{line}</div>
        )}

        {unanswered && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 pb-2.5">
            <p className="lf-cap min-w-[9rem] flex-1 text-foreground">
              {r.status === 'DECLINED' && provider
                ? t('farmServices.requests.declinedBy', { name: provider.public_name })
                : t('farmServices.requests.expiredNote')}
            </p>
            <Button variant="outline" className="h-12 rounded-full px-4 text-sm font-semibold" onClick={() => navigate(againTo)}>
              {t('farmServices.requests.findAnother')}
            </Button>
          </div>
        )}

        {open && rated && (
          <div className="space-y-2 px-3 pb-3">
            {r.status === 'DONE' && provider && <p className="lf-cap text-muted-foreground">{t('farmServices.requests.doneBy')} {provider.public_name}</p>}
            {starLine(r.farmer_rating ?? 0, t('farmServices.requests.yourStars', { count: r.farmer_rating ?? 0 }))}
            <RatingWordList direction="FARMER_TO_PROVIDER" codes={r.farmer_rating_tags ?? []} />
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className="h-12 flex-1 whitespace-normal rounded-full px-3 text-sm font-semibold" onClick={() => navigate(againTo)}>
                <RotateCcw className="mr-1 h-4 w-4 shrink-0" aria-hidden="true" />
                {t('farmServices.booked.again')}
              </Button>
              <Button variant="outline" className="h-12 flex-1 whitespace-normal rounded-full px-3 text-sm font-semibold" onClick={() => tellNeighbour(r, 'booked.doneText')}>
                <Send className="mr-1 h-4 w-4 shrink-0" aria-hidden="true" />
                {t('farmServices.booked.tell')}
              </Button>
            </div>
            {r.provider_rating != null && (
              <div className="space-y-1.5 rounded-2xl bg-muted/50 p-2.5">
                <p className="lf-cap font-semibold text-muted-foreground">{t('farmServices.ratings.theyGaveYou')}</p>
                {starLine(r.provider_rating, t('farmServices.requests.starN', { count: r.provider_rating }))}
                <RatingWordList direction="PROVIDER_TO_FARMER" codes={r.provider_rating_tags ?? []} />
              </div>
            )}
          </div>
        )}

        {toRate && (
          <div className="space-y-3 px-3 pb-3">
            <p className="text-base font-bold text-foreground">{t('farmServices.requests.rateQuestion')}</p>
            <div className="flex justify-between" role="group" aria-label={t('farmServices.requests.rateQuestion')}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={t('farmServices.requests.starN', { count: n })}
                  aria-pressed={chosen === n}
                  disabled={!!busyId}
                  onClick={() => {
                    setStars((current) => ({ ...current, [r.id]: n }));
                    // Stays open after the stars are sent, so he sees what he gave and what he got.
                    setOpenPast((current) => ({ ...current, [r.id]: true }));
                  }}
                  className="flex h-12 w-12 items-center justify-center rounded-full active:scale-95"
                >
                  <Star className={cn('h-9 w-9', n <= chosen ? 'fill-current text-warning' : 'text-muted-foreground/50')} aria-hidden="true" />
                </button>
              ))}
            </div>
            {chosen > 0 && (
              <>
                <RatingWordPicker
                  direction="FARMER_TO_PROVIDER"
                  tags={ratingTags}
                  chosen={words[r.id] ?? []}
                  onToggle={(code) => toggleWord(r.id, code)}
                  disabled={!!busyId}
                  label={t('farmServices.ratings.goodQuestion')}
                />
                <Button
                  className="h-12 w-full rounded-full text-base font-bold"
                  disabled={!!busyId || !isOnline}
                  onClick={() => act(r.id, () => ((words[r.id] ?? []).length > 0
                    ? farmServicesService.rateRequestWith(r.id, chosen, words[r.id])
                    : farmServicesService.rateRequest(r.id, chosen)))}
                >
                  {t('farmServices.requests.sendStars')}
                </Button>
                <p className="lf-cap flex items-start gap-2 text-muted-foreground">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  {t('farmServices.ratings.blindNote')}
                </p>
              </>
            )}
          </div>
        )}
      </li>
    );
  };

  const groups: Record<TabKey, FarmRequest[]> = {
    open: (requests ?? []).filter((r) => r.status === 'OPEN'),
    booked: (requests ?? []).filter((r) => r.status === 'CONFIRMED'),
    past: (requests ?? []).filter((r) => r.status !== 'OPEN' && r.status !== 'CONFIRMED'),
  };
  // The tab he picked while it holds something; else the work that waits for his yes; else the first one that holds something.
  const toConfirm = groups.booked.filter((r) => r.provider_done_at && !r.farmer_done_at).length;
  const tab: TabKey = picked && groups[picked].length > 0 ? picked : toConfirm > 0 ? 'booked' : TABS.find((key) => groups[key].length > 0) ?? 'open';
  const scoreText = myScore?.rating_average != null
    ? new Intl.NumberFormat(numberLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Number(myScore.rating_average))
    : '';

  return (
    <ProviderPage
      title={t('farmServices.requests.title')}
      backTo={FARM_SERVICES_ROUTES.home}
      pending={!requests && !loadError && isOnline}
      loadError={loadError}
      onRetry={load}
      isOnline={isOnline}
    >
      {requests && (
        <div className="space-y-3">
          {justSent && requests.length > 0 && (
            <div className="flex items-center gap-2.5 rounded-[var(--lf-r)] bg-success-soft px-3 py-2.5" role="status">
              <CircleCheck className="h-6 w-6 shrink-0 text-success" aria-hidden="true" />
              <p className="lf-lab text-foreground">{t('farmServices.requests.sentNote')}</p>
            </div>
          )}
          <SaveError message={actionError} />

          {requests.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title={t('farmServices.requests.emptyTitle')}
              description={t('farmServices.requests.emptyDescription')}
              actionLabel={t('farmServices.requests.find')}
              onAction={() => navigate(FARM_SERVICES_ROUTES.home)}
            />
          ) : (
            <>
              <div role="tablist" aria-label={t('farmServices.requests.title')} className="grid grid-cols-3 gap-1.5">
                {TABS.map((key) => {
                  const count = groups[key].length;
                  const isOn = key === tab;
                  const answers = key === 'open' ? groups.open.filter((r) => r.offers.length > 0).length : key === 'booked' ? toConfirm : 0;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={isOn}
                      disabled={count === 0}
                      onClick={() => setPicked(key)}
                      className={cn(
                        'relative flex min-h-[56px] min-w-0 flex-col items-center justify-center rounded-2xl border px-1 py-1 text-center',
                        isOn ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground',
                        count === 0 && 'opacity-50',
                      )}
                    >
                      <span className="text-lg font-bold leading-tight">{count}</span>
                      <span className="lf-cap max-w-full break-words font-semibold leading-tight">{t(`farmServices.requests.tabs.${key}`)}</span>
                      {answers > 0 && <span className="absolute right-1.5 top-1.5 h-3 w-3 rounded-full bg-warning ring-2 ring-card" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>

              {tab !== 'past' && groups[tab].map(liveCard)}
              {tab === 'past' && (
                <>
                  {myScore && (
                    <div className="rounded-[var(--lf-r)] border border-border bg-card px-3 py-2">
                      <div className="flex flex-wrap items-center justify-between gap-x-3">
                        <p className="lf-lab text-foreground">{t('farmServices.ratings.myRating')}</p>
                        {myScore.rating_average != null ? (
                          <p className="inline-flex items-center gap-1 text-lg font-bold text-foreground" aria-label={t('farmServices.ratings.myRatingValue', { stars: scoreText, count: myScore.rating_count })}>
                            <Star className="h-5 w-5 fill-current text-warning" aria-hidden="true" />
                            {scoreText}
                            <span className="lf-cap font-semibold text-muted-foreground">({myScore.rating_count})</span>
                          </p>
                        ) : (
                          <StatusBadge tone="neutral">{t('farmServices.ratings.newProvider')}</StatusBadge>
                        )}
                      </div>
                      <p className="lf-cap flex items-start gap-1.5 text-muted-foreground">
                        <Eye className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        {t(myScore.rating_average != null ? 'farmServices.ratings.myRatingNote' : 'farmServices.ratings.myRatingNewNote')}
                      </p>
                    </div>
                  )}
                  <Panel className="p-0">
                    <ul className="divide-y divide-border">{groups.past.slice(0, pastShown).map(pastRow)}</ul>
                  </Panel>
                  {groups.past.length > pastShown && (
                    <Button variant="outline" className="h-12 w-full rounded-full text-base font-semibold" onClick={() => setPastShown((n) => n + PAST_STEP)}>
                      {t('farmServices.requests.showMore', { count: groups.past.length - pastShown })}
                    </Button>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}
    </ProviderPage>
  );
}
