import React from 'react';
import { useTranslation } from 'react-i18next';
import { Droplets } from 'lucide-react';

interface IrrigationGaugeProps {
  /** Currently depleted soil water in the root zone (mm). */
  depletionMm?: number | null;
  /** Readily available water (mm) — the irrigation trigger threshold. */
  rawMm?: number | null;
  /** Total available water (mm) — full bucket. */
  tawMm?: number | null;
  /** Crop evapotranspiration for the day (mm). */
  etcMm?: number | null;
  /** Decision-Brain result; presentation must not infer irrigation status locally. */
  irrigationNeeded?: boolean | null;
  irrigationUrgency?: string | null;
}

/**
 * Soil-water bucket gauge. Shows how full the root zone is and how close the
 * crop is to the FAO-56 readily-available-water trigger.
 */
export function IrrigationGauge({ depletionMm, rawMm, tawMm, etcMm, irrigationNeeded, irrigationUrgency }: IrrigationGaugeProps) {
  const { t } = useTranslation();

  const taw = Number(tawMm ?? 0);
  const raw = Number(rawMm ?? 0);
  const depletion = Math.max(0, Number(depletionMm ?? 0));

  if (!taw) {
    return (
      <div className="rounded-[var(--lf-r)] border border-border bg-card p-3">
        <p className="text-sm text-muted-foreground">{t('farmIntel.no_data')}</p>
      </div>
    );
  }

  const remaining = Math.max(0, taw - depletion);
  const fillPct = Math.min(100, Math.round((remaining / taw) * 100));
  const triggerPct = Math.min(100, Math.round(((taw - raw) / taw) * 100));
  const urgency = String(irrigationUrgency ?? '').toUpperCase();
  const needsIrrigation = irrigationNeeded === true;
  const barColor = needsIrrigation ? 'bg-destructive' : 'bg-primary';
  const statusKey = needsIrrigation
    ? 'farmIntel.irrigation.status_now'
    : irrigationNeeded === false
      ? 'farmIntel.irrigation.status_ok'
      : 'farmIntel.irrigation.status_unknown';
  const urgencyLabel = urgency && urgency !== 'NONE' ? urgency : null;

  return (
    <div className="space-y-2.5 rounded-[var(--lf-r)] border border-border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
            <Droplets className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="lf-lab text-foreground">{t('farmIntel.irrigation.title')}</span>
        </div>
        <span
          className={`lf-cap shrink-0 rounded-full border px-2.5 py-0.5 font-semibold ${needsIrrigation ? 'border-destructive/40 bg-destructive/10 text-foreground' : 'border-border bg-muted text-muted-foreground'}`}
        >
          {urgencyLabel
            ? t(`alerts.water.urgency_${urgencyLabel}`, { defaultValue: urgencyLabel })
            : t(statusKey, irrigationNeeded == null ? 'No decision' : undefined)}
        </span>
      </div>

      {/* How full the root zone is, with the line below which the crop needs water */}
      <div className="flex items-center gap-3">
        <span className="text-2xl font-bold leading-none text-foreground">{fillPct}%</span>
        <div className="relative h-4 flex-1 rounded-full bg-muted">
          <div className={`h-full rounded-full transition-all duration-500 motion-reduce:transition-none ${barColor}`} style={{ width: `${fillPct}%` }} />
          <div
            className="absolute -bottom-1 -top-1 border-l-2 border-dashed border-foreground/60"
            style={{ left: `${triggerPct}%` }}
            aria-hidden="true"
          />
        </div>
      </div>
      <p className="lf-cap flex items-center gap-1.5 text-muted-foreground">
        <span className="h-3 border-l-2 border-dashed border-foreground/60" aria-hidden="true" />
        {t('farmIntel.irrigation.trigger')}
      </p>

      <div className="grid grid-cols-3 gap-2 text-center">
        <Metric label={t('farmIntel.irrigation.available')} value={`${remaining.toFixed(0)} mm`} />
        <Metric label={t('farmIntel.irrigation.depleted')} value={`${depletion.toFixed(0)} mm`} />
        <Metric
          label={t('farmIntel.irrigation.crop_use')}
          value={etcMm != null ? `${Number(etcMm).toFixed(1)} mm` : '—'}
        />
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-muted/50 px-1 py-2">
      <p className="text-sm font-bold text-foreground">{value}</p>
      <p className="lf-cap leading-tight text-muted-foreground">{label}</p>
    </div>
  );
}
