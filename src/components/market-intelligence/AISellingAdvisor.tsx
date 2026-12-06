import { useTranslation } from 'react-i18next';
import { AIAnalysis } from '@/hooks/useMarketPriceIntelligence';
import { Button } from '@/components/ui/button';
import { Brain, TrendingUp, TrendingDown, Minus, MapPin, Loader2, CalendarRange, Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useCropNames } from '@/hooks/useCropNames';

interface AISellingAdvisorProps {
  analysis: AIAnalysis | null;
  selectedCrop?: string;
  isLoading: boolean;
  onGetAdvice: () => void;
  embedded?: boolean;
}

const NUM = { fontFamily: 'Inter, system-ui, sans-serif' } as const;
const rupee = (v: number) => `₹${Math.round(v).toLocaleString('en-IN')}`;

/**
 * The selected crop's price record, read for the farmer: the typical rate of every month as bars
 * (highest and lowest month marked, months without data shown as gaps), the latest 7-day direction,
 * and where the rate is highest now. Every number is calculated on the server from stored prices;
 * the AI model only writes the short explanation. The card also says how much record stands behind it.
 */
export function AISellingAdvisor({ analysis, selectedCrop, isLoading, onGetAdvice, embedded = false }: AISellingAdvisorProps) {
  const { t, i18n } = useTranslation();
  const nameOf = useCropNames();
  const locale = `${i18n.language || 'en'}-u-nu-latn`;
  const monthText = (iso: string, withYear = false) => new Intl.DateTimeFormat(locale, withYear ? { month: 'short', year: '2-digit' } : { month: 'short' }).format(new Date(`${iso.slice(0, 7)}-01T00:00:00`));
  const dayText = (iso: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));

  if (!selectedCrop) {
    return (
      <div className="py-6 text-center">
        <Brain className="mx-auto mb-2 h-10 w-10 text-muted-foreground" aria-hidden />
        <p className="lf-lab font-normal text-muted-foreground">{t('market.ui.pick_crop')}</p>
      </div>
    );
  }

  const ask = (
    <Button onClick={onGetAdvice} disabled={isLoading} variant={analysis ? 'outline' : 'default'} className="h-12 w-full gap-2 rounded-full text-base font-semibold">
      {isLoading ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Brain className="h-5 w-5" aria-hidden />}
      {analysis ? t('market.ui.analyse_again') : t('market.analysis.start', { crop: nameOf(selectedCrop) })}
    </Button>
  );

  if (!analysis) {
    return (
      <div className="space-y-3 py-2">
        <p className="lf-cap text-muted-foreground">{t('market.analysis.what')}</p>
        {ask}
      </div>
    );
  }

  // An answer in the old shape (server not updated yet) or a crop with no stored prices.
  if (analysis.kind !== 'profile' || analysis.empty || !analysis.months?.length) {
    return (
      <div className="space-y-3 py-2">
        <p className="lf-lab flex items-start gap-2 font-normal text-muted-foreground"><Info className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />{t('market.analysis.not_ready')}</p>
        {ask}
      </div>
    );
  }

  const { months, bestMonth, weakMonth, recent, bestMarkets = [], coverage, unit } = analysis;
  // every calendar month of the record in order, gaps included
  const span: Array<{ key: string; row: (typeof months)[number] | null }> = [];
  if (coverage?.from && coverage?.to) {
    const have = new Map(months.map((m) => [m.month.slice(0, 7), m]));
    const cur = new Date(`${coverage.from.slice(0, 7)}-01T00:00:00Z`);
    const end = new Date(`${coverage.to.slice(0, 7)}-01T00:00:00Z`);
    while (cur <= end && span.length < 60) { const k = cur.toISOString().slice(0, 7); span.push({ key: k, row: have.get(k) ?? null }); cur.setUTCMonth(cur.getUTCMonth() + 1); }
  }
  const top = Math.max(...months.map((m) => m.median), 1);
  const minDays = analysis.minDaysForRanking ?? 0;
  const DirIcon = recent?.direction === 'up' ? TrendingUp : recent?.direction === 'down' ? TrendingDown : Minus;
  const dirText = recent?.direction === 'up' ? t('market.ui.trend_up') : recent?.direction === 'down' ? t('market.ui.trend_down') : t('market.ui.trend_flat');

  return (
    <div className={cn('space-y-4', !embedded && 'py-1')}>
      {analysis.summary && <p className="lf-lab rounded-2xl bg-primary/5 p-3 font-normal leading-relaxed text-foreground">{analysis.summary}</p>}

      {/* Month by month */}
      <section aria-label={t('market.analysis.month_title')}>
        <h4 className="lf-lab flex items-center gap-2 text-foreground"><CalendarRange className="h-5 w-5 text-primary" aria-hidden />{t('market.analysis.month_title')}</h4>
        <p className="lf-cap text-muted-foreground">{t('market.analysis.month_hint', { unit: unit || t('market.ui.quintal') })}</p>
        <ul className="mt-2 space-y-1">
          {span.slice(-24).map(({ key, row }) => {
            const isBest = !!row && bestMonth?.month.slice(0, 7) === key;
            const isWeak = !!row && weakMonth?.month.slice(0, 7) === key;
            const thin = !!row && row.days < minDays;
            return (
              <li key={key} className="grid items-center gap-2" style={{ gridTemplateColumns: '4.25rem minmax(0, 1fr) 3.75rem' }}>
                <span className={cn('lf-cap truncate', row ? 'text-foreground' : 'text-muted-foreground', (isBest || isWeak) && 'font-bold')}>{monthText(key, true)}</span>
                <span className="block h-3 overflow-hidden rounded-full bg-muted/60" aria-hidden>
                  {row && <span className={cn('block h-full rounded-full', isBest ? 'bg-success' : isWeak ? 'bg-warning' : thin ? 'bg-primary/25' : 'bg-primary/60')} style={{ width: `${Math.max(4, (row.median / top) * 100)}%` }} />}
                </span>
                <span className={cn('lf-cap text-right', row ? 'text-foreground' : 'text-muted-foreground', (isBest || isWeak) && 'font-bold')} style={row ? NUM : undefined}>{row ? rupee(row.median) : t('market.analysis.no_data')}</span>
              </li>
            );
          })}
        </ul>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {bestMonth && (
            <div className="rounded-2xl border border-success/40 bg-success/10 p-2.5">
              <p className="lf-cap text-foreground">{t('market.analysis.best_month')}</p>
              <p className="lf-lab text-foreground">{monthText(bestMonth.month, true)} · <span style={NUM}>{rupee(bestMonth.median)}</span></p>
              <p className="lf-cap text-muted-foreground">{t('market.analysis.days', { count: bestMonth.days })}</p>
            </div>
          )}
          {weakMonth && (
            <div className="rounded-2xl border border-warning/40 bg-warning/10 p-2.5">
              <p className="lf-cap text-foreground">{t('market.analysis.weak_month')}</p>
              <p className="lf-lab text-foreground">{monthText(weakMonth.month, true)} · <span style={NUM}>{rupee(weakMonth.median)}</span></p>
              <p className="lf-cap text-muted-foreground">{t('market.analysis.days', { count: weakMonth.days })}</p>
            </div>
          )}
        </div>
        {!bestMonth && <p className="lf-cap mt-2 text-muted-foreground">{t('market.analysis.too_thin')}</p>}
      </section>

      {/* Latest direction */}
      {recent?.last7Avg != null && (
        <section className="flex items-center gap-3 rounded-2xl border border-border p-3">
          <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-2xl', recent.direction === 'up' ? 'bg-success/15 text-success' : recent.direction === 'down' ? 'bg-destructive/15 text-destructive' : 'bg-muted text-muted-foreground')}><DirIcon className="h-5 w-5" aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <p className="lf-lab text-foreground">{recent.direction ? dirText : t('market.analysis.recent_title')}</p>
            <p className="lf-cap text-muted-foreground">
              {t('market.analysis.recent_title')}: <b className="text-foreground" style={NUM}>{rupee(recent.last7Avg)}</b>
              {recent.prev7Avg != null && recent.changePct != null && <> · {t('market.analysis.vs_prev', { pct: `${recent.changePct > 0 ? '+' : ''}${recent.changePct}` })}</>}
            </p>
          </div>
        </section>
      )}

      {/* Best markets now */}
      {bestMarkets.length > 0 && (
        <section>
          <h4 className="lf-lab flex items-center gap-2 text-foreground"><MapPin className="h-5 w-5 text-primary" aria-hidden />{t('market.ui.best_markets')}</h4>
          <ul className="mt-1.5 space-y-1.5">
            {bestMarkets.map((m, i) => (
              <li key={m.market} className="flex items-center gap-2 rounded-2xl bg-muted/50 px-3 py-2">
                <span className={cn('grid h-6 w-6 shrink-0 place-items-center rounded-full lf-cap font-bold', i === 0 ? 'bg-success text-success-foreground' : 'bg-card text-foreground')} style={NUM}>{i + 1}</span>
                <span className="lf-cap min-w-0 flex-1 break-words text-foreground">{m.market}</span>
                <b className="lf-cap shrink-0 text-foreground" style={NUM}>{rupee(m.price)}</b>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* How much record stands behind this */}
      {coverage?.from && coverage?.to && (
        <p className="lf-cap flex items-start gap-2 rounded-2xl border border-border p-3 text-muted-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            {t('market.analysis.coverage', { from: dayText(coverage.from), to: dayText(coverage.to), months: coverage.monthsWithData, missing: coverage.missingMonths?.length ?? 0 })}
            {(coverage.seasonsCovered ?? 0) < 3 && <> {t('market.analysis.one_year_note')}</>}
          </span>
        </p>
      )}

      {ask}
    </div>
  );
}
