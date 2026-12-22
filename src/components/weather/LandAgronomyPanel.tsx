import React from 'react';
import { useTranslation } from 'react-i18next';
import { LevelMeter, MmBars } from './WeatherCharts';
import {
  Droplets, Sprout, Bug, Thermometer, Waves, Gauge, MapPin, AlertTriangle, Info,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { LandWeatherState } from '@/hooks/useLandWeatherState';

interface LandAgronomyPanelProps {
  state: LandWeatherState | null;
  landName?: string | null;
  isToday: boolean;
  isLoading?: boolean;
}

const urgencyTone = (v?: string | null) => {
  const s = (v ?? '').toUpperCase();
  if (s.includes('CRITICAL') || s.includes('URGENT') || s === 'HIGH') return 'text-destructive';
  if (s === 'MEDIUM' || s === 'MODERATE') return 'text-warning';
  if (s === 'LOW' || s === 'NONE') return 'text-success';
  return 'text-muted-foreground';
};

const riskTone = (v?: string | null) => {
  const s = (v ?? '').toUpperCase();
  if (s === 'CRITICAL' || s === 'HIGH' || s === 'SEVERE') return 'text-destructive';
  if (s === 'MODERATE' || s === 'MEDIUM') return 'text-warning';
  if (s === 'LOW' || s === 'NONE') return 'text-success';
  return 'text-muted-foreground';
};

const num = (v: number | null | undefined, digits = 1) =>
  v === null || v === undefined ? '--' : Number(v).toFixed(digits);

export const LandAgronomyPanel: React.FC<LandAgronomyPanelProps> = ({
  state, landName, isToday, isLoading,
}) => {
  const { t, i18n } = useTranslation();

  /**
   * DB enum values (HIGH, MODERATE, WATER_DEFICIT, ...) are symbolic codes.
   * They are rendered through the `weather.field.level.*` dictionary so a
   * farmer never sees an ALL_CAPS code. Unknown codes degrade to a readable
   * sentence-case form instead of leaking the raw token.
   */
  // Soil type in the farmer's language, from the same names the add-land form uses; anything else as before.
  const soilName = (v?: string | null) => {
    const key = String(v ?? '').toLowerCase().trim();
    return (key && t(`lands.wizard.soil_types.${key}`, { defaultValue: '' })) || level(v);
  };
  const level = (v?: string | null) => {
    if (!v) return t('weather.field.level.unknown');
    const key = v.toLowerCase().replace(/[\s-]+/g, '_').replace(/^water_/, '');
    const translated = t(`weather.field.level.${key}`, { defaultValue: '' });
    if (translated) return translated;
    return v.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
  };

  const gut = { padding: '0 var(--lf-gut)' } as const;
  const box = 'rounded-[var(--lf-r)] border border-border bg-card';
  if (isLoading) {
    return <div style={gut} data-guide="weather-field"><div className={`${box} p-3`}><div className="h-20 animate-pulse rounded-2xl bg-muted" /></div></div>;
  }
  if (!state) {
    return (
      <div style={gut} data-guide="weather-field">
        <div className={`${box} flex items-start gap-3 p-3`}>
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
          <div>
            <p className="lf-lab text-foreground">{t('weather.field.not_ready_title')}</p>
            <p className="lf-cap mt-0.5 text-muted-foreground">{t('weather.field.not_ready_desc')}</p>
          </div>
        </div>
      </div>
    );
  }
  const metrics = [
    {
      icon: Droplets,
      key: 'irrigation',
      label: t('weather.field.irrigation'),
      value: state.irrigation_urgency
        ? level(state.irrigation_urgency)
        : state.irrigation_needed
          ? t('weather.field.needed')
          : t('weather.field.not_needed'),
      sub: t('weather.field.deficit', { value: num(state.water_deficit_mm) }),
      tone: urgencyTone(state.irrigation_urgency),
    },
    {
      icon: Waves,
      key: 'et0',
      label: t('weather.field.et0'),
      value: `${num(state.et0_mm)} ${t('weather.units.mm')}`,
      sub: t('weather.field.eff_rain', { value: num(state.effective_rainfall_mm) }),
      tone: 'text-info',
    },
    {
      icon: Gauge,
      key: 'vpd',
      label: t('weather.field.vpd'),
      value: `${num(state.vpd_kpa, 2)} ${t('weather.units.kpa')}`,
      sub: t('weather.field.rain', { value: num(state.total_rainfall_mm) }),
      tone: 'text-foreground/80',
    },
    {
      icon: Sprout,
      key: 'gdd',
      label: t('weather.field.gdd'),
      value: num(state.gdd_daily, 1),
      sub: level(state.water_balance_status),
      tone: 'text-success',
    },
    {
      icon: Bug,
      key: 'disease',
      label: t('weather.field.disease_risk'),
      value: level(state.disease_risk_level),
      sub: state.disease_risk_score !== null && state.disease_risk_score !== undefined
        ? t('weather.field.score', { value: num(state.disease_risk_score, 0) })
        : '--',
      tone: riskTone(state.disease_risk_level),
    },
    {
      icon: Thermometer,
      key: 'stress',
      label: t('weather.field.crop_stress'),
      value: level(state.crop_stress_level),
      sub: t('weather.field.soil', { value: soilName(state.soil_type_used) }),
      tone: riskTone(state.crop_stress_level),
    },
  ];


  const by = (key: string) => metrics.find((m) => m.key === key)!;
  const water = by('irrigation');
  const risks = [by('disease'), by('stress')];
  const small = [by('vpd'), by('gdd')];
  return (
    <section data-guide="weather-field" style={gut} aria-label={t('weather.field.title')}>
      <div className={box} style={{ padding: 'clamp(12px, 3.6vw, 18px)' }}>
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <h2 className="lf-head flex min-w-0 items-center gap-2">
            <MapPin size={20} className="shrink-0 text-primary" aria-hidden />
            <span className="min-w-0 truncate">{t('weather.field.title')}{landName ? ` · ${landName}` : ''}</span>
          </h2>
          <span className="lf-cap rounded-full border border-border px-2.5 py-0.5 font-semibold text-foreground">
            {isToday ? t('weather.field.today') : t('weather.field.as_of', { date: state.metric_date?.slice(0, 10) })}
          </span>
        </div>

        {!isToday && (
          <p className="lf-cap mt-2 flex items-start gap-2 rounded-2xl border border-warning/30 bg-warning/10 px-3 py-2 text-foreground">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />{t('weather.field.stale_note')}
          </p>
        )}

        {/* Water: the verdict, then water going out against useful rain coming in, on one millimetre scale */}
        <div className="mt-3 rounded-2xl bg-muted/60 p-3">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-card"><Droplets className={cn('h-6 w-6', water.tone)} aria-hidden /></span>
            <div className="min-w-0 flex-1">
              <p className="lf-cap text-muted-foreground">{water.label}</p>
              <p className={cn('lf-head leading-tight', water.tone)}>{water.value}</p>
            </div>
            <p className="lf-cap shrink-0 text-right font-semibold text-foreground">{water.sub}</p>
          </div>
          <div className="mt-2.5">
            <MmBars rows={[
              { key: 'et0', label: `${t('weather.field.et0')} · ${num(state.et0_mm)} ${t('weather.units.mm')}`, mm: state.et0_mm, fill: 'bg-warning' },
              { key: 'rain', label: t('weather.field.eff_rain', { value: num(state.effective_rainfall_mm) }), mm: state.effective_rainfall_mm, fill: 'bg-info' },
              { key: 'total', label: t('weather.field.rain', { value: num(state.total_rainfall_mm) }), mm: state.total_rainfall_mm, fill: 'bg-info/50' },
            ]} />
          </div>
        </div>

        {/* Risks: three steps, lit up to the level the field calculation gave */}
        <div className="mt-2 grid grid-cols-2 gap-2">
          {risks.map((m) => (
            <div key={m.key} className="min-w-0 rounded-2xl border border-border p-2.5">
              <p className="lf-cap flex items-center gap-1.5 text-muted-foreground"><m.icon className={cn('h-4 w-4 shrink-0', m.tone)} aria-hidden /><span className="min-w-0 truncate">{m.label}</span></p>
              <p className={cn('lf-lab mt-0.5 leading-tight', m.tone)}>{m.value}</p>
              <div className="mt-1.5"><LevelMeter tone={m.tone} /></div>
              <p className="lf-cap mt-1 text-muted-foreground">{m.sub}</p>
            </div>
          ))}
          {small.map((m) => (
            <div key={m.key} className="min-w-0 rounded-2xl border border-border p-2.5">
              <p className="lf-cap flex items-center gap-1.5 text-muted-foreground"><m.icon className="h-4 w-4 shrink-0 text-primary" aria-hidden /><span className="min-w-0 truncate">{m.label}</span></p>
              <p className="lf-head mt-0.5 leading-tight text-foreground" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>{m.value}</p>
              {m.key === 'gdd' && <p className="lf-cap mt-1 text-muted-foreground">{m.sub}</p>}
            </div>
          ))}
        </div>

        <p className="lf-cap mt-2 text-muted-foreground">
          {t('weather.field.footer')}
          {state.computed_at
            ? ` · ${new Date(state.computed_at).toLocaleString(`${i18n.language || 'en'}-u-nu-latn`, { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' })}`
            : ''}
          {state.confidence !== null && state.confidence !== undefined
            ? ` · ${t('weather.field.confidence', { value: Math.round(Number(state.confidence) * 100) })}`
            : ''}
        </p>
      </div>
    </section>
  );
};
