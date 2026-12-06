import React from 'react';
import { Droplets, Bug, Sprout, AlertTriangle, CheckCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';

interface FarmingRecommendationsProps {
  currentWeather: any;
  forecast: any[];
  /** Decision-Brain / land-weather state. The browser does not derive agronomic recommendations. */
  landState?: {
    irrigation_needed: boolean | null;
    irrigation_urgency: string | null;
    water_deficit_mm: number | null;
    disease_risk_level: string | null;
  } | null;
}

export const FarmingRecommendations: React.FC<FarmingRecommendationsProps> = ({
  currentWeather,
  forecast,
  landState
}) => {
  const { t } = useTranslation();

  const getIrrigationAdvice = () => {
    if (!landState || landState.irrigation_needed == null) {
      return { status: 'unknown', icon: Droplets, color: 'text-muted-foreground', bgColor: 'bg-muted/30', fromField: false };
    }
    const urgency = (landState.irrigation_urgency ?? '').toUpperCase();
    if (urgency === 'CRITICAL' || urgency === 'HIGH' || urgency === 'URGENT') {
      return { status: 'high', icon: AlertTriangle, color: 'text-destructive', bgColor: 'bg-destructive/10', fromField: true };
    }
    if (urgency === 'MEDIUM' || urgency === 'MODERATE') {
      return { status: 'medium', icon: Droplets, color: 'text-info', bgColor: 'bg-info/10', fromField: true };
    }
    return landState.irrigation_needed
      ? { status: 'medium', icon: Droplets, color: 'text-info', bgColor: 'bg-info/10', fromField: true }
      : { status: 'low', icon: CheckCircle, color: 'text-success', bgColor: 'bg-success/10', fromField: true };
  };

  const spraying = { status: 'unknown', icon: Bug, color: 'text-muted-foreground', bgColor: 'bg-muted/30', fromField: false };
  const planting = { status: 'unknown', icon: Sprout, color: 'text-muted-foreground', bgColor: 'bg-muted/30', fromField: false };

  const irrigation = getIrrigationAdvice();

  const irrigationSub = irrigation.fromField && landState?.water_deficit_mm !== null && landState?.water_deficit_mm !== undefined
    ? t('weather.farming.deficit_mm', { value: Number(landState.water_deficit_mm).toFixed(1) })
    : undefined;

  const recommendations = [
    {
      icon: Droplets,
      title: t('weather.farming.irrigation'),
      ...irrigation,
      sub: irrigationSub,
      label: irrigation.status === 'high' ? t('weather.farming.high') :
             irrigation.status === 'medium' ? t('weather.farming.medium') :
             irrigation.status === 'low' ? t('weather.farming.low') :
             t('weather.farming.unavailable', 'Decision unavailable')
    },
    {
      icon: Bug,
      title: t('weather.farming.spraying'),
      ...spraying,
      sub: undefined,
      label: t('weather.farming.unavailable', 'Decision unavailable')
    },
    {
      icon: Sprout,
      title: t('weather.farming.planting'),
      ...planting,
      sub: undefined,
      label: t('weather.farming.unavailable', 'Decision unavailable')
    }
  ];



  return (
    <section style={{ padding: '0 var(--lf-gut)' }} aria-label={t('weather.farming.title')}>
      <h2 className="lf-head mb-2 flex items-center gap-2"><Sprout size={20} className="text-primary" aria-hidden />{t('weather.farming.title')}</h2>
      <div className="grid grid-cols-3 gap-2">
        {recommendations.map((rec) => (
          <div key={rec.title} className="flex min-w-0 flex-col items-center gap-1 rounded-[var(--lf-r)] border border-border bg-card px-1.5 py-2.5 text-center">
            <span className={cn('grid h-10 w-10 place-items-center rounded-2xl', rec.bgColor)}><rec.icon className={cn('h-5 w-5', rec.color)} aria-hidden /></span>
            <p className="lf-cap w-full font-semibold leading-tight text-foreground" style={{ overflowWrap: 'anywhere' }}>{rec.title}</p>
            <p className={cn('lf-cap w-full font-bold leading-tight', rec.color)} style={{ overflowWrap: 'anywhere' }}>{rec.label}</p>
            {rec.sub && <p className="lf-cap w-full leading-tight text-muted-foreground">{rec.sub}</p>}
            {rec.fromField && <span className="lf-cap rounded-full border border-primary/30 px-1.5 font-semibold text-primary">{t('weather.farming.field_badge')}</span>}
          </div>
        ))}
      </div>
    </section>
  );
};
