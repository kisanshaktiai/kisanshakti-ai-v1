import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Cloud, CloudRain, Sun, Wind, Droplets, Eye, Gauge, Thermometer, CloudSnow, CloudLightning, CloudDrizzle,
  AlertTriangle, RefreshCw, MapPin, Satellite, Clock,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { VoiceWeatherSummary } from '@/components/weather/VoiceWeatherSummary';
import { FarmingRecommendations } from '@/components/weather/FarmingRecommendations';
import { PageShell } from '@/components/layout/PageShell';
import { useWeather } from '@/hooks/useWeather';
import { useLands } from '@/hooks/useLands';
import { useChosenLand } from '@/living/useChosenLand';
import { useLandWeatherState } from '@/hooks/useLandWeatherState';
import { LandAgronomyPanel } from '@/components/weather/LandAgronomyPanel';
import { toastManager } from '@/utils/ToastManager';
import { WeatherSkeleton } from '@/components/skeletons';
import { PullRefreshController } from '@/components/weather/PullRefreshController';
import { SevenDayForecast } from '@/components/weather/SevenDayForecast';
import { HourlyCurve, SunArc } from '@/components/weather/WeatherCharts';
import { ArcGauge, SkyDial, WindCompass } from '@/components/weather/SkyDial';
import { compassKey, conditionText } from '@/components/weather/weatherDraw';
import { cloudCover } from '@/living/sunLook';
import '@/living/living.css';
import { BackButton } from '@/living/BackButton';

/**
 * Weather in the Living Farm look. The data calls are the ones this page always made
 * (`useWeather`, `useLands`, `useLandWeatherState`); only the drawing changed:
 * no moving background, no blur, no chart library, sizes from the shared fluid scale.
 */
const card = 'rounded-[var(--lf-r)] border border-border bg-card';
const pad = { padding: 'clamp(12px, 3.6vw, 18px)' } as const;
const gut = { padding: '0 var(--lf-gut)' } as const;

