/**
 * Farm Analytics — what the farmer's crop is costing and likely to bring.
 * Nothing is computed here: figures come from v_land_economics (weekly yield
 * engine) and the land state tables; the date chips only move the NDVI trend.
 */
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useCropNames } from '@/hooks/useCropNames';
import { useYieldUnits } from '@/hooks/useYieldUnits';
import { harvestTotals } from '@/lib/yieldUnit';
import { ArrowLeft, RefreshCw, Layers, Wallet, TrendingUp, ChevronRight, Eye } from 'lucide-react';
import { CropImage } from '@/components/crops/CropImage';
import { Button } from '@/components/ui/button';
import { BusinessSummary } from '@/components/analytics/BusinessSummary';
import { cn } from '@/lib/utils';
import '@/living/living.css';
import { AnalyticsSkeleton } from '@/components/skeletons';
import { useAnalyticsData, type DateRange } from '@/hooks/useAnalyticsData';
import { LandSelectorRail } from '@/components/analytics/LandSelectorRail';
import {
  MoneyHarvestCard, FieldConditionCard, WaterCard, WatchCard, SoilHealthCard, DisclaimerCard,
} from '@/components/analytics/AnalyticsSections';
import { FarmMixCard, GreennessCard, GreennessSpark, WorkCard, WorkBar, EstimateNotReady } from '@/components/analytics/FarmCharts';
import { aggregateFarm } from '@/lib/analytics/reportEngine';
import { formatMoney, formatNumber, formatRange, latnLocale } from '@/lib/analytics/formulas';

/** Dates as "1 Dec 2026" in the app language. */
const DAY = { day: 'numeric', month: 'short', year: 'numeric' } as const;

const RANGES: DateRange[] = ['7d', '30d', 'season', '1y'];

