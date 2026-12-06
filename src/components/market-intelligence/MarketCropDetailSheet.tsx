import { useTranslation } from 'react-i18next';
import { useEffect, useMemo, useState } from 'react';
import {
  Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription,
} from '@/components/ui/drawer';
import { TrendChart } from '@/components/charts/TrendChart';
import { useCropNames } from '@/hooks/useCropNames';
import { TrendingUp, TrendingDown, Minus, Loader2, Package, MapPin } from 'lucide-react';
import type { MarketPrice, HistoricalComparison, AIAnalysis } from '@/hooks/useMarketPriceIntelligence';
import { AISellingAdvisor } from './AISellingAdvisor';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type Period = 'week' | 'month' | 'year';
const PERIOD_LABEL: Record<Period, string> = { week: 'market.ui.days_7', month: 'market.ui.days_30', year: 'market.ui.year_1' };

const rupee = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const modalOf = (p: Partial<MarketPrice>) => Number(p.modal_price || p.price_per_unit || 0);

/** Aggregate many mandi rows into one point per day (avg modal + min/max band). */
export function aggregateDaily(rows: Partial<MarketPrice>[]) {
  const byDate = new Map<string, { sum: number; n: number; min: number; max: number }>();
  for (const r of rows) {
    const m = modalOf(r);
    if (!r.price_date || m <= 0) continue;
    const lo = Number(r.min_price || m);
    const hi = Number(r.max_price || m);
    const e = byDate.get(r.price_date) || { sum: 0, n: 0, min: Infinity, max: 0 };
    e.sum += m; e.n += 1; e.min = Math.min(e.min, lo); e.max = Math.max(e.max, hi);
    byDate.set(r.price_date, e);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, e]) => ({
      date,
      label: new Date(date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
      price: Math.round(e.sum / e.n),
      band: [Math.round(e.min), Math.round(e.max)] as [number, number],
    }));
}

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  price: MarketPrice | null;
  allPrices: MarketPrice[];
  historicalData: HistoricalComparison;
  historicalCrop: string | null;
  aiAnalysis: AIAnalysis | null;
  isLoading: boolean;
  onLoadHistory: (crop: string) => void;
  onGetAdvice: (crop: string) => void;
}

const EMPTY_HISTORY: HistoricalComparison = {};

