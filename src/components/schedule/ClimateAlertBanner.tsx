import React from 'react';
import { CloudRain, Droplets, ThermometerSun, Wind } from 'lucide-react';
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

/** Every measured value as a small tile, value first and its name under it. Nothing when no row yet. */
export function ClimateTiles({ data }: { data: ClimateState | null }) {
  const { t } = useTranslation();
  if (!data) return null;
  const hot = (data.temperature_c ?? 0) > 35;
  const items = [
    data.total_rainfall_mm != null && { span: 'col-span-2', icon: <CloudRain className="h-4 w-4 text-info" aria-hidden />, value: `${data.total_rainfall_mm} mm`, label: t('weather.hourly.rain') },
    data.temperature_c != null && { span: 'col-span-2', icon: <ThermometerSun className={`h-4 w-4 ${hot ? 'text-destructive' : 'text-warning'}`} aria-hidden />, value: `${data.temperature_c}°C`, label: t('schedule.climate.temperature') },
    data.humidity_percent != null && { span: 'col-span-2', icon: <Droplets className="h-4 w-4 text-info" aria-hidden />, value: `${data.humidity_percent}%`, label: t('weather.stats.humidity') },
    data.et0_mm != null && { span: 'col-span-3', icon: <Droplets className="h-4 w-4 text-muted-foreground" aria-hidden />, value: `${data.et0_mm} mm`, label: t('weather.field.et0') },
    data.vpd_kpa != null && { span: 'col-span-3', icon: <Wind className="h-4 w-4 text-muted-foreground" aria-hidden />, value: `${data.vpd_kpa} kPa`, label: t('weather.field.vpd') },
  ].filter(Boolean) as { span: string; icon: React.ReactNode; value: string; label: string }[];
  if (!items.length) return null;
  return (
    <div className="grid grid-cols-6 gap-2">
      {items.map((item) => (
        <div key={item.label} className={`${item.span} min-w-0 rounded-2xl bg-muted/50 px-2.5 py-2`}>
          <p className="flex items-center gap-1.5 lf-lab text-foreground">{item.icon}{item.value}</p>
          <p className="lf-cap break-words text-muted-foreground">{item.label}</p>
        </div>
      ))}
    </div>
  );
}
