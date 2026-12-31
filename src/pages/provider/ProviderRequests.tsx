import { useNavigate } from 'react-router-dom';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CalendarDays, Check, CheckCheck, ChevronDown, ChevronRight, Inbox, LandPlot, Lock, MapPin, Navigation, Pencil, Phone, Star, TreePine,
} from 'lucide-react';
import '@/living/living.css';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/layout/EmptyState';
import {
  BigNumber, Field, INPUT_CLASS, Panel, ProviderPage, SaveError, StatusBadge,
} from '@/components/provider/ProviderUi';
import { useOfflineStatus } from '@/hooks/useOfflineStatus';
import { useCreditBook } from '@/hooks/useCredit';
import { useProviderRequestsInbox } from '@/hooks/useProviderRequestsInbox';
import { PROVIDER_ROUTES } from '@/lib/providerRoutes';
import { useServiceCatalogue } from '@/hooks/useServiceCatalogue';
import { useServiceIcons } from '@/hooks/useServiceIcons';
import {
  providerRequestsService, type ProviderInbox, type ProviderRequestCard,
} from '@/services/providerRequestsService';
import { BothSides } from '@/components/services/BothSides';
import { RatingWordList, RatingWordPicker } from '@/components/services/RatingWords';
import { farmServicesService, type RatingTag } from '@/services/farmServicesService';
import { nurseryPhotoUrl } from '@/services/nurseryPhotoService';
import { localName, providerWorkspaceService, type LocalNames } from '@/services/providerWorkspaceService';
import { amountText, dayParts, dayValue, estimateText, phoneLink, plantVarietyText, rateText } from '@/lib/farmServicesText';
import { catalogueLabel, formatDay, numberLocale, numberOrNull, providerErrorMessage } from '@/lib/providerText';
import { PERSON_PICTURE, servicePicture, THING_PICTURE } from '@/lib/servicePictures';
import { cn } from '@/lib/utils';

/** Opens the phone's map at a place. */
function mapLink(lat: number, lon: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
}

/** A sensible plus/minus step for a rate of this size. */
function rateStep(rate: number | null): number {
  if (rate == null) return 50;
  return rate >= 500 ? 50 : rate >= 50 ? 10 : 1;
}

/** The provider's own rate and unit for a request: what the farmer saw, or his service's. */
function myTerms(r: ProviderRequestCard): { rate: number | null; unit: string | null } {
  return r.is_direct
    ? { rate: r.quoted_rate, unit: r.quantity_unit }
    : { rate: r.my_service?.base_rate ?? null, unit: r.my_service?.pricing_unit ?? null };
}

type TabKey = 'new' | 'jobs' | 'waiting' | 'past';
/** What needs the provider first comes first; the screen opens on the first tab that holds something. */
const TABS: TabKey[] = ['new', 'jobs', 'waiting', 'past'];
/** Earlier requests are shown this many at a time, so a long history stays a short page. */
const PAST_STEP = 10;

/**
 * Requests from farmers. New ones are answered with one tap: yes as asked,
 * yes with his own rate or day, or no. A booked job shows who the farmer is,
 * where the land lies and a button to call; the day the work is finished the
 * provider says so, the farmer says yes, and only then is the job done and
 * both are asked for stars. Two faces with a tick show who has said what.
 *
 * One kind of request shows at a time, chosen on the four counters at the top,
 * and earlier requests are one line each, so the page stays short however many
 * requests there are.
 */
