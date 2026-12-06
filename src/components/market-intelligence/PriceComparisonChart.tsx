import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HistoricalComparison } from '@/hooks/useMarketPriceIntelligence';
import { Button } from '@/components/ui/button';
import { BarChart3, TrendingUp, TrendingDown, Minus, RefreshCw, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TrendChart } from '@/components/charts/TrendChart';

interface PriceComparisonChartProps {
  historicalData: HistoricalComparison;
  selectedCrop?: string;
  isLoading: boolean;
  onFetchComparison: () => void;
  embedded?: boolean;
}

export function PriceComparisonChart({
  historicalData,
  selectedCrop,
  isLoading,
  onFetchComparison,
  embedded = false,
}: PriceComparisonChartProps) {
  const { t, i18n } = useTranslation();
  const [activePeriod, setActivePeriod] = useState<'week' | 'month' | 'year'>('week');

  const periodData = historicalData[activePeriod];
  const stats = periodData?.stats;
  // Price as stored for each day; the day's lowest and highest rate make the shaded band when both are there.
  const dayText = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : new Intl.DateTimeFormat(`${i18n.language || 'en'}-u-nu-latn`, { day: 'numeric', month: 'short' }).format(d);
  };
  const rupees = (v: number) => `₹${Math.round(v).toLocaleString('en-IN')}`;
  const chartData =
    // oldest day on the left, newest on the right, whatever order the rows arrive in
    [...(periodData?.data ?? [])].sort((x, y) => String(x.price_date ?? '').localeCompare(String(y.price_date ?? ''))).map((d) => ({
      label: dayText(d.price_date),
      value: Number(d.modal_price || d.price_per_unit || 0),
      low: d.min_price ?? null,
      high: d.max_price ?? null,
    })) || [];

  const getTrendIcon = () => {
    if (!stats) return <Minus className="w-4 h-4" />;
    if (stats.trend === 'up') return <TrendingUp className="w-4 h-4 text-success" />;
    if (stats.trend === 'down') return <TrendingDown className="w-4 h-4 text-destructive" />;
    return <Minus className="w-4 h-4 text-warning" />;
  };

  if (!selectedCrop) {
    return (
      <div className="text-center py-8">
        <BarChart3 className="w-10 h-10 mx-auto text-muted-foreground/40 mb-2" />
        <p className="text-sm font-semibold mb-1">
          {t('market.intelligence.selectCropFirst', 'Select a Crop')}
        </p>
        <p className="lf-cap text-muted-foreground">
          {t(
            'market.intelligence.selectCropFirstDesc',
            'Choose a crop to view historical price comparison',
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Header */}
      {!embedded && (
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">{selectedCrop}</h3>
          </div>
          <Button
            onClick={onFetchComparison}
            variant="surface"
            size="icon"
            className="h-11 w-11 rounded-full"
            aria-label={t('market.intelligence.refresh')}
            disabled={isLoading}
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
          </Button>
        </div>
      )}

      {/* Period segmented control */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-muted">
        {(['week', 'month', 'year'] as const).map((p) => (
          <Button
            variant="quiet"
            key={p}
            onClick={() => setActivePeriod(p)}
            aria-pressed={activePeriod === p}
            className={cn(
              'h-11 rounded-2xl px-2 lf-cap font-semibold transition-colors',
              activePeriod === p
                ? 'bg-card text-foreground'
                : 'text-muted-foreground',
            )}
          >
            {t(`market.intelligence.${p}`)}
          </Button>
        ))}
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-3 gap-2">
          <div className="min-w-0 p-2 rounded-2xl bg-muted/50">
            <p className="lf-cap text-muted-foreground mb-0.5">
              {t('market.ui.average')}
            </p>
            <p className="text-sm font-bold tabular-nums break-words">
              ₹{Math.round(stats.avgPrice || 0).toLocaleString('en-IN')}
            </p>
          </div>
          <div className="min-w-0 p-2 rounded-2xl bg-muted/50">
            <p className="lf-cap text-muted-foreground mb-0.5">
              {t('market.ui.change')}
            </p>
            <div className="flex flex-wrap items-center gap-1">
              {getTrendIcon()}
              <span className="text-sm font-bold tabular-nums">{stats.changePercent}%</span>
            </div>
          </div>
          <div className="min-w-0 p-2 rounded-2xl bg-muted/50">
            <p className="lf-cap text-muted-foreground mb-0.5">
              {t('market.ui.records')}
            </p>
            <p className="text-sm font-bold tabular-nums">{stats.dataPoints}</p>
          </div>
        </div>
      )}

      {/* Chart */}
      {isLoading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      ) : chartData.length === 0 ? (
        <div className="text-center py-6">
          <p className="text-sm text-muted-foreground mb-3">
            {t('market.intelligence.noHistoricalData', 'No historical data available')}
          </p>
          <Button variant="surface" onClick={onFetchComparison} size="sm" className="h-11 rounded-full px-5">
            {t('market.intelligence.loadData', 'Load Data')}
          </Button>
        </div>
      ) : (
        <div>
          <TrendChart points={chartData} format={rupees} ariaLabel={t('market.ui.chart_title')} />
          {chartData.some((d) => d.low != null && d.high != null) && (
            <p className="lf-cap mt-1 text-muted-foreground">{t('market.ui.chart_legend')}</p>
          )}
        </div>
      )}
    </div>
  );
}