export default function Analytics() {
  const { t, i18n } = useTranslation();
  const cropNameOf = useCropNames();
  const unitOf = useYieldUnits();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [range, setRange] = useState<DateRange>(RANGES.includes(params.get('range') as DateRange) ? params.get('range') as DateRange : '30d');
  const selectedLandId = params.get('land') || 'all';
  const locale = latnLocale(i18n.language);

  const { data, isLoading, isError, refetch, isFetching } = useAnalyticsData(range);

  const setSelected = (id: string | 'all') => {
    const next = new URLSearchParams(params);
    if (id === 'all') next.delete('land'); else next.set('land', id);
    setParams(next, { replace: true });
  };
  const setRangeAndUrl = (r: DateRange) => {
    setRange(r);
    const next = new URLSearchParams(params);
    next.set('range', r);
    setParams(next, { replace: true });
  };

  const perLand = useMemo(() => data?.perLand ?? [], [data?.perLand]);
  const aggregate = data?.aggregate ?? aggregateFarm([]);
  const scope = useMemo(() => (selectedLandId === 'all' ? null : perLand.find((a) => a.land.id === selectedLandId) ?? null), [selectedLandId, perLand]);

  if (isLoading) return <AnalyticsSkeleton />;
  if (isError) return <main className="space-y-3 p-4" role="alert">
    <h1 className="text-lg font-semibold">{t('analytics.title')}</h1>
    <p className="text-sm text-muted-foreground">{t('analytics.business.error')}</p>
    <Button variant="surface" onClick={() => refetch()}><RefreshCw />{t('common.retry', 'Retry')}</Button>
  </main>;
  const missing = new Set(data?.unavailable ?? []);
  const scopeStart = range === 'season' && scope ? data?.schedules.find(s => s.id === scope.land.active_schedule_id)?.sowing_date ?? data?.until : data?.since;
  const scopedRows = (data?.transactions ?? []).filter(r => (!scope || r.land_id === scope.land.id) && r.transaction_date >= (scopeStart ?? ''));
  const outcomes = (data?.schedules ?? []).filter(s => (!scope || s.land_id === scope.land.id)
    && !!s.actual_harvest_date && s.actual_harvest_date >= (scopeStart ?? '') && s.actual_harvest_date <= (data?.until ?? ''));
  const updated = scope ? scope.economics?.computed_at : data?.computedAt;

  const harvestText = (lands: typeof perLand) => harvestTotals(lands.map(({ economics: e }) => ({
    low: e?.predicted_total_low_qtl ?? null, high: e?.predicted_total_high_qtl ?? null, unit: unitOf(e?.crop_code),
  }))).map((h) => `${formatRange(h.low, h.high, 1, locale)} ${t(`analytics.units.${h.unit}`)}`).join(' + ') || '—';
  const incomeValue = scope
    ? (scope.economics?.income_low != null ? `${formatMoney(scope.economics.income_low, locale)} – ${formatMoney(scope.economics.income_high, locale)}` : '—')
    : (aggregate.incomeLow != null ? `${formatMoney(aggregate.incomeLow, locale)} – ${formatMoney(aggregate.incomeHigh, locale)}` : '—');
  const areaValue = `${formatNumber(scope ? scope.land.area_acres : perLand.some(a => a.land.area_acres == null) ? null : aggregate.totalAreaAcres, 1, locale)} ${t('analytics.units.acre', 'ac')}`;

  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-20 border-b border-border bg-background">
        <div className="lf-pagebar flex items-center gap-1 pb-1.5 pl-1 pr-3 pt-[calc(var(--safe-top)+0.375rem)]">
          <Button variant="quiet" type="button" onClick={() => navigate(-1)} aria-label={t('common.back', 'Back')}
            className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-foreground hover:bg-muted">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="lf-lab truncate text-foreground">{t('analytics.title', 'Farm Analytics')}</h1>
            <p className="lf-cap truncate text-muted-foreground">
              {scope ? scope.land.name : t('analytics.all_farm', 'All Farm')} · {areaValue}
              {updated && ` · ${t('analytics.economics.updated_on', 'Updated {{date}}', { date: new Date(updated).toLocaleDateString(locale, DAY) })}`}
            </p>
          </div>
          <Button variant="quiet" type="button" onClick={() => refetch()} disabled={isFetching} aria-label={t('common.refresh', 'Refresh')}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-background text-foreground">
            <RefreshCw className={cn('h-5 w-5', isFetching && 'animate-spin')} />
          </Button>
        </div>
      </header>

      <main className="space-y-3 px-[var(--lf-gut)] pb-nav-safe pt-3">
        <LandSelectorRail perLand={perLand} selectedId={selectedLandId} onSelect={setSelected} cropsUnavailable={missing.has('schedules')} totalAreaAcres={perLand.some(a => a.land.area_acres == null) ? null : aggregate.totalAreaAcres} />

        {missing.size > 0 && <p role="status" className="text-xs text-destructive">{t('analytics.business.partial')}</p>}
            <div className="grid grid-cols-4 gap-1 rounded-full border border-border bg-muted p-1" role="group">
              {RANGES.map((r) => (
                <Button variant="quiet" key={r} type="button" aria-pressed={range === r} onClick={() => setRangeAndUrl(r)}
                  className={cn('h-10 min-w-0 truncate rounded-full px-1 lf-cap font-semibold transition-colors', range === r ? 'bg-background text-foreground ring-1 ring-border' : 'text-muted-foreground')}>
                  {t(`analytics.range.${r === '1y' ? 'year' : r}`, r)}
                </Button>
              ))}
            </div>

        {!scope && <FarmMixCard perLand={perLand} />}

        {/* Money and harvest: shown as figures only when the yield engine has an estimate; otherwise one line says it is being prepared */}
        {!scope && (aggregate.landsWithEstimate > 0 ? (
          <div className="grid grid-cols-2 gap-2">
            <KpiTile wide icon={<TrendingUp className="h-5 w-5" aria-hidden />} label={t('analytics.economics.expected_harvest', 'Expected harvest')}
              value={harvestText(perLand)} />
            <KpiTile wide icon={<Wallet className="h-5 w-5" aria-hidden />} label={t('analytics.economics.expected_income', 'Expected income')}
              value={incomeValue === '—' ? t('analytics.economics.price_not_available', 'price not available yet') : incomeValue} />
            <p className="col-span-2 lf-cap text-muted-foreground">{t('analytics.business.coverage', { count: aggregate.landsWithEstimate, total: perLand.length })}</p>
          </div>
        ) : perLand.length > 0 && !missing.has('economics') ? <EstimateNotReady /> : null)}

        {perLand.length === 0 ? (
          <div className="rounded-[var(--lf-r)] border border-dashed border-border bg-card px-4 py-8 text-center">
            <p className="lf-cap text-muted-foreground">{t('analytics.empty.message', 'Add land and start tracking activities to see analytics.')}</p>
          </div>
        ) : scope ? (
          <div className="space-y-3">
            {!missing.has('economics') && (scope.economics && (scope.economics.predicted_total_qtl != null || scope.economics.spent_rows > 0 || scope.economics.estimate_rows > 0)
              ? <MoneyHarvestCard a={scope} /> : <EstimateNotReady />)}
            {!missing.has('farmState') && <FieldConditionCard a={scope} />}
            {!missing.has('ndvi') && <GreennessCard perLand={[scope]} single />}
            {!missing.has('tasks') && !missing.has('schedules') && <WorkCard perLand={[scope]} tasks={data?.tasks ?? []} />}
            {!missing.has('weather') && <WaterCard a={scope} />}
            {!missing.has('decisions') && <WatchCard a={scope} onOpen={() => navigate('/app/home')} />}
            {!missing.has('soil') && <SoilHealthCard a={scope} />}
            <Button variant="quiet" type="button" onClick={() => navigate(`/app/lands/${scope.land.id}/ndvi`)}
              className="min-h-12 w-full rounded-full border border-primary/40 bg-primary/10 px-4 py-2 lf-lab text-primary">
              {t('analytics.field.open_satellite', 'See the field from the satellite')}
            </Button>
            {data && !(range === 'season' && aggregate.activeCrops === 0) && <BusinessSummary key={selectedLandId + range} rows={scopedRows} outcomes={outcomes} since={scopeStart ?? data.since} until={data.until} unavailable={missing.has('transactions')} outcomesUnavailable={missing.has('schedules')} landNames={Object.fromEntries(perLand.map(a => [a.land.id, a.land.name]))} />}
            {range === 'season' && aggregate.activeCrops === 0 && <p className="text-sm text-muted-foreground">{t('analytics.business.no_cycle')}</p>}
            <DisclaimerCard />
          </div>
        ) : (
          <div className="space-y-3">
            {!missing.has('ndvi') && <GreennessCard perLand={perLand} />}
            {!missing.has('tasks') && !missing.has('schedules') && <WorkCard perLand={perLand} tasks={data?.tasks ?? []} />}
            <h2 className="lf-lab pt-1 text-foreground">{t('analytics.charts.each_land', 'Each field')}</h2>
            {perLand.map((a) => {
              const e = a.economics;
              const c = a.farmState?.canopy;
              const cropId = a.land.current_crop_id ?? null;
              const crop = missing.has('schedules') ? '—' : a.land.current_crop ? cropNameOf(a.land.current_crop, cropId) : t('analytics.no_crop_short', 'fallow');
              return (
                <div key={a.land.id} role="button" tabIndex={0}
                  onClick={() => setSelected(a.land.id)}
                  onKeyDown={(ev) => { if (ev.key === 'Enter') setSelected(a.land.id); }}
                  className="rounded-[var(--lf-r)] border border-border bg-card p-3 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <div className="flex items-center gap-3">
                    {cropId ? (
                      <CropImage thumbOnly cropId={cropId} cropName={crop} className="h-12 w-12 rounded-2xl border border-border text-xl" />
                    ) : (
                      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-border bg-muted text-muted-foreground"><Layers className="h-5 w-5" aria-hidden /></span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="lf-lab break-words text-foreground">{a.land.name}</p>
                      <p className="lf-cap break-words text-muted-foreground">
                        {crop} · {formatNumber(a.land.area_acres ?? 0, 1, locale)} {t('analytics.units.acre', 'ac')}
                      </p>
                    </div>
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
                  </div>
                  {e?.predicted_total_qtl != null && (
                    <p className="mt-2.5 flex flex-wrap items-baseline justify-between gap-x-2 rounded-2xl bg-primary/5 px-3 py-2">
                      <span className="lf-cap text-muted-foreground">{t('analytics.economics.expected_harvest', 'Expected harvest')}</span>
                      <span className="lf-lab text-foreground">{harvestText([a])}</span>
                    </p>
                  )}
                  {a.ndviTrend.length > 1 && (
                    <div className="mt-2 flex items-center gap-2">
                      <span className="lf-cap w-16 shrink-0 text-muted-foreground">{t('analytics.field.growth', 'Growth')}</span>
                      <div className="min-w-0 flex-1"><GreennessSpark points={a.ndviTrend} /></div>
                      {c?.vs_expected && (
                        <span className={cn('lf-cap shrink-0 rounded-full px-2 py-0.5 font-semibold', c.vs_expected === 'below' ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary')}>
                          {c.vs_expected === 'below' ? t('analytics.canopy.below') : c.vs_expected === 'above' ? t('analytics.canopy.above') : t('analytics.canopy.within')}
                        </span>
                      )}
                    </div>
                  )}
                  {!missing.has('tasks') && !missing.has('schedules') && a.tasks.total > 0 && (
                    <div className="mt-2 space-y-1">
                      <p className="lf-cap flex justify-between gap-2 text-muted-foreground" style={{ fontVariantNumeric: 'tabular-nums' }}>
                        <span>{t('analytics.completion', 'Tasks')}</span>
                        <span><span className="font-bold text-foreground">{a.tasks.completed}/{a.tasks.total}</span>{a.tasks.delayed > 0 && <span className="text-destructive"> · {t('analytics.delayed', 'Delayed')} {a.tasks.delayed}</span>}</span>
                      </p>
                      <WorkBar done={a.tasks.completed} late={a.tasks.delayed} pending={a.tasks.pending} />
                    </div>
                  )}
                  {!missing.has('decisions') && a.watch.count > 0 && (
                    <p className="lf-cap mt-2 inline-flex items-center gap-1.5 rounded-full bg-warning/15 px-2.5 py-1 font-semibold text-foreground">
                      <Eye size={14} aria-hidden />{t('analytics.watch.title', 'Things to watch')}: {a.watch.count}
                    </p>
                  )}
                </div>
              );
            })}
            {data && !(range === 'season' && aggregate.activeCrops === 0) && <BusinessSummary key={selectedLandId + range} rows={scopedRows} outcomes={outcomes} since={scopeStart ?? data.since} until={data.until} unavailable={missing.has('transactions')} outcomesUnavailable={missing.has('schedules')} landNames={Object.fromEntries(perLand.map(a => [a.land.id, a.land.name]))} />}
            {range === 'season' && aggregate.activeCrops === 0 && <p className="text-sm text-muted-foreground">{t('analytics.business.no_cycle')}</p>}
            <DisclaimerCard />
          </div>
        )}
      </main>
    </div>
  );
}

function KpiTile({ icon, label, value, wide }: { icon: React.ReactNode; label: string; value: string; wide?: boolean }) {
  return (
    <div className={cn('flex min-w-0 items-center gap-2.5 rounded-[var(--lf-r)] border border-border bg-card p-3', wide && 'col-span-2')}>
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">{icon}</div>
      <div className="min-w-0">
        <p className="lf-cap text-muted-foreground">{label}</p>
        <p className={cn('break-words text-foreground', wide ? 'lf-head' : 'lf-lab')}>{value}</p>
      </div>
    </div>
  );
}

function Mini({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="min-w-0 rounded-2xl bg-muted/50 p-2">
      <p className="lf-cap break-words text-muted-foreground">{label}</p>
      <p className={cn('lf-cap break-words font-bold', warn ? 'text-destructive' : 'text-foreground')}>{value}</p>
    </div>
  );
}
