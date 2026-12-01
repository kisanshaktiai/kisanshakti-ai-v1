import React from 'react';
import { CloudRain, Droplets, ShieldAlert, ThermometerSun, Wind } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/**
 * Shape mirrors `public.land_weather_state` (the weather pipeline's derived
 * per-land agronomy row). Every field is nullable — the row only exists once
 * the weather edge function has run for this land.
 *
 * The retired `schedule_climate_monitoring` fields (monitoring_date,
 * ndvi_value, adjustment_triggered, tasks_rescheduled) have no equivalent
 * here and are intentionally not rendered.
 */
export interface ClimateState {
  metric_date: string | null;
  temperature_c: number | null;
  humidity_percent: number | null;
  total_rainfall_mm: number | null;
  et0_mm: number | null;
  vpd_kpa: number | null;
  water_deficit_mm: number | null;
  irrigation_needed: boolean | null;
  irrigation_urgency: string | null;
  disease_risk_level: string | null;
  crop_stress_level: string | null;
  water_balance_status: string | null;
}

interface ClimateAlertBannerProps {
  data: ClimateState | null;
}

const isHigh = (level: string | null | undefined) =>
  !!level && ['high', 'critical', 'severe'].includes(level.toLowerCase());

const alertRow = 'flex items-start gap-2.5 rounded-2xl border px-3 py-2.5 lf-cap font-medium text-foreground';

const ClimateAlertBanner: React.FC<ClimateAlertBannerProps> = ({ data }) => {
  const { t } = useTranslation();

  // No measurement yet → render nothing rather than fake zeros.
  if (!data) return null;

  const hasTemp = data.temperature_c != null;
  const hasRain = data.total_rainfall_mm != null;
  const hasEt0 = data.et0_mm != null;
  const hasHumidity = data.humidity_percent != null;
  const hasAnyMeasurement = hasTemp || hasRain || hasEt0 || hasHumidity;

  const hasHighRainfall = (data.total_rainfall_mm ?? 0) > 50;
  const hasHighTemp = (data.temperature_c ?? 0) > 35;
  const needsIrrigation = data.irrigation_needed === true || isHigh(data.irrigation_urgency);
  const diseaseRisk = isHigh(data.disease_risk_level);
  const cropStress = isHigh(data.crop_stress_level);
  // The stored level word (high / critical / severe) is translated for display only.
  const levelText = (level: string | null) => level ? t(`schedule.climate.levels.${level.toLowerCase()}`, level) : '';

  if (!hasAnyMeasurement && !needsIrrigation && !diseaseRisk && !cropStress) {
    return null;
  }

  return (
    <section className="space-y-2 rounded-[var(--lf-r)] border border-border bg-card p-3">
      {/* Current derived climate state: value first, its name under it */}
      {hasAnyMeasurement && (
        <div className="grid grid-cols-6 gap-2">
          {[
            hasRain && { span: 'col-span-2', icon: <CloudRain className="h-4 w-4 text-info" aria-hidden />, value: `${data.total_rainfall_mm} mm`, label: t('weather.hourly.rain') },
            hasTemp && { span: 'col-span-2', icon: <ThermometerSun className={`h-4 w-4 ${hasHighTemp ? 'text-destructive' : 'text-warning'}`} aria-hidden />, value: `${data.temperature_c}°C`, label: t('schedule.climate.temperature') },
            hasHumidity && { span: 'col-span-2', icon: <Droplets className="h-4 w-4 text-info" aria-hidden />, value: `${data.humidity_percent}%`, label: t('weather.stats.humidity') },
            hasEt0 && { span: 'col-span-3', icon: <Droplets className="h-4 w-4 text-muted-foreground" aria-hidden />, value: `${data.et0_mm} mm`, label: t('weather.field.et0') },
            data.vpd_kpa != null && { span: 'col-span-3', icon: <Wind className="h-4 w-4 text-muted-foreground" aria-hidden />, value: `${data.vpd_kpa} kPa`, label: t('weather.field.vpd') },
          ].filter(Boolean).map((m) => {
            const item = m as { span: string; icon: React.ReactNode; value: string; label: string };
            return (
              <div key={item.label} className={`${item.span} min-w-0 rounded-2xl bg-muted/50 px-2.5 py-2`}>
                <p className="flex items-center gap-1.5 lf-lab text-foreground">{item.icon}{item.value}</p>
                <p className="lf-cap break-words text-muted-foreground">{item.label}</p>
              </div>
            );
          })}
        </div>
      )}

      {/* Warning Messages */}
      {hasHighRainfall && (
        <p className={`${alertRow} border-info/40 bg-info/10`}>
          <CloudRain className="mt-0.5 h-4 w-4 shrink-0 text-info" aria-hidden />
          <span>{t('schedule.climate.heavy_rainfall')}</span>
        </p>
      )}

      {hasHighTemp && (
        <p className={`${alertRow} border-destructive/40 bg-destructive/10`}>
          <ThermometerSun className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
          <span>{t('schedule.climate.high_temperature')}</span>
        </p>
      )}

      {needsIrrigation && (
        <p className={`${alertRow} border-info/40 bg-info/10`}>
          <Droplets className="mt-0.5 h-4 w-4 shrink-0 text-info" aria-hidden />
          <span>
            {t('schedule.climate.irrigation_needed', 'Irrigation needed')}
            {data.water_deficit_mm != null && <span className="font-semibold"> · {data.water_deficit_mm} mm</span>}
          </span>
        </p>
      )}

      {diseaseRisk && (
        <p className={`${alertRow} border-warning/50 bg-warning/10`}>
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
          <span>{t('schedule.climate.disease_risk', 'Elevated disease risk')} — {levelText(data.disease_risk_level)}</span>
        </p>
      )}

      {cropStress && (
        <p className={`${alertRow} border-warning/50 bg-warning/10`}>
          <ThermometerSun className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
          <span>{t('schedule.climate.crop_stress', 'Crop stress detected')} — {levelText(data.crop_stress_level)}</span>
        </p>
      )}
    </section>
  );
};

export default ClimateAlertBanner;
