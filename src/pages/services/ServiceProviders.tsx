import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, BadgeCheck, Bookmark, Check, ClipboardPen, Send, Star } from 'lucide-react';
import '@/living/living.css';
import { Button } from '@/components/ui/button';
import { Panel, PrimaryAction, ProviderPage, SaveError, StatusBadge, type Tone } from '@/components/provider/ProviderUi';
import { useOfflineStatus } from '@/hooks/useOfflineStatus';
import { useServiceCatalogue } from '@/hooks/useServiceCatalogue';
import { farmServicesService, type NearbyProvider, type NearbyService } from '@/services/farmServicesService';
import { nurseryPhotoUrl } from '@/services/nurseryPhotoService';
import { localName, providerWorkspaceService, type LocalNames } from '@/services/providerWorkspaceService';
import { useFarmServicesStore } from '@/stores/farmServicesStore';
import { FARM_SERVICES_ROUTES } from '@/lib/farmServicesRoutes';
import { distanceText, familyLabel, farmServicesErrorMessage } from '@/lib/farmServicesText';
import { publicLink, sendOnWhatsApp } from '@/lib/publicLink';
import { LAND_PICTURE, servicePicture, unitWhenNobodyIsNear } from '@/lib/servicePictures';
import { hapticFeedback } from '@/lib/haptics';
import { catalogueLabel, formatDay, formatMoney, serviceRateText } from '@/lib/providerText';
import { cn } from '@/lib/utils';

const NURSERY_FAMILY = 'NURSERY';

const STATE_TONE: Record<NearbyProvider['availability']['state'], Tone> = {
  AVAILABLE: 'good', BUSY: 'busy', NOT_ACCEPTING: 'off', OFFLINE: 'off',
};

/** What the farmer sees of a provider's state: free, busy until a day, or not taking work. */
export function availabilityText(t: (key: string, options?: Record<string, unknown>) => string, a: NearbyProvider['availability']): string {
  if (a.state === 'BUSY' && a.next_free_date) return t('farmServices.busyUntil', { date: formatDay(a.next_free_date) });
  return t(`farmServices.state.${a.state}`);
}

type SortKey = 'near' | 'rate' | 'rated' | 'free' | 'saved';

/** Whether the provider takes a request from the app right now. */
function takesRequests(p: NearbyProvider): boolean {
  return p.accepts_requests && p.availability.state !== 'NOT_ACCEPTING' && p.availability.state !== 'OFFLINE';
}

/** The lowest rate a provider asks among the services shown; null when none has a rate. */
function lowestRate(services: NearbyService[]): number | null {
  const rates = services.map((s) => s.base_rate).filter((r): r is number => r != null).map(Number);
  return rates.length > 0 ? Math.min(...rates) : null;
}

