import type React from 'react';
import { CloudRain, Droplets, ShieldAlert, ThermometerSun } from 'lucide-react';
import type { TFunction } from 'i18next';
import type { ClimateState } from '@/components/schedule/ClimateAlertBanner';

const isHigh = (level: string | null | undefined) =>
  !!level && ['high', 'critical', 'severe'].includes(level.toLowerCase());

export interface ClimateAlert {
  key: string;
  icon: React.ReactNode;
  /** Theme-token classes for the alert chip. */
  tone: string;
  text: string;
}


/**
 * Alerts from the land's derived weather row. Same rules as before: rain over 50 mm, temperature
 * over 35 °C, irrigation flagged or urgent, disease risk or crop stress high / critical / severe.
 * The stored level word is translated for display only.
 */
export function climateAlerts(data: ClimateState | null, t: TFunction): ClimateAlert[] {
  if (!data) return [];
  const levelText = (level: string | null) => level ? t(`schedule.climate.levels.${level.toLowerCase()}`, level) : '';
  const info = 'border-info/40 bg-info/10 text-foreground';
  const warn = 'border-warning/50 bg-warning/15 text-foreground';
  const alerts: ClimateAlert[] = [];
  if ((data.total_rainfall_mm ?? 0) > 50) {
    alerts.push({ key: 'rain', icon: <CloudRain className="h-4 w-4 shrink-0 text-info" aria-hidden />, tone: info, text: t('schedule.climate.heavy_rainfall') });
  }
  if ((data.temperature_c ?? 0) > 35) {
    alerts.push({ key: 'heat', icon: <ThermometerSun className="h-4 w-4 shrink-0 text-destructive" aria-hidden />, tone: 'border-destructive/40 bg-destructive/10 text-foreground', text: t('schedule.climate.high_temperature') });
  }
  if (data.irrigation_needed === true || isHigh(data.irrigation_urgency)) {
    const deficit = data.water_deficit_mm != null ? ` · ${data.water_deficit_mm} mm` : '';
    alerts.push({ key: 'water', icon: <Droplets className="h-4 w-4 shrink-0 text-info" aria-hidden />, tone: info, text: `${t('schedule.climate.irrigation_needed', 'Irrigation needed')}${deficit}` });
  }
  if (isHigh(data.disease_risk_level)) {
    alerts.push({ key: 'disease', icon: <ShieldAlert className="h-4 w-4 shrink-0 text-warning" aria-hidden />, tone: warn, text: `${t('schedule.climate.disease_risk', 'Elevated disease risk')} — ${levelText(data.disease_risk_level)}` });
  }
  if (isHigh(data.crop_stress_level)) {
    alerts.push({ key: 'stress', icon: <ThermometerSun className="h-4 w-4 shrink-0 text-warning" aria-hidden />, tone: warn, text: `${t('schedule.climate.crop_stress', 'Crop stress detected')} — ${levelText(data.crop_stress_level)}` });
  }
  return alerts;
}