export default function Weather() {
  const { t, i18n } = useTranslation();
  const numLocale = `${i18n.language || 'en'}-u-nu-latn`;
  // Every land has its own context: the page shows the weather of the land the farmer has chosen
  // (the same choice as Field, Day and Land), and picking another land here changes it everywhere.
  const { lands } = useLands();
  const { land: chosenLand, choose: setSelectedLandId } = useChosenLand((lands ?? []) as Array<{ id: string; is_active?: boolean | null }>);
  const selectedLandId = chosenLand?.id;
  const {
    currentWeather, forecast, hourlyForecast, loading, error, refetch, lastUpdated,
    locationSource, regionalFallbackLabel, weatherDistanceKm, weatherStationName, isStale,
  } = useWeather(undefined, selectedLandId);

  // MODEL B — land-scoped agronomy: irrigation/GDD/disease are keyed to the same land.
  const { state: landState, isToday: landStateIsToday, isLoading: landStateLoading } =
    useLandWeatherState(selectedLandId);
  const selectedLand = lands?.find((l: any) => l.id === selectedLandId);

  
  /**
   * FIX: Removed problematic useEffect with touch listeners
   * ROOT CAUSE: useEffect dependencies [startY, pullDistance] caused constant re-runs,
   * re-attaching listeners and triggering multiple refresh calls
   * SOLUTION: Use PullRefreshController component instead
   */

  // Manual refresh function with toast deduplication
  const handleManualSync = async () => {
    try {
      await refetch();
      toastManager.success(t('weather.toast.sync_success'), 'weather-sync-success');
    } catch (err) {
      toastManager.error(t('weather.toast.sync_error'), 'weather-sync-error');
      throw err; // Re-throw for PullRefreshController to handle
    }
  };


  const getWeatherIcon = (condition: string) => {
    const iconMap: Record<string, LucideIcon> = {
      Clear: Sun, Clouds: Cloud, Rain: CloudRain, Drizzle: CloudDrizzle, Thunderstorm: CloudLightning, Snow: CloudSnow, Mist: Cloud, Fog: Cloud,
    };
    return iconMap[condition] || Cloud;
  };

  const getStatColor = (type: string, value: number) => {
    switch(type) {
      case 'humidity':
        return value > 70 ? 'text-info' : value > 40 ? 'text-info' : 'text-foreground/80';
      case 'wind':
        return value > 20 ? 'text-warning' : value > 10 ? 'text-warning' : 'text-success';
      case 'visibility':
        return value < 2 ? 'text-destructive' : value < 5 ? 'text-warning' : 'text-success';
      case 'pressure':
        return value < 1000 ? 'text-info' : value > 1020 ? 'text-destructive' : 'text-success';
      default:
        return 'text-muted-foreground';
    }
  };

  if (loading) {
    return <WeatherSkeleton />;
  }

  if (error || !currentWeather) {
    return (
      <PageShell variant="plain" className="flex items-center justify-center">
        <div className={`${card} flex w-full max-w-md flex-col gap-3`} style={pad} role="alert">
          <BackButton className="self-start" />
          <h1 className="lf-head flex items-center gap-2 text-destructive"><AlertTriangle size={22} aria-hidden />{t('weather.error.title')}</h1>
          <p className="lf-lab font-normal text-muted-foreground">{error || t('weather.error.message')}</p>
          <button type="button" onClick={() => { void handleManualSync().catch(() => undefined); }} className="flex items-center justify-center gap-2 rounded-full bg-primary font-bold text-primary-foreground" style={{ minHeight: 'var(--lf-tap)', fontSize: 'var(--lf-fs-lab)' }}>
            <RefreshCw size={20} aria-hidden />{t('weather.error.retry')}
          </button>
        </div>
      </PageShell>
    );
  }

  // A farmer must be able to tell his own field from a borrowed reading.
  const provenance = (() => {
    if (locationSource === 'regional') return { label: regionalFallbackLabel || t('weather.provenance.regional'), tone: 'bg-warning/15 text-warning' };
    if (weatherDistanceKm !== null && weatherDistanceKm !== undefined && weatherDistanceKm > 0.5) {
      return {
        label: weatherStationName ? t('weather.provenance.named_station', { name: weatherStationName, km: weatherDistanceKm }) : t('weather.provenance.nearby_station', { km: weatherDistanceKm }),
        tone: 'bg-info/15 text-info',
      };
    }
    // With a land chosen the reading is asked for that land itself.
    if (selectedLandId || locationSource === 'farm') return { label: t('weather.provenance.your_field'), tone: 'bg-success/15 text-success' };
    if (locationSource === 'gps') return { label: t('weather.provenance.your_location'), tone: 'bg-success/15 text-success' };
    return null;
  })();

  const updatedText = (() => {
    if (!lastUpdated) return null;
    const minutes = Math.round((Date.now() - lastUpdated) / 60000);
    if (minutes < 1) return t('weather.header.updated_now');
    if (minutes < 60) return t('weather.header.updated_minutes', { minutes });
    const hours = Math.floor(minutes / 60);
    return hours === 1 ? t('weather.header.updated_hour') : t('weather.header.updated_hours', { hours });
  })();

  const clock = (seconds: number) => new Date(seconds * 1000).toLocaleTimeString(numLocale, { hour: 'numeric', minute: '2-digit' });
  const HeroIcon = getWeatherIcon(currentWeather.main);

  const week = forecast.slice(0, 7);
  const weekRain = week.reduce((sum, day) => sum + (day.rain || 0), 0);

  const uv = currentWeather.uv_index;
  const uvTone = uv !== undefined && uv > 7 ? 'text-destructive' : uv !== undefined && uv > 3 ? 'text-warning' : 'text-success';
  const windKmh = Math.round(currentWeather.wind_speed * 3.6);
  const visibilityKm = (currentWeather.visibility / 1000).toFixed(1);
  const stats: Array<{ key: string; icon: LucideIcon; label: string; value: string; unit: string; tone: string }> = [
    { key: 'wind', icon: Wind, label: t('weather.stats.wind'), value: String(windKmh), unit: t('weather.units.kmh'), tone: getStatColor('wind', windKmh) },
    { key: 'humidity', icon: Droplets, label: t('weather.stats.humidity'), value: String(currentWeather.humidity), unit: t('weather.units.percent'), tone: getStatColor('humidity', currentWeather.humidity) },
    { key: 'uv', icon: Sun, label: t('weather.stats.uv'), value: uv !== undefined ? uv.toFixed(1) : '--', unit: '', tone: uvTone },
    { key: 'dew', icon: Thermometer, label: t('weather.stats.dew_point'), value: currentWeather.dew_point !== undefined ? `${Math.round(currentWeather.dew_point)}°` : '--', unit: '', tone: 'text-success' },
    { key: 'visibility', icon: Eye, label: t('weather.stats.visibility'), value: visibilityKm, unit: t('weather.units.km'), tone: getStatColor('visibility', Number(visibilityKm)) },
    { key: 'pressure', icon: Gauge, label: t('weather.stats.pressure'), value: String(currentWeather.pressure), unit: t('weather.units.hpa'), tone: 'text-foreground' },
  ];

  const hours = (hourlyForecast || []).slice(0, 12);
  const next24 = (hourlyForecast || []).slice(0, 24);
  // The readings as meters. A meter's full length is a drawing scale: humidity to 100%, the UV index to 11 (the top of
  // its published scale) and visibility to 10 km (the most the providers report).
  const top: Record<string, number> = { humidity: 100, uv: 11, visibility: 10 };
  const wind = stats.find((x) => x.key === 'wind')!;
  const windDeg = Number.isFinite(currentWeather.wind_deg) ? currentWeather.wind_deg : null;
  const meters = stats.filter((x) => top[x.key] !== undefined && x.value !== '--');
  const minor = stats.filter((x) => x.key !== 'wind' && top[x.key] === undefined);

  return (
    <PageShell variant="plain" padding="none" spacing="none">
      {/* PullRefreshController inherits the global scroll container — no nested scroller. */}
      <PullRefreshController onRefresh={handleManualSync} threshold={80}>
        <div className="flex flex-col gap-3 pb-4" style={{ fontSize: 'var(--lf-fs-body)', lineHeight: 1.55 }}>
          {/* Now: where the reading is from, then the reading */}
          <section data-guide="weather-now" aria-label={t('weather.aria.hero_card')} style={{ padding: '12px var(--lf-gut) 0', background: 'linear-gradient(to bottom, hsl(var(--info) / 0.18), hsl(var(--info) / 0))' }}>
            <div className="lf-pagebar flex items-start gap-3">
              <BackButton />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <h1 className="lf-head flex items-center gap-1.5"><MapPin size={20} className="shrink-0 text-primary" aria-hidden /><span className="min-w-0 truncate">{currentWeather.location || t('weather.header.current_location')}</span></h1>
                <div className="flex flex-wrap items-center gap-1.5">
                  {provenance && <span className={`lf-pill lf-pill-sm ${provenance.tone}`}><Satellite size={14} aria-hidden />{provenance.label}</span>}
                  {isStale && <span className="lf-pill lf-pill-sm bg-warning/15 text-warning"><AlertTriangle size={14} aria-hidden />{t('weather.provenance.stale')}</span>}
                </div>
                <p className="lf-cap text-muted-foreground">
                  {new Date().toLocaleDateString(numLocale, { weekday: 'short', day: 'numeric', month: 'short' })}
                  {updatedText && <> · {t('weather.header.updated_prefix')} {updatedText}</>}
                </p>
              </div>
              <button type="button" onClick={() => { void handleManualSync().catch(() => undefined); }} aria-label={t('weather.aria.refresh_button')} className="lf-round border border-border bg-card text-foreground">
                <RefreshCw size={22} aria-hidden />
              </button>
            </div>

            <div className="mt-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-start gap-1">
                  <span className="lf-stat" style={{ fontSize: 'clamp(64px, 21vw, 104px)' }}>{Math.round(currentWeather.temp)}</span>
                  <span className="lf-head mt-2 text-muted-foreground">{t('weather.units.celsius')}</span>
                </div>
                <p className="lf-head mt-1" style={{ overflowWrap: 'anywhere' }}>{conditionText(t, currentWeather.main, currentWeather.clouds, currentWeather.description)}</p>
                <p className="lf-lab mt-0.5 flex items-center gap-1 font-normal text-muted-foreground"><Thermometer size={16} aria-hidden />{t('weather.hero.feels_like', { temp: Math.round(currentWeather.feels_like) })}</p>
              </div>
              <div className="flex shrink-0 flex-col items-center gap-2">
                <span className="grid place-items-center rounded-[32%] bg-card text-primary" style={{ width: 'clamp(72px, 22vw, 104px)', height: 'clamp(72px, 22vw, 104px)' }}><HeroIcon style={{ width: '55%', height: '55%' }} aria-hidden /></span>
                {currentWeather.provider && <span className="lf-cap text-muted-foreground">{currentWeather.provider}</span>}
              </div>
            </div>

            {currentWeather.sunrise && currentWeather.sunset ? (
              <SunArc sunrise={currentWeather.sunrise} sunset={currentWeather.sunset} numLocale={numLocale} cover={cloudCover(currentWeather.clouds, /rain|drizzle|thunder/i.test(String(currentWeather.main ?? '')))} />
            ) : null}
          </section>

          <div style={gut}><VoiceWeatherSummary currentWeather={currentWeather} forecast={forecast} className="w-full" /></div>

          {/* Land selector — only meaningful when the farmer has multiple fields */}
          {lands && lands.length > 1 && (
            <div style={gut}>
              <Select value={selectedLandId} onValueChange={setSelectedLandId}>
                <SelectTrigger className="rounded-full text-base" style={{ minHeight: 'var(--lf-tap)' }}>
                  <SelectValue placeholder={t('weather.field.select')} />
                </SelectTrigger>
                <SelectContent>
                  {lands.map((l: any) => (
                    <SelectItem key={l.id} value={l.id} className="py-3 text-base">
                      {l.name}{l.area_acres ? ` · ${l.area_acres} ${t('alerts.acres_short')}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* MODEL B — DB-derived field intelligence */}
          {selectedLandId && (
            <LandAgronomyPanel state={landState} landName={selectedLand?.name} isToday={landStateIsToday} isLoading={landStateLoading} />
          )}

          {next24.length > 1 && (
            <section data-guide="weather-day" style={gut}>
              <div className={card} style={pad}>
                <h2 className="lf-head">{t('weather.dial.title')}</h2>
                <p className="lf-cap text-muted-foreground">{t('weather.dial.hint')}</p>
                <SkyDial hours={next24} sunrise={currentWeather.sunrise} sunset={currentWeather.sunset} nowText={conditionText(t, currentWeather.main, currentWeather.clouds, currentWeather.description)} />
              </div>
            </section>
          )}

          <FarmingRecommendations currentWeather={currentWeather} forecast={forecast} landState={landStateIsToday ? landState : null} />

          <section data-guide="weather-readings" aria-label={t('weather.aria.stats_grid')} style={gut}>
            <div className={card} style={pad}>
              <h2 className="lf-head mb-3">{t('weather.readings.title')}</h2>
              <WindCompass deg={windDeg} value={wind.value} unit={wind.unit} label={wind.label} tone={wind.tone}
                from={windDeg !== null ? t('weather.readings.wind_from', { dir: t(`weather.dir.${compassKey(windDeg)}`) }) : null}
                short={[t('weather.dir_short.n'), t('weather.dir_short.e'), t('weather.dir_short.s'), t('weather.dir_short.w')]} />
              <div className="mt-3 grid grid-cols-3 gap-2">
                {meters.map((x) => <ArcGauge key={x.key} icon={x.icon} label={x.label} value={x.value} unit={x.unit} tone={x.tone} at={Number(x.value) / top[x.key]} />)}
              </div>
              <p className="lf-cap mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-2 text-muted-foreground">
                {minor.map((x) => <span key={x.key}>{x.label} <b className="text-foreground" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>{x.value}{x.unit ? ` ${x.unit}` : ''}</b></span>)}
              </p>
            </div>
          </section>

          {hours.length > 0 && (
            <section data-guide="weather-hours" style={gut} aria-label={t('weather.aria.hourly_chart')}>
              <div className={card} style={pad}>
                <div className="flex items-baseline justify-between gap-2"><h2 className="lf-head flex min-w-0 items-center gap-2"><Clock size={20} className="shrink-0 text-primary" aria-hidden /><span className="min-w-0 truncate">{t('weather.hourly.title')}</span></h2><span className="lf-cap shrink-0 text-muted-foreground">{t('weather.hourly.next_12h')}</span></div>
                <HourlyCurve hours={hours} numLocale={numLocale} />
              </div>
            </section>
          )}

          <SevenDayForecast
            forecast={forecast}
            rainToday={`${forecast && forecast[0]?.rain ? forecast[0].rain.toFixed(1) : '0.0'} ${t('weather.units.mm')}`}
            rainWeek={`${weekRain.toFixed(1)} ${t('weather.units.mm')}`}
          />
        </div>
      </PullRefreshController>
    </PageShell>
  );
};