export default function ProviderRequests() {
  const { t, i18n } = useTranslation();
  const isOnline = useOfflineStatus();
  const { catalogue } = useServiceCatalogue();
  const iconFor = useServiceIcons();
  // The workspace shell reads the inbox every minute; this screen reads it once more on opening.
  const { inbox, error: loadFailure, reload } = useProviderRequestsInbox(false);
  const navigate = useNavigate();
  const { book, available: hasBook, reload: reloadBook } = useCreditBook();
  // A job that just finished has money to write down.
  const pastCount = inbox?.past.length;
  useEffect(() => { if (hasBook && pastCount != null) void reloadBook(); }, [hasBook, pastCount, reloadBook]);
  useEffect(() => { if (isOnline) void reload(); }, [isOnline, reload]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [change, setChange] = useState<{ id: string; rate: string; date: string } | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);
  const [cropNames, setCropNames] = useState<Record<string, LocalNames>>({});
  const [stars, setStars] = useState<Record<string, number>>({});
  const [words, setWords] = useState<Record<string, string[]>>({});
  const [ratingTags, setRatingTags] = useState<RatingTag[]>([]);
  const [picked, setPicked] = useState<TabKey | null>(null);
  const [pastShown, setPastShown] = useState(PAST_STEP);
  const [openPast, setOpenPast] = useState<Record<string, boolean>>({});

  const notChosen = inbox?.not_chosen ?? [];
  const all = inbox ? [...inbox.new, ...inbox.waiting, ...inbox.jobs, ...inbox.past, ...notChosen] : [];
  const cropIdsKey = Array.from(new Set(all.map((r) => r.plant?.crop_id).filter(Boolean) as string[])).sort().join(',');
  useEffect(() => {
    if (!cropIdsKey) return;
    let cancelled = false;
    providerWorkspaceService.cropNames(cropIdsKey.split(','))
      .then((names) => { if (!cancelled) setCropNames((current) => ({ ...current, ...names })); })
      .catch(() => { /* the plant shows by its variety alone */ });
    return () => { cancelled = true; };
  }, [cropIdsKey]);

  // The picture words are read once, when a finished job waits for this provider's stars. Stars can be sent without them.
  const ratingDue = all.some((r) => r.rating_due);
  useEffect(() => {
    if (!ratingDue || ratingTags.length > 0) return;
    let cancelled = false;
    Promise.resolve().then(() => farmServicesService.ratingTags('PROVIDER_TO_FARMER'))
      .then((tags) => { if (!cancelled && Array.isArray(tags)) setRatingTags(tags); })
      .catch(() => { /* the stars alone can still be sent */ });
    return () => { cancelled = true; };
  }, [ratingDue, ratingTags.length]);
  const toggleWord = (requestId: string, code: string) => setWords((current) => {
    const mine = current[requestId] ?? [];
    return { ...current, [requestId]: mine.includes(code) ? mine.filter((c) => c !== code) : [...mine, code] };
  });

  /** The farmer as other providers rated him: stars and count, or "New" while there are too few ratings. Never a name. */
  const farmerScore = (r: ProviderRequestCard) => {
    if (!r.farmer_score) return null;
    const { rating_average: average, rating_count: count } = r.farmer_score;
    return (
      <span className="lf-cap inline-flex min-h-[28px] items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 font-semibold text-foreground">
        <span className="whitespace-nowrap text-muted-foreground">{t('provider.requests.thisFarmer')}</span>
        {average != null ? (
          <span className="inline-flex items-center gap-1 font-bold">
            <Star className="h-4 w-4 fill-current text-warning" aria-hidden="true" />
            {new Intl.NumberFormat(numberLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Number(average))}
            <span className="font-semibold text-muted-foreground">({count})</span>
          </span>
        ) : (
          <span className="font-bold">{t('provider.requests.newFarmer')}</span>
        )}
      </span>
    );
  };

  /** Runs one write; every write answers with the whole inbox, kept by the service. */
  const act = async (id: string, write: () => Promise<ProviderInbox>) => {
    if (busyId) return;
    setBusyId(id);
    setActionError(null);
    try {
      await write();
      setChange(null);
      setConfirmCancel(null);
    } catch (e) {
      setActionError(providerErrorMessage(e));
      void reload();
    } finally {
      setBusyId(null);
    }
  };

  const unitIsOpen = (code: string | null | undefined) => !!catalogue?.pricingUnits.find((u) => u.code === code)?.is_negotiable;
  const unitLabel = (code: string | null | undefined) =>
    catalogueLabel('unit', code, catalogue?.pricingUnits.find((u) => u.code === code)?.label_en);

  const titleOf = (r: ProviderRequestCard) => {
    if (r.plant) {
      const crop = localName(cropNames[r.plant.crop_id], i18n.language);
      return [crop, plantVarietyText(r.plant.variety_names, r.plant.variety_name_local, i18n.language)].filter(Boolean).join(' · ')
        || catalogueLabel('category', r.family_code);
    }
    return r.my_service?.title || catalogueLabel('category', r.category_code ?? r.family_code);
  };

  /** Top of every card: picture, the work, how much, which day, how far. */
  const head = (r: ProviderRequestCard, day: string) => {
    const FamilyIcon = iconFor(r.category_code ?? r.family_code, r.family_code);
    const amount = amountText(r.quantity, r.quantity_unit, unitIsOpen(r.quantity_unit));
    return (
      <div className="flex items-start gap-3">
        {r.plant?.photo_path ? (
          <img src={nurseryPhotoUrl(r.plant.photo_path)} alt="" loading="lazy" className="h-14 w-16 shrink-0 rounded-2xl object-cover bg-muted" />
        ) : servicePicture(r.category_code ?? r.family_code, r.family_code) ? (
          <img src={servicePicture(r.category_code ?? r.family_code, r.family_code)!} alt="" loading="lazy" className="h-14 w-16 shrink-0 object-contain" />
        ) : (
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
            {r.kind === 'NURSERY' ? <TreePine className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" /> : <FamilyIcon className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />}
          </span>
        )}
        <div className="flex-1 min-w-0">
          <p className="text-base font-bold leading-snug text-foreground break-words">{titleOf(r)}</p>
          <p className="lf-cap flex flex-wrap items-center gap-x-2.5 text-muted-foreground">
            {amount && <span className="font-bold text-primary">{amount}</span>}
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="h-4 w-4" aria-hidden="true" />{formatDay(day)}
            </span>
            {r.distance_km != null && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-4 w-4" aria-hidden="true" />{t('provider.requests.aboutKm', { count: r.distance_km })}
              </span>
            )}
          </p>
        </div>
      </div>
    );
  };

  const cancelConfirm = (r: ProviderRequestCard, questionKey: string) => (
    <div className="space-y-2 rounded-2xl bg-muted p-3">
      <p className="text-base font-semibold text-foreground">{t(questionKey)}</p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" className="h-12 rounded-full text-base" disabled={!!busyId} onClick={() => setConfirmCancel(null)}>
          {t('provider.requests.keep')}
        </Button>
        <Button variant="destructive" className="h-12 rounded-full text-base font-semibold" disabled={!!busyId || !isOnline} onClick={() => act(r.id, () => providerRequestsService.cancel(r.id))}>
          {t('provider.requests.cancelYes')}
        </Button>
      </div>
    </div>
  );
  const cancelLink = (r: ProviderRequestCard, buttonKey: string, className?: string) => (
    <button
      type="button"
      disabled={!!busyId}
      onClick={() => setConfirmCancel(r.id)}
      className={cn('lf-lab min-h-[48px] rounded-full px-3 text-center text-muted-foreground underline underline-offset-4 disabled:opacity-60', className)}
    >
      {t(buttonKey)}
    </button>
  );

  const newCard = (r: ProviderRequestCard) => {
    const { rate, unit } = myTerms(r);
    const estimate = estimateText(r.quantity, r.quantity_unit, rate, unit, r.currency);
    const changing = change?.id === r.id ? change : null;
    const offerRate = changing ? numberOrNull(changing.rate) : null;
    const offerValid = !!changing && offerRate != null && offerRate >= 0 && !!changing.date && changing.date >= dayValue(0);
    const hasRate = rate != null && !unitIsOpen(unit);
    const image = r.plant?.photo_path ? nurseryPhotoUrl(r.plant.photo_path) : servicePicture(r.category_code ?? r.family_code, r.family_code);
    const amount = amountText(r.quantity, r.quantity_unit, unitIsOpen(r.quantity_unit));
    const facts = [
      { key: 'day', icon: CalendarDays, text: formatDay(r.needed_date), wash: 'bg-primary/10' },
      ...(r.distance_km != null ? [{ key: 'far', icon: MapPin, text: t('provider.requests.aboutKm', { count: r.distance_km }), wash: 'bg-info/15' }] : []),
      ...(amount ? [{ key: 'amount', icon: LandPlot, text: amount, wash: 'bg-warning/15' }] : []),
    ];
    return (
      <article key={r.id} className="overflow-hidden rounded-[30px] border border-primary/40 bg-card">
        <div className="lf-paint-sky flex min-h-[116px] items-end justify-between gap-2 ps-4 pt-3">
          <div className="min-w-0 flex-1 space-y-1 pb-3">
            <StatusBadge tone={r.is_direct ? 'neutral' : 'busy'}>
              {t(r.is_direct ? 'provider.requests.forYou' : 'provider.requests.forAll')}
            </StatusBadge>
            <h2 className="text-xl font-extrabold leading-snug text-foreground break-words">{titleOf(r)}</h2>
          </div>
          {image && <img src={image} alt="" className={cn('h-[112px] w-[46%] shrink-0 object-contain object-right-bottom', r.plant?.photo_path && 'm-2 h-24 w-24 rounded-2xl object-cover')} />}
        </div>
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
            <div>
              {estimate && <p className="text-3xl font-extrabold leading-tight tabular-nums text-primary">{estimate}</p>}
              {hasRate && <p className="lf-cap text-foreground">{rateText(rate, unit, r.currency)}</p>}
            </div>
            {farmerScore(r)}
          </div>
          <ul className={cn('grid gap-2', facts.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
            {facts.map(({ key, icon: Icon, text, wash }) => (
              <li key={key} className={cn('min-w-0 rounded-[20px] px-2.5 py-2.5', wash)}>
                <Icon className="mb-1 h-5 w-5 text-foreground" strokeWidth={1.75} aria-hidden="true" />
                <span className="lf-cap block break-words font-bold leading-snug text-foreground">{text}</span>
              </li>
            ))}
          </ul>
        {changing ? (
          <div className="space-y-3">
            <BigNumber
              id={`offer-rate-${r.id}`}
              label={t('provider.requests.yourRate', { unit: unitLabel(unit) })}
              value={changing.rate}
              onChange={(value) => setChange({ ...changing, rate: value })}
              step={rateStep(rate)}
              disabled={!!busyId}
            />
            <Field label={t('provider.requests.yourDay')} htmlFor={`offer-day-${r.id}`}>
              <Input
                id={`offer-day-${r.id}`}
                type="date"
                min={dayValue(0)}
                value={changing.date}
                onChange={(e) => setChange({ ...changing, date: e.target.value })}
                className={INPUT_CLASS}
                disabled={!!busyId}
              />
            </Field>
            <div className="grid grid-cols-3 gap-2">
              <Button variant="outline" className="h-12 rounded-full text-base font-semibold" disabled={!!busyId} onClick={() => setChange(null)}>
                {t('provider.common.back')}
              </Button>
              <Button
                className="col-span-2 h-12 rounded-full text-base font-bold"
                disabled={!offerValid || !!busyId || !isOnline}
                onClick={() => act(r.id, () => providerRequestsService.respond(r.id, { action: 'OFFER', rate: offerRate as number, offer_date: changing.date }))}
              >
                {t('provider.requests.sendAnswer')}
              </Button>
            </div>
          </div>
        ) : (
          <div>
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)] gap-2">
              <Button variant="outline" className="h-14 rounded-full text-base font-semibold" disabled={!!busyId || !isOnline} onClick={() => act(r.id, () => providerRequestsService.respond(r.id, { action: 'REFUSE' }))}>
                {t('provider.requests.no')}
              </Button>
              {hasRate ? (
                <Button className="h-14 rounded-full text-lg font-bold" disabled={!!busyId || !isOnline} onClick={() => act(r.id, () => providerRequestsService.respond(r.id, { action: 'ACCEPT' }))}>
                  <Check className="mr-1.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  {t('provider.requests.yes')}
                </Button>
              ) : (
                <Button className="h-12 rounded-full text-base font-bold" disabled={!!busyId || !isOnline} onClick={() => setChange({ id: r.id, rate: '', date: r.needed_date })}>
                  {t('provider.requests.giveRate')}
                </Button>
              )}
            </div>
            {hasRate && (
              <button
                type="button"
                disabled={!!busyId || !isOnline}
                onClick={() => setChange({ id: r.id, rate: String(rate), date: r.needed_date })}
                className="lf-lab -mb-1.5 flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-full text-primary disabled:opacity-60"
              >
                <Pencil className="h-4 w-4 shrink-0" aria-hidden="true" />
                {t('provider.requests.change')}
              </button>
            )}
          </div>
        )}
        </div>
      </article>
    );
  };

  const waitingCard = (r: ProviderRequestCard) => (
    <Panel key={r.id} className="space-y-3 rounded-[30px] p-4">
      {head(r, r.my_offer?.offer_date ?? r.needed_date)}
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
        <div>
          <p className="lf-cap text-muted-foreground">{t('provider.requests.youOffered')}</p>
          {r.my_offer && <p className="text-xl font-extrabold leading-tight text-primary">{rateText(r.my_offer.rate, r.my_offer.pricing_unit, r.currency)}</p>}
        </div>
        {farmerScore(r)}
      </div>
      <BothSides me="SERVICE_PROVIDER" farmer="wait" provider="yes">{t('provider.requests.waitingFarmer')}</BothSides>
      {confirmCancel === r.id
        ? cancelConfirm(r, 'provider.requests.takeBackQuestion')
        : cancelLink(r, 'provider.requests.takeBack', '-my-1.5 w-full')}
    </Panel>
  );

  /** Who has said the work is done, and the one thing left to do about it. */
  const finishArea = (r: ProviderRequestCard, day: string) => {
    const canFinish = day <= dayValue(0);
    const sayDone = (key: string) => (
      <Button className="h-14 w-full rounded-full text-lg font-bold" disabled={!!busyId || !isOnline} onClick={() => act(r.id, () => providerRequestsService.done(r.id))}>
        <CheckCheck className="mr-1.5 h-6 w-6 shrink-0" aria-hidden="true" />
        {t(key)}
      </Button>
    );
    const doneKey = r.kind === 'NURSERY' ? 'provider.requests.given' : 'provider.requests.workDone';
    if (r.farmer_done_at && !r.provider_done_at) {
      return (
        <>
          <BothSides me="SERVICE_PROVIDER" farmer="yes" provider="wait">{t('provider.requests.farmerSaysDone')}</BothSides>
          {sayDone('provider.requests.yesDone')}
        </>
      );
    }
    if (r.provider_done_at) {
      return (
        <>
          <BothSides me="SERVICE_PROVIDER" farmer="wait" provider="yes">
            {t(r.can_close_alone ? 'provider.requests.farmerSilent' : 'provider.requests.waitFarmerYes')}
          </BothSides>
          {r.can_close_alone && sayDone('provider.requests.close')}
        </>
      );
    }
    return (
      <>
        {r.farmer_not_done_at
          ? <BothSides me="SERVICE_PROVIDER" farmer="no" provider="wait">{t('provider.requests.farmerSaysNot')}</BothSides>
          : <BothSides me="SERVICE_PROVIDER" farmer="yes" provider="yes">{t('farmServices.both.booked')}</BothSides>}
        {canFinish ? sayDone(doneKey) : (
          <p className="lf-cap rounded-2xl bg-muted/60 px-3 py-2.5 text-center text-foreground">{t('provider.requests.doneFrom', { date: formatDay(day) })}</p>
        )}
      </>
    );
  };

  /** A booked job: the day in large words, the money, the farmer to call and the way to his land. */
  const jobCard = (r: ProviderRequestCard) => {
    const day = r.agreed_date ?? r.needed_date;
    const parts = dayParts(day);
    const estimate = estimateText(r.quantity, r.quantity_unit, r.agreed_rate, r.agreed_unit, r.currency);
    const amount = amountText(r.quantity, r.quantity_unit, unitIsOpen(r.quantity_unit));
    const image = r.plant?.photo_path ? nurseryPhotoUrl(r.plant.photo_path) : servicePicture(r.category_code ?? r.family_code, r.family_code);
    const farmer = r.farmer;
    const finishing = !!r.provider_done_at || !!r.farmer_done_at;
    return (
      <article key={r.id} className="overflow-hidden rounded-[30px] border border-border bg-card">
        <div className="lf-ink flex items-center gap-2 py-3.5 pe-2 ps-4">
          <div className="min-w-0 flex-1">
            <p className="lf-cap lf-ink-key font-bold">{day === dayValue(0) ? t('provider.requests.today') : t('provider.requests.booked')}</p>
            <p className="lf-big">{parts.weekday}</p>
            <p className="lf-lab">{[`${parts.day} ${parts.month}`, amount].filter(Boolean).join(' · ')}</p>
            <p className="lf-cap lf-ink-soft break-words">{titleOf(r)}</p>
          </div>
          {image && <img src={image} alt="" loading="lazy" className={cn('h-[116px] w-[42%] shrink-0 object-contain', r.plant?.photo_path && 'h-24 w-24 rounded-2xl object-cover')} />}
        </div>
        <div className="space-y-3 p-3.5">
          <div className="flex items-end justify-between gap-3">
            {estimate && <p className="text-3xl font-extrabold leading-tight tabular-nums text-primary">{estimate}</p>}
            <p className="lf-cap ml-auto text-right font-semibold text-foreground">{rateText(r.agreed_rate, r.agreed_unit, r.currency)}</p>
          </div>
          {finishArea(r, day)}
          {farmer && (
            <div className="space-y-2.5 rounded-[24px] border border-border p-3">
              <div className="flex items-center gap-3">
                <img src={PERSON_PICTURE.FARMER} alt="" className="h-12 w-12 shrink-0 rounded-full bg-primary/10 object-cover" />
                <div className="min-w-0">
                  <p className="text-lg font-bold leading-tight text-foreground break-words">{farmer.name || t('provider.requests.farmer')}</p>
                  <p className="lf-cap text-muted-foreground break-words">{[farmer.land_name, farmer.village].filter(Boolean).join(' · ')}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {farmer.mobile && (
                  <a href={phoneLink(farmer.mobile)} className={cn('flex h-12 flex-auto items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 text-base font-bold active:scale-[0.99]', finishing ? 'border border-border bg-card text-foreground' : 'bg-primary text-primary-foreground')}>
                    <Phone className="h-5 w-5 shrink-0" aria-hidden="true" />
                    {t('provider.requests.call')}
                  </a>
                )}
                {farmer.lat != null && farmer.lon != null && (
                  <a href={mapLink(farmer.lat, farmer.lon)} target="_blank" rel="noopener noreferrer" className="flex h-12 flex-auto items-center justify-center gap-2 whitespace-nowrap rounded-full border border-border bg-card px-3 text-base font-bold text-foreground active:scale-[0.99]">
                    <Navigation className="h-5 w-5 shrink-0" aria-hidden="true" />
                    {t('provider.requests.way')}
                  </a>
                )}
              </div>
            </div>
          )}
          {!finishing && (confirmCancel === r.id
            ? cancelConfirm(r, 'provider.requests.cancelQuestion')
            : cancelLink(r, 'provider.requests.cancelJob', '-my-1.5 w-full'))}
        </div>
      </article>
    );
  };

  const starRow = (count: number, label: string) => (
    <p className="flex items-center gap-1" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={cn('h-5 w-5', n <= count ? 'fill-current text-warning' : 'text-muted-foreground/40')} aria-hidden="true" />
      ))}
    </p>
  );

  /** An earlier request: one line; the stars and words of a finished job open under it. */
  const pastRow = (r: ProviderRequestCard) => {
    const chosen = stars[r.id] ?? 0;
    const hasMore = r.farmer_rating != null || !!r.rating_due || r.my_rating != null;
    const open = hasMore && (!!r.rating_due || !!openPast[r.id]);
    const lost = notChosen.includes(r);
    const image = r.plant?.photo_path ? nurseryPhotoUrl(r.plant.photo_path) : servicePicture(r.category_code ?? r.family_code, r.family_code);
    const line = (
      <>
        {image && <img src={image} alt="" loading="lazy" className={cn('h-12 w-14 shrink-0 object-contain', r.status !== 'DONE' && 'opacity-60')} />}
        <span className="flex-1 min-w-0">
          <span className="block text-base font-bold leading-tight text-foreground break-words">{titleOf(r)}</span>
          <span className="lf-cap block text-muted-foreground break-words">
            {[r.farmer?.name, formatDay(r.agreed_date ?? r.needed_date)].filter(Boolean).join(' · ')}
          </span>
          <span className="mt-1 block">
            {r.status === 'DONE' && !lost ? (
              <StatusBadge tone="good">
                {t('provider.requests.done')}
                {r.farmer_rating != null && (
                  <span className="inline-flex items-center gap-0.5">
                    <Star className="h-4 w-4 fill-current text-warning" aria-hidden="true" />{r.farmer_rating}
                  </span>
                )}
              </StatusBadge>
            ) : (
              <StatusBadge tone="off">
                {t(lost && r.status !== 'CANCELLED' ? 'provider.requests.notChosen' : r.cancelled_by === 'FARMER' || lost ? 'provider.requests.cancelledByFarmer' : 'provider.requests.cancelledByYou')}
              </StatusBadge>
            )}
          </span>
        </span>
      </>
    );
    return (
      <li key={r.id}>
        {hasMore && !r.rating_due ? (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpenPast((current) => ({ ...current, [r.id]: !current[r.id] }))}
            className="flex min-h-[56px] w-full items-center gap-2 px-3 py-2 text-left"
          >
            {line}
            <ChevronDown className={cn('h-5 w-5 shrink-0 text-muted-foreground', open && 'rotate-180')} aria-hidden="true" />
          </button>
        ) : (
          <div className="flex min-h-[56px] items-center gap-2 px-3 py-2">{line}</div>
        )}

        {open && (
          <div className="space-y-3 px-3 pb-3">
            {r.farmer_rating != null && <RatingWordList direction="FARMER_TO_PROVIDER" codes={r.farmer_rating_tags ?? []} />}

            {r.rating_due && (
              <div className="space-y-3">
                <p className="text-base font-bold text-foreground">{t('provider.requests.rateFarmerQuestion')}</p>
                <div className="flex justify-between" role="group" aria-label={t('provider.requests.rateFarmerQuestion')}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-label={t('farmServices.requests.starN', { count: n })}
                      aria-pressed={chosen === n}
                      disabled={!!busyId}
                      onClick={() => {
                        setStars((current) => ({ ...current, [r.id]: n }));
                        // Stays open after the stars are sent, so he sees what he gave.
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
                      direction="PROVIDER_TO_FARMER"
                      tags={ratingTags}
                      chosen={words[r.id] ?? []}
                      onToggle={(code) => toggleWord(r.id, code)}
                      disabled={!!busyId}
                      label={t('farmServices.ratings.goodQuestion')}
                    />
                    <Button
                      className="h-12 w-full rounded-full text-base font-bold"
                      disabled={!!busyId || !isOnline}
                      onClick={() => act(r.id, () => providerRequestsService.rate(r.id, chosen, words[r.id] ?? []))}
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

            {r.my_rating != null && (
              <div className="space-y-1.5">
                <p className="lf-cap font-semibold text-muted-foreground">{t('provider.requests.youGave')}</p>
                {starRow(r.my_rating, t('farmServices.requests.starN', { count: r.my_rating }))}
                <RatingWordList direction="PROVIDER_TO_FARMER" codes={r.my_rating_tags ?? []} />
              </div>
            )}
          </div>
        )}
      </li>
    );
  };

  const empty = !!inbox && all.length === 0;
  // The tab he picked while it holds something, else the first one that does.
  const groups: Record<TabKey, ProviderRequestCard[]> = {
    new: inbox?.new ?? [], jobs: inbox?.jobs ?? [], waiting: inbox?.waiting ?? [], past: [...(inbox?.past ?? []), ...notChosen],
  };
  const tab: TabKey = picked && groups[picked].length > 0 ? picked : TABS.find((key) => groups[key].length > 0) ?? 'new';
  // Booked work where the farmer has answered and the provider has not yet.
  const jobsAsking = groups.jobs.some((r) => (r.farmer_done_at && !r.provider_done_at) || r.farmer_not_done_at);

  return (
    <ProviderPage
      title={t('provider.requests.title')}
      pending={!inbox && !loadFailure && isOnline}
      loadError={!inbox && loadFailure ? providerErrorMessage(loadFailure) : null}
      onRetry={reload}
      isOnline={isOnline}
    >
      {inbox && (
        <div className="space-y-3">
          <SaveError message={actionError} />
          {hasBook && !!book?.unwritten_jobs.length && (
            <button type="button" onClick={() => navigate(PROVIDER_ROUTES.credit)} className="flex w-full items-center gap-3 rounded-[26px] border-2 border-warning bg-card p-3 text-left text-foreground active:scale-[0.99]">
              <img src={THING_PICTURE.ledger} alt="" className="h-12 w-16 shrink-0 object-contain" />
              <span className="lf-lab min-w-0 flex-1 leading-snug">{t('provider.credit.jobsWaiting', { count: book.unwritten_jobs.length })}</span>
              <ChevronRight className="h-6 w-6 shrink-0 rtl:rotate-180" aria-hidden="true" />
            </button>
          )}
          {empty ? (
            <EmptyState
              icon={Inbox}
              title={t('identity.home.SERVICE_PROVIDER.requestsTitle')}
              description={t('identity.home.SERVICE_PROVIDER.requestsDescription')}
            />
          ) : (
            <>
              <div role="tablist" aria-label={t('provider.requests.title')} className="grid grid-cols-4 gap-1.5">
                {TABS.map((key) => {
                  const count = groups[key].length;
                  const isOn = key === tab;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={isOn}
                      aria-label={`${t(`provider.requests.sections.${key}`)}: ${count}`}
                      disabled={count === 0}
                      onClick={() => setPicked(key)}
                      className={cn(
                        'relative flex min-h-[56px] min-w-0 flex-col items-center justify-center rounded-2xl border px-1 py-1 text-center',
                        isOn ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground',
                        count === 0 && 'opacity-50',
                      )}
                    >
                      <span className={cn('text-lg font-bold leading-tight', !isOn && key === 'new' && count > 0 && 'text-primary')}>{count}</span>
                      <span className="lf-cap max-w-full break-words font-semibold leading-tight">{t(`provider.requests.tabs.${key}`)}</span>
                      {key === 'jobs' && jobsAsking && <span className="absolute right-1.5 top-1.5 h-3 w-3 rounded-full bg-warning ring-2 ring-card" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>

              {tab === 'new' && (
                <>
                  <p className="lf-cap flex items-start gap-2 text-muted-foreground">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    {t('provider.requests.privacy')}
                  </p>
                  {inbox.new.map(newCard)}
                </>
              )}
              {tab === 'jobs' && inbox.jobs.map(jobCard)}
              {tab === 'waiting' && inbox.waiting.map(waitingCard)}
              {tab === 'past' && (
                <>
                  <Panel className="p-0">
                    <ul className="divide-y divide-border">{groups.past.slice(0, pastShown).map(pastRow)}</ul>
                  </Panel>
                  {groups.past.length > pastShown && (
                    <Button variant="outline" className="h-12 w-full rounded-full text-base font-semibold" onClick={() => setPastShown((n) => n + PAST_STEP)}>
                      {t('provider.requests.showMore', { count: groups.past.length - pastShown })}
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