/** Pills on as many lines as they need, so none hides at the side; exactly one is on. */
function PillRow({ label, options, value, onChange }: {
  label: string;
  options: { value: string; label: string; picture?: string | null }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const isOn = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={isOn}
            onClick={() => { hapticFeedback('light'); onChange(option.value); }}
            className={cn(
              'lf-lab flex min-h-[44px] max-w-full items-center gap-2 rounded-full px-4 py-1 text-left transition-colors',
              isOn ? 'bg-primary text-primary-foreground' : 'border border-border bg-card text-foreground',
            )}
          >
            {option.picture && <img src={option.picture} alt="" loading="lazy" className="-ms-2 h-9 w-11 shrink-0 rounded-full bg-card object-contain" />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * The providers of one kind of work near the farmer. He can narrow to one
 * work, put the nearest, the cheapest, the best rated, the free or his saved
 * ones first, keep a provider for later, and ask: one provider for one of his
 * services, or every provider near the land at once. A nursery opens as a
 * store instead. Where nobody is near yet the page is not a dead end: he can
 * invite someone he knows, or note down his need for whoever joins next.
 */
export default function ServiceProviders() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { family = '' } = useParams<{ family: string }>();
  // The one work he came for (?work=, from the land's own work).
  const askedWork = useSearchParams()[0].get('work') ?? '';
  const isOnline = useOfflineStatus();
  const { catalogue, error: catalogueError } = useServiceCatalogue();
  const setDraft = useFarmServicesStore((s) => s.setDraft);
  const [providers, setProviders] = useState<NearbyProvider[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [cropNames, setCropNames] = useState<Record<string, LocalNames>>({});
  const [work, setWork] = useState('');
  const [sort, setSort] = useState<SortKey>('near');

  const load = useCallback(async () => {
    setError(null);
    try {
      setProviders(await farmServicesService.providers(family));
    } catch (e) {
      setError(farmServicesErrorMessage(e));
    }
  }, [family]);

  useEffect(() => { if (isOnline && family) void load(); }, [isOnline, family, load]);

  // Names of the crops the nurseries sell, for the store summary line.
  const cropIdsKey = Array.from(new Set((providers ?? []).flatMap((p) => p.store?.crop_ids ?? []))).sort().join(',');
  useEffect(() => {
    if (!cropIdsKey) return;
    let cancelled = false;
    providerWorkspaceService.cropNames(cropIdsKey.split(','))
      .then((names) => { if (!cancelled) setCropNames((current) => ({ ...current, ...names })); })
      .catch(() => { /* the line shows the count alone */ });
    return () => { cancelled = true; };
  }, [cropIdsKey]);

  const familyRow = catalogue?.categories.find((c) => c.code === family && c.parent_code === null);
  const isNursery = family === NURSERY_FAMILY;
  const units = catalogue?.pricingUnits;
  const categoryLabel = useCallback(
    (code: string) => catalogueLabel('category', code, catalogue?.categories.find((c) => c.code === code)?.label_en),
    [catalogue],
  );

  // He came for one work: it is chosen when someone near offers it, else all are shown.
  useEffect(() => {
    if (askedWork && providers?.some((p) => p.services.some((s) => s.category_code === askedWork))) setWork(askedWork);
  }, [askedWork, providers]);

  // The works offered near the farmer, each with the unit most providers charge it in
  // (a request to everyone needs a unit an amount can be given in).
  const works = useMemo(() => {
    const byCode = new Map<string, Map<string, number>>();
    for (const p of providers ?? []) {
      for (const s of p.services) {
        const counts = byCode.get(s.category_code) ?? new Map<string, number>();
        const fixed = !units?.find((u) => u.code === s.pricing_unit)?.is_negotiable;
        if (fixed) counts.set(s.pricing_unit, (counts.get(s.pricing_unit) ?? 0) + 1);
        byCode.set(s.category_code, counts);
      }
    }
    return Array.from(byCode, ([code, counts]) => ({
      code,
      unit: Array.from(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
    }));
  }, [providers, units]);

  const shownServices = useCallback(
    (p: NearbyProvider) => (work ? p.services.filter((s) => s.category_code === work) : p.services),
    [work],
  );

  // "Lowest rate" is offered only when the rates can be compared: one work, charged in one unit.
  const rateComparable = useMemo(() => {
    if (!work) return false;
    const priced = (providers ?? []).flatMap((p) => p.services).filter((s) => s.category_code === work && s.base_rate != null);
    return priced.length > 1 && new Set(priced.map((s) => s.pricing_unit)).size === 1;
  }, [providers, work]);
  const activeSort: SortKey = sort === 'rate' && !rateComparable ? 'near' : sort;

  const shown = useMemo(() => {
    let list = (providers ?? []).filter((p) => isNursery || !work || p.services.some((s) => s.category_code === work));
    if (activeSort === 'free') list = list.filter((p) => p.availability.state === 'AVAILABLE');
    if (activeSort === 'saved') list = list.filter((p) => p.saved);
    const byDistance = (a: NearbyProvider, b: NearbyProvider) => a.distance_km - b.distance_km;
    return [...list].sort((a, b) => {
      if (activeSort === 'rate') {
        const ra = lowestRate(shownServices(a));
        const rb = lowestRate(shownServices(b));
        if (ra != null && rb != null && ra !== rb) return ra - rb;
        if ((ra == null) !== (rb == null)) return ra == null ? 1 : -1;
      }
      if (activeSort === 'rated') {
        const sa = a.rating_count > 0 ? Number(a.rating_average ?? 0) : -1;
        const sb = b.rating_count > 0 ? Number(b.rating_average ?? 0) : -1;
        if (sa !== sb) return sb - sa;
      }
      return byDistance(a, b);
    });
  }, [providers, isNursery, work, activeSort, shownServices]);

  const toggleSaved = async (p: NearbyProvider) => {
    const next = !p.saved;
    const apply = (value: boolean) =>
      setProviders((current) => current?.map((x) => (x.account_id === p.account_id ? { ...x, saved: value } : x)) ?? current);
    hapticFeedback('light');
    setSaveError(null);
    apply(next);
    try {
      apply(await farmServicesService.saveProvider(p.account_id, next));
    } catch (e) {
      apply(!next);
      setSaveError(farmServicesErrorMessage(e));
    }
  };

  const askProvider = (p: NearbyProvider, s: NearbyService) => {
    setDraft({
      kind: 'SERVICE', familyCode: family,
      provider: { accountId: p.account_id, name: p.public_name },
      service: { id: s.id, title: s.title, categoryCode: s.category_code, rate: s.base_rate, unit: s.pricing_unit, currency: s.currency, minCharge: s.min_charge },
    });
    navigate(FARM_SERVICES_ROUTES.ask);
  };

  // Asking everyone: the chosen work, or a choice among the works that have a unit.
  // Work a provider named himself is asked of him alone, never of everyone.
  const askable = works.filter((w) => w.unit && !catalogue?.categories.find((c) => c.code === w.code)?.is_other && (!work || w.code === work)) as { code: string; unit: string }[];
  const askEveryone = () => {
    setDraft({ kind: 'SERVICE', familyCode: family, categories: askable });
    navigate(FARM_SERVICES_ROUTES.ask);
  };
  // Nobody near: his need can still be written down for the provider who joins before that day.
  const familyServices = (catalogue?.categories ?? []).filter((c) => c.parent_code === family && !c.is_other);
  const noteNeed = () => {
    const unit = unitWhenNobodyIsNear(family);
    const first = familyServices.filter((c) => c.code === askedWork);
    setDraft({
      kind: 'SERVICE', familyCode: family,
      categories: [...first, ...familyServices.filter((c) => c.code !== askedWork)].map((c) => ({ code: c.code, unit })),
    });
    navigate(FARM_SERVICES_ROUTES.ask);
  };
  const workName = askedWork && familyServices.some((c) => c.code === askedWork)
    ? categoryLabel(askedWork) : familyLabel(family, familyRow?.label_en);
  const invite = () => {
    const link = publicLink('/');
    sendOnWhatsApp([t('farmServices.invite.text', { work: workName }), link].filter(Boolean).join(' '));
  };
  const heroPicture = servicePicture(work || askedWork || family, family);

  const canAskEveryone = !isNursery && askable.length > 0 && (providers ?? []).filter(takesRequests).length > 1;

  const sortOptions = [
    { value: 'near', label: t('farmServices.sort.near') },
    ...(rateComparable ? [{ value: 'rate', label: t('farmServices.sort.rate') }] : []),
    { value: 'rated', label: t('farmServices.sort.rated') },
    { value: 'free', label: t('farmServices.sort.free') },
    { value: 'saved', label: t('farmServices.sort.saved') },
  ];

  return (
    <ProviderPage
      title={familyRow ? familyLabel(family, familyRow.label_en) : t('farmServices.title')}
      eyebrow={providers && providers.length > 0 ? t('farmServices.providersCount', { count: providers.length }) : undefined}
      backTo={FARM_SERVICES_ROUTES.home}
      pending={!catalogue || (!providers && !error && isOnline)}
      loadError={error ?? catalogueError}
      onRetry={load}
      isOnline={isOnline}
      footer={canAskEveryone ? (
        <PrimaryAction onClick={askEveryone} icon={Send} disabled={!isOnline}>
          {t('farmServices.askAll')}
        </PrimaryAction>
      ) : undefined}
    >
      {catalogue && providers && (
        <div className="space-y-3">
          {providers.length === 0 && (
            <>
              <div className="lf-paint lf-paint-sky px-4 pb-4 pt-4 text-center">
                <img src={heroPicture ?? LAND_PICTURE.field} alt="" className="mx-auto max-h-[190px] w-[82%] object-contain" />
                <h2 className="lf-big pt-1 text-foreground">{t('farmServices.noneTitle')}</h2>
                <p className="lf-lab text-foreground">{workName}</p>
              </div>
              <Panel className="space-y-3 p-4">
                <div>
                  <h2 className="lf-head text-foreground">{t('farmServices.invite.title')}</h2>
                  <p className="lf-cap text-muted-foreground">{t('farmServices.invite.body')}</p>
                </div>
                <Button className="h-14 w-full whitespace-normal rounded-full text-base font-bold" onClick={invite}>
                  <Send className="mr-1.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  {t('farmServices.invite.send')}
                </Button>
              </Panel>
              {!isNursery && familyServices.length > 0 && (
                <button type="button" onClick={noteNeed} className="flex w-full items-center gap-3 rounded-[24px] border border-border bg-card p-3.5 text-left active:scale-[0.99]">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
                    <ClipboardPen className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="lf-head block text-foreground">{t('farmServices.invite.note')}</span>
                    <span className="lf-cap block text-muted-foreground">{t('farmServices.invite.noteSub')}</span>
                  </span>
                  <ArrowRight className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                </button>
              )}
            </>
          )}

          {providers.length > 0 && (
            <div className="space-y-2">
              {!isNursery && works.length > 1 && (
                <PillRow
                  label={t('farmServices.whichWork')}
                  value={work}
                  onChange={setWork}
                  options={[{ value: '', label: t('farmServices.allWork') }, ...works.map((w) => ({ value: w.code, label: categoryLabel(w.code), picture: servicePicture(w.code, family) }))]}
                />
              )}
              {providers.length > 1 && (
                <PillRow label={t('farmServices.sort.label')} value={activeSort} onChange={(v) => setSort(v as SortKey)} options={sortOptions} />
              )}
            </div>
          )}
          <SaveError message={saveError} />

          {providers.length > 0 && shown.length === 0 && (
            <p className="py-6 text-center text-base text-muted-foreground">
              {t(activeSort === 'saved' ? 'farmServices.noneSaved' : 'farmServices.noneFree')}
            </p>
          )}

          {shown.map((p) => {
            const crops = (p.store?.crop_ids ?? []).map((id) => localName(cropNames[id], i18n.language)).filter(Boolean);
            const canAsk = takesRequests(p);
            // His own work on his card; the chosen work when the farmer picked one.
            const cardPicture = work || askedWork || isNursery ? heroPicture : servicePicture(shownServices(p)[0]?.category_code, family);
            return (
              <article key={p.account_id} className="overflow-hidden rounded-[28px] border border-border bg-card">
                <div className="lf-paint-leaf relative flex min-h-[132px] items-end">
                  {cardPicture && <img src={cardPicture} alt="" loading="lazy" className="absolute bottom-0 end-1 h-[124px] w-[62%] object-contain object-right-bottom" />}
                  <button
                    type="button"
                    aria-pressed={!!p.saved}
                    aria-label={t(p.saved ? 'farmServices.unsave' : 'farmServices.save')}
                    disabled={!isOnline}
                    onClick={() => toggleSaved(p)}
                    className={cn(
                      'absolute start-3 top-3 flex h-12 w-12 items-center justify-center rounded-full active:scale-95 disabled:opacity-60',
                      p.saved ? 'bg-primary text-primary-foreground' : 'bg-card text-foreground',
                    )}
                  >
                    <Bookmark className={cn('h-6 w-6', p.saved && 'fill-current')} aria-hidden="true" />
                  </button>
                  {p.jobs_completed > 0 && (
                    <span className="lf-cap relative m-3 inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1 font-bold text-primary">
                      <BadgeCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {t('farmServices.jobsDone', { count: p.jobs_completed })}
                    </span>
                  )}
                </div>
                <div className="space-y-3 p-4">
                <div>
                  <p className="text-lg font-bold leading-tight text-foreground break-words">{p.public_name}</p>
                  <p className="lf-cap flex flex-wrap items-center gap-x-3 text-muted-foreground">
                    {p.rating_count > 0 && p.rating_average != null && (
                      <span className="inline-flex items-center gap-1 font-bold text-foreground">
                        <Star className="h-4 w-4 fill-current text-warning" aria-hidden="true" />
                        {Number(p.rating_average).toFixed(1)} ({p.rating_count})
                      </span>
                    )}
                    {p.rating_average == null && <span className="font-semibold">{t('farmServices.ratings.newProvider')}</span>}
                    <span>{distanceText(p.distance_km)}</span>
                  </p>
                </div>
                <StatusBadge tone={STATE_TONE[p.availability.state]}>{availabilityText(t, p.availability)}</StatusBadge>

                {!isNursery && shownServices(p).map((s) => {
                  const includes = [
                    s.includes_operator ? t('provider.services.includesOperator') : null,
                    s.includes_fuel ? t('provider.services.includesFuel') : null,
                    s.includes_material ? t('provider.services.includesMaterial') : null,
                  ].filter(Boolean);
                  return (
                    <div key={s.id} className="rounded-[22px] bg-muted/60 p-3.5">
                      <p className="lf-lab text-foreground break-words">{s.title}</p>
                      <p className="text-2xl font-extrabold leading-snug text-primary">{serviceRateText(s, catalogue.pricingUnits)}</p>
                      <p className="lf-cap flex flex-wrap gap-x-3 text-foreground">
                        {includes.map((text) => (
                          <span key={text} className="inline-flex items-center gap-1">
                            <Check className="h-4 w-4 text-primary" aria-hidden="true" />{text}
                          </span>
                        ))}
                        {Number(s.min_charge) > 0 && <span>{t('farmServices.minCharge', { amount: formatMoney(Number(s.min_charge), s.currency) })}</span>}
                        {(s.payment_methods ?? []).map((m) => <span key={m} className="text-muted-foreground">{catalogueLabel('paymentMethod', m)}</span>)}
                      </p>
                      {canAsk && (
                        <Button className="mt-2.5 h-14 w-full whitespace-normal rounded-full text-base font-bold" onClick={() => askProvider(p, s)}>
                          {t('farmServices.askThis')}
                          <ArrowRight className="ml-1.5 h-5 w-5 shrink-0" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  );
                })}

                {isNursery && p.store && (
                  <>
                    {p.store.photo_paths.length > 0 && (
                      <div className="grid grid-cols-3 gap-2">
                        {p.store.photo_paths.map((path) => (
                          <img key={path} src={nurseryPhotoUrl(path)} alt="" loading="lazy" className="h-24 w-full rounded-2xl object-cover bg-muted" />
                        ))}
                      </div>
                    )}
                    <p className="text-base text-foreground">
                      {t('farmServices.storePlants', { count: p.store.product_count })}
                      {crops.length > 0 ? ` · ${crops.join(', ')}` : ''}
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate(FARM_SERVICES_ROUTES.store(p.account_id))}
                      className="flex w-full h-14 items-center justify-center gap-2 rounded-full bg-primary text-lg font-bold text-primary-foreground active:scale-[0.99]"
                    >
                      {t('farmServices.openStore')}
                      <ArrowRight className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </>
                )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </ProviderPage>
  );
}