export function MarketCropDetailSheet({
  open, onOpenChange, price, allPrices, historicalData, historicalCrop, aiAnalysis, isLoading, onLoadHistory, onGetAdvice,
}: Props) {
  const { t, i18n } = useTranslation();
  const nameOf = useCropNames();
  const dayText = (iso: string) => new Intl.DateTimeFormat(`${i18n.language || 'en'}-u-nu-latn`, { day: 'numeric', month: 'short' }).format(new Date(iso));
  const [period, setPeriod] = useState<Period>('month');
  const crop = price?.crop_name || '';
  // Never render another crop's history under this crop's name.
  const cropHistory = historicalCrop === crop ? historicalData : EMPTY_HISTORY;

  useEffect(() => {
    if (open && crop) onLoadHistory(crop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, crop]);

  // Mandi feeds can lag; jump to the shortest period that actually has a trend.
  useEffect(() => {
    const has = (k: Period) => aggregateDaily(cropHistory[k]?.data || []).length >= 2;
    if (!has(period)) {
      const best = (['month', 'week', 'year'] as Period[]).find(has);
      if (best) setPeriod(best);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cropHistory]);

  const series = useMemo(() => aggregateDaily(cropHistory[period]?.data || []), [cropHistory, period]);
  const first = series[0]?.price || 0;
  const last = series[series.length - 1]?.price || 0;
  const change = first > 0 ? ((last - first) / first) * 100 : 0;
  const trend = Math.abs(change) < 1 ? 'stable' : change > 0 ? 'up' : 'down';

  const mandis = useMemo(() => {
    const latest = new Map<string, MarketPrice>();
    for (const p of allPrices) {
      if (p.crop_name !== crop) continue;
      const prev = latest.get(p.market_location);
      if (!prev || p.price_date > prev.price_date) latest.set(p.market_location, p);
    }
    return [...latest.values()].sort((a, b) => modalOf(b) - modalOf(a)).slice(0, 6);
  }, [allPrices, crop]);

  if (!price) return null;
  const modal = modalOf(price);
  const lo = Number(price.min_price || modal);
  const hi = Number(price.max_price || modal);
  const pos = hi > lo ? ((modal - lo) / (hi - lo)) * 100 : 50;
  const unit = price.unit || t('market.ui.quintal');

  const TrendIcon = trend === 'up' ? TrendingUp : trend === 'down' ? TrendingDown : Minus;
  const trendCls = trend === 'up' ? 'bg-success/15 text-success' : trend === 'down' ? 'bg-destructive/15 text-destructive' : 'bg-muted text-muted-foreground';
  const trendText = trend === 'up' ? t('market.ui.trend_up') : trend === 'down' ? t('market.ui.trend_down') : t('market.ui.trend_flat');

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[92dvh] bg-background">
        <div className="overflow-y-auto px-4 pb-8">
          <DrawerHeader className="px-0 text-left">
            <DrawerTitle className="text-xl font-bold">{nameOf(crop)}{price.variety ? ` • ${price.variety}` : ''}</DrawerTitle>
            <DrawerDescription className="flex flex-wrap items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-primary" /> {price.market_location} • {price.price_date ? dayText(price.price_date) : ""}
            </DrawerDescription>
          </DrawerHeader>

          {/* Big price + gauge */}
          <div className="border-b border-border pb-4 space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="lf-cap text-muted-foreground">{t('market.ui.modal_rate')}</p>
                <p className="flex flex-wrap items-baseline gap-1 text-3xl font-extrabold tabular-nums text-foreground">{rupee(modal)}<span className="text-sm font-medium text-muted-foreground"> / {unit}</span></p>
              </div>
              {price.arrival != null && (
                <div className="text-right">
                  <p className="lf-cap text-muted-foreground flex items-center gap-1 justify-end"><Package className="w-3.5 h-3.5" /> {t('market.ui.arrivals')}</p>
                  <p className="text-base font-bold tabular-nums">{Number(price.arrival).toLocaleString('en-IN')} {unit}</p>
                </div>
              )}
            </div>
            <div>
              <div className="relative h-2.5 rounded-full bg-muted">
                <div className="absolute -top-1 h-[18px] w-[18px] rounded-full bg-primary border-2 border-background" style={{ left: `calc(${pos}% - 9px)` }} />
              </div>
              <div className="flex justify-between lf-cap mt-1.5 tabular-nums">
                <span className="text-muted-foreground">{t('market.ui.min')} <b className="text-foreground">{rupee(lo)}</b></span>
                <span className="text-muted-foreground">{t('market.ui.max')} <b className="text-foreground">{rupee(hi)}</b></span>
              </div>
            </div>
          </div>

          {/* Trend chart */}
          <div className="mt-4 border-b border-border pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-bold">{t('market.ui.chart_title')}</h3>
              {series.length > 1 && (
                <span className={cn('flex items-center gap-1 px-2 py-1 rounded-2xl lf-cap font-semibold', trendCls)}>
                  <TrendIcon className="w-3.5 h-3.5" /> {change > 0 ? '+' : ''}{change.toFixed(1)}%
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-muted mb-3">
              {(Object.keys(PERIOD_LABEL) as Period[]).map((p) => (
                <Button variant="quiet" key={p} type="button" onClick={() => setPeriod(p)} aria-pressed={period === p}
                  className={cn('h-11 rounded-2xl px-2 lf-cap font-semibold', period === p ? 'bg-card text-foreground' : 'text-muted-foreground')}>
                  {t(PERIOD_LABEL[p])}
                </Button>
              ))}
            </div>
            {isLoading && series.length === 0 ? (
              <div className="h-48 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
            ) : series.length < 2 ? (
              <p className="h-32 flex items-center justify-center text-sm text-muted-foreground text-center">{t('market.ui.not_enough')}</p>
            ) : (
              <>
                <TrendChart
                  points={series.map((d) => ({ label: dayText(d.date), value: d.price, low: d.band[0], high: d.band[1] }))}
                  format={rupee}
                  ariaLabel={t('market.ui.chart_title')}
                />
                <p className="lf-cap text-muted-foreground mt-2">{trendText} • {t('market.ui.chart_legend')}</p>
              </>
            )}
          </div>

          {/* Mandi comparison */}
          {mandis.length > 1 && (
            <div className="mt-4 border-b border-border pb-4">
              <h3 className="text-sm font-bold mb-1">{t('market.ui.which_market')}</h3>
              <p className="lf-cap text-muted-foreground mb-3">{t('market.ui.top_is_best')}</p>
              <ul className="space-y-2">
                {mandis.map((m, i) => {
                  const top = modalOf(mandis[0]) || 1;
                  return (
                    <li key={m.market_location}>
                      <p className="flex items-baseline justify-between gap-2">
                        <span className="lf-cap min-w-0 truncate text-foreground">{m.market_location}</span>
                        <b className="lf-cap shrink-0 tabular-nums text-foreground">{rupee(modalOf(m))}</b>
                      </p>
                      <span className="mt-0.5 block h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                        <span className={cn('block h-full rounded-full', i === 0 ? 'bg-success' : 'bg-primary/50')} style={{ width: `${Math.max(4, (modalOf(m) / top) * 100)}%` }} />
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* AI advice */}
          <div className="mt-4">
            <AISellingAdvisor analysis={aiAnalysis} selectedCrop={crop} isLoading={isLoading} onGetAdvice={() => onGetAdvice(crop)} embedded />
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
