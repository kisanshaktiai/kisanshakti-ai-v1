/**
 * The week as one picture instead of seven cards.
 *
 * Each day is a column: sky icon, the day's high and low joined by a bar placed on one shared
 * temperature scale (so a hot day sits higher than a cool one), and the rain for that day as a
 * bar with its millimetres. Tapping a day reads its details out in the line under the title.
 * No chart library and no animation library; colours are theme tokens.
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import { isToday, isTomorrow } from 'date-fns';
import { Sun, Cloud, CloudRain, CloudSnow, CloudLightning, CloudDrizzle, Droplets, Wind, Calendar } from 'lucide-react';
import { cn } from '@/lib/utils';
import { conditionText } from './weatherDraw';

interface ForecastDay {
  dt: number;
  temp: {
    day: number;
    min: number;
    max: number;
  };
  weather: Array<{
    main: string;
    description: string;
    icon: string;
  }>;
  pop: number;
  rain?: number;
  humidity: number;
  wind_speed: number;
  clouds?: number;
}

interface SevenDayForecastProps {
  forecast: ForecastDay[];
  /** Rain totals as the page already works them out (text with unit), shown beside the title. */
  rainToday?: string;
  rainWeek?: string;
}

export const SevenDayForecast: React.FC<SevenDayForecastProps> = ({ forecast, rainToday, rainWeek }) => {
  const { t, i18n } = useTranslation();
  const [picked, setPicked] = React.useState(0);

  /**
   * DEFENSIVE DE-DUPLICATION.
   * `weather_forecasts` is append-only (one row per issued_at), so a stale
   * client or a raw provider payload can contain the same calendar day more
   * than once — which is what made "tomorrow" repeat in the list. The edge
   * function now collapses on read; this keeps the UI correct regardless.
   * Bucketing uses the IST calendar day so a UTC-midnight slot is not split.
   */
  const days = React.useMemo(() => {
    const seen = new Set<string>();
    const out: ForecastDay[] = [];
    for (const d of forecast ?? []) {
      const key = new Date(d.dt * 1000 + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(d);
      if (out.length === 7) break;
    }
    return out;
  }, [forecast]);

  // Find min/max temp across all days for relative scale
  const allTemps = days.flatMap(d => [d.temp.min, d.temp.max]);
  const minTemp = Math.min(...allTemps);
  const maxTemp = Math.max(...allTemps);
  const tempRange = maxTemp - minTemp || 1;


  const getWeatherIcon = (main: string) => {
    const iconConfig: Record<string, { icon: React.ElementType; color: string; bg: string }> = {
      'Clear': { icon: Sun, color: 'text-warning', bg: 'bg-warning/20' },
      'Clouds': { icon: Cloud, color: 'text-muted-foreground', bg: 'bg-muted-foreground/40/20' },
      'Rain': { icon: CloudRain, color: 'text-info', bg: 'bg-info/20' },
      'Drizzle': { icon: CloudDrizzle, color: 'text-info', bg: 'bg-info/20' },
      'Thunderstorm': { icon: CloudLightning, color: 'text-primary', bg: 'bg-primary/20' },
      'Snow': { icon: CloudSnow, color: 'text-info', bg: 'bg-info/20' },
    };
    return iconConfig[main] || { icon: Cloud, color: 'text-muted-foreground', bg: 'bg-muted-foreground/40/20' };
  };

  /**
   * Label from the REAL date only. Using `index === 0` used to force "Today"
   * even when the first row was tomorrow (the cache filters out past slots),
   * which shifted every following day by one.
   */
  const getDayLabel = (timestamp: number): string => {
    const date = new Date(timestamp * 1000);
    if (isToday(date)) return t('weather.forecast.today');
    if (isTomorrow(date)) return t('weather.forecast.tomorrow');
    return new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-IN' : `${i18n.language}-IN`, {
      weekday: 'short',
    }).format(date);
  };


  const getTemperatureColor = (temp: number): string => {
    if (temp >= 40) return 'text-destructive';
    if (temp >= 35) return 'text-warning';
    if (temp >= 30) return 'text-warning';
    if (temp >= 25) return 'text-warning';
    if (temp >= 20) return 'text-success';
    if (temp >= 15) return 'text-success';
    return 'text-info';
  };

  const getTemperatureBarGradient = (min: number, max: number): string => {
    const avgTemp = (min + max) / 2;
    if (avgTemp >= 35) return 'from-warning to-destructive';
    if (avgTemp >= 30) return 'from-warning to-warning';
    if (avgTemp >= 25) return 'from-warning to-warning';
    if (avgTemp >= 20) return 'from-success to-warning';
    if (avgTemp >= 15) return 'from-success to-success';
    return 'from-info to-success';
  };

  // Calculate bar position for temperature visualization
  const getTempBarStyle = (min: number, max: number) => {
    const left = ((min - minTemp) / tempRange) * 100;
    const width = ((max - min) / tempRange) * 100;
    return { left: `${left}%`, width: `${Math.max(width, 15)}%` };
  };

  if (!forecast || forecast.length === 0 || days.length === 0) return null;

  const numLocale = `${i18n.language || 'en'}-u-nu-latn`;
  const maxRain = Math.max(...days.map((d) => d.rain || 0), 0);
  const sel = days[Math.min(picked, days.length - 1)];
  const selDate = new Date(sel.dt * 1000);
  const cols = { gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` } as const;
  const numFont = { fontFamily: 'Inter, system-ui, sans-serif' } as const;

  return (
    <section data-guide="weather-week" style={{ padding: '0 var(--lf-gut)' }} aria-label={t('weather.forecast.title')}>
      <div className="rounded-[var(--lf-r)] border border-border bg-card" style={{ padding: 'clamp(12px, 3.6vw, 18px)' }}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 className="lf-head flex items-center gap-2"><Calendar size={20} className="text-primary" aria-hidden />{t('weather.forecast.title')}</h2>
          {(rainToday || rainWeek) && (
            <p className="lf-cap flex flex-wrap items-center gap-x-3 text-muted-foreground">
              {rainToday && <span><Droplets size={13} className="me-1 inline text-info" aria-hidden />{t('weather.rainfall.today')} <b className="text-foreground" style={numFont}>{rainToday}</b></span>}
              {rainWeek && <span>{t('weather.rainfall.week')} <b className="text-foreground" style={numFont}>{rainWeek}</b></span>}
            </p>
          )}
        </div>

        {/* the tapped day, read out */}
        <p className="lf-cap mt-2 rounded-2xl bg-muted px-3 py-2 text-foreground" aria-live="polite">
          <b>{getDayLabel(sel.dt)}</b>, {new Intl.DateTimeFormat(numLocale, { day: 'numeric', month: 'short' }).format(selDate)}
          {sel.weather[0]?.main || sel.weather[0]?.description ? <> · <span>{conditionText(t, sel.weather[0]?.main, sel.clouds, sel.weather[0]?.description)}</span></> : null}
          <br />
          {t('weather.forecast.temp_max')} <b style={numFont}>{Math.round(sel.temp.max)}°</b> · {t('weather.forecast.temp_min')} <b style={numFont}>{Math.round(sel.temp.min)}°</b>
          {' · '}{t('weather.forecast.rain_chance')} <b style={numFont}>{Math.round((sel.pop || 0) * 100)}%</b>
          {sel.rain ? <> · <b style={numFont}>{sel.rain.toFixed(sel.rain < 10 ? 1 : 0)}</b> {t('weather.units.mm')}</> : null}
          {' · '}<Wind size={13} className="inline" aria-hidden /> <b style={numFont}>{Math.round(sel.wind_speed * 3.6)}</b> {t('weather.units.kmh')}
        </p>

        <div className="mt-2 grid gap-1" style={cols}>
          {days.map((day, index) => {
            const weatherConfig = getWeatherIcon(day.weather[0]?.main || 'Clear');
            const IconComponent = weatherConfig.icon;
            const today = isToday(new Date(day.dt * 1000));
            const on = index === Math.min(picked, days.length - 1);
            const bar = getTempBarStyle(day.temp.min, day.temp.max);
            const mm = day.rain || 0;
            const chance = Math.round((day.pop || 0) * 100);
            const strong = day.pop > 0.7 || day.temp.max >= 40 || day.weather[0]?.main === 'Thunderstorm';
            return (
              <button key={day.dt} type="button" onClick={() => setPicked(index)} aria-pressed={on}
                aria-label={`${getDayLabel(day.dt)} ${Math.round(day.temp.max)}° ${Math.round(day.temp.min)}° ${t('weather.forecast.rain_chance')} ${chance}%`}
                className={cn('relative flex min-w-0 flex-col items-center gap-1 rounded-2xl px-0.5 py-2', on ? 'bg-primary/10 ring-1 ring-inset ring-primary' : today && 'bg-muted')}>
                {strong && <span className={cn('absolute right-1 top-1 h-1.5 w-1.5 rounded-full', day.weather[0]?.main === 'Thunderstorm' ? 'bg-primary' : day.pop > 0.7 ? 'bg-info' : 'bg-warning')} aria-hidden />}
                <span className={cn('lf-cap w-full truncate text-center font-semibold', today ? 'text-primary' : 'text-foreground')}>{today ? t('weather.forecast.today') : new Intl.DateTimeFormat(numLocale, { weekday: 'short' }).format(new Date(day.dt * 1000))}</span>
                <IconComponent className={cn('h-5 w-5', weatherConfig.color)} aria-hidden />
                <b className={cn('lf-cap', getTemperatureColor(day.temp.max))} style={numFont}>{Math.round(day.temp.max)}°</b>
                {/* high and low on the week's shared scale: top of the box = hottest reading of the week */}
                <span className="relative h-16 w-2.5 rounded-full bg-muted" aria-hidden>
                  <span className={cn('absolute inset-x-0 rounded-full bg-gradient-to-t', getTemperatureBarGradient(day.temp.min, day.temp.max))} style={{ bottom: bar.left, height: bar.width }} />
                </span>
                <span className="lf-cap text-muted-foreground" style={numFont}>{Math.round(day.temp.min)}°</span>
                <span className="flex h-8 w-full items-end justify-center" aria-hidden>
                  <span className="w-3 rounded-t-md bg-info" style={{ height: maxRain > 0 && mm > 0 ? `${Math.max(12, (mm / maxRain) * 100)}%` : 0 }} />
                </span>
                <span className={cn('lf-cap', chance > 0 ? 'text-info' : 'text-muted-foreground')} style={{ ...numFont, fontSize: 12 }}>{chance}%</span>
              </button>
            );
          })}
        </div>

        <p className="lf-cap mt-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-muted-foreground" aria-hidden>
          <span className="flex items-center gap-1"><span className="h-3 w-1.5 rounded-full bg-gradient-to-t from-success to-warning" />{t('weather.forecast.temp_min')}–{t('weather.forecast.temp_max')}</span>
          <span className="flex items-center gap-1"><span className="h-2.5 w-2 rounded-t-sm bg-info" />{t('weather.rainfall.chart_label')}</span>
          {maxRain <= 0 && <span>{t('weather.rainfall.no_rain')}</span>}
        </p>
      </div>
    </section>
  );
};
