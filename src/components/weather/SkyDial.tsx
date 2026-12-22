/**
 * The Weather page's pictures, drawn the way a farmer already reads the world.
 *
 * SkyDial: the coming 24 hours as one round day, like a clock face and like the sun's own round: noon on top,
 * midnight at the bottom, morning on the left, evening on the right. The ring is coloured from cool to hot hour by
 * hour, rain hangs inside the ring at the hours it is expected, and a thin outer ring shows day and night. Tapping a
 * part of the day (on the dial or on its button) lights that part and the middle of the dial tells it.
 * WindCompass and ArcGauge: the readings of the moment as a compass and as meters, like the ones on a motorcycle.
 *
 * Plain SVG, theme tokens only, no library and nothing that moves by itself. Everything drawn is a number the page
 * already has (the hourly forecast and the current reading); nothing is decided here.
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUp, CloudRain, Moon, Sun, Sunrise, Sunset, Wind } from 'lucide-react';
import { cn } from '@/lib/utils';
import { arcPath, dayParts, type DayPart, type PartHour } from './weatherDraw';

const NUM = { fontFamily: 'Inter, system-ui, sans-serif' } as const;
const PART_ICON: Record<DayPart, React.ElementType> = { morning: Sunrise, afternoon: Sun, evening: Sunset, night: Moon };

export function SkyDial({ hours, sunrise, sunset, nowText }: { hours: PartHour[]; sunrise?: number; sunset?: number; nowText?: string }) {
  const { t } = useTranslation();
  const [picked, setPicked] = React.useState<number | null>(null);
  // The forecast may come hour by hour or in longer steps (three hours from some providers): the dial holds the
  // 24 hours from now, and each block is as wide as the time it stands for.
  const day = hours.filter((h) => h.dt - hours[0].dt < 24 * 3600);
  const parts = dayParts(day);
  if (day.length < 2) return null;
  const temps = day.map((h) => h.temp);
  const lo = Math.min(...temps), hi = Math.max(...temps);
  // where an hour stands on the dial: noon on top, clockwise
  const angle = (dt: number) => { const d = new Date(dt * 1000); return ((d.getHours() + d.getMinutes() / 60 - 12) / 24) * 360; };
  const isDay = (dt: number) => {
    if (!sunrise || !sunset) return true;
    const d = Math.round((dt - (sunrise + sunset) / 2) / 86400);
    return dt >= sunrise + d * 86400 && dt <= sunset + d * 86400;
  };
  const span = day.map((h, i) => {
    const step = i < day.length - 1 ? (day[i + 1].dt - h.dt) / 3600 : day.length > 1 ? (h.dt - day[i - 1].dt) / 3600 : 1;
    return Math.max(0.5, Math.min(step, 24 - (h.dt - day[0].dt) / 3600)) * 15;   // degrees
  });
  const heat = (v: number) => `color-mix(in srgb, hsl(var(--warning)) ${Math.round(((v - lo) / (hi - lo || 1)) * 100)}%, hsl(var(--info)))`;
  const sel = picked !== null ? parts[picked] : null;
  const lit = (i: number) => !sel || (i >= sel.from && i < sel.from + sel.len);
  const now = day[0];
  const a0 = angle(now.dt);
  const mid = sel
    ? { label: t(`weather.daypart.${sel.part}`), temp: sel.temp, rain: sel.rain, wind: sel.wind }
    : { label: t('weather.hourly.now'), temp: Math.round(now.temp), rain: Math.round((now.pop || 0) * 100), wind: Math.round(now.wind_speed * 3.6) };
  const nowAt = [100 + 76 * Math.sin((a0 * Math.PI) / 180), 100 - 76 * Math.cos((a0 * Math.PI) / 180)];
  const NowIcon = isDay(now.dt) ? Sun : Moon;

  return (
    <div>
      <div className="relative mx-auto mt-2 aspect-square w-full" style={{ maxWidth: 300 }}>
        <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full" role="img" aria-label={t('weather.dial.title')}>
          {day.map((h, i) => {
            const a = angle(h.dt), on = lit(i), chance = h.pop || 0;
            return (
              <g key={h.dt} opacity={on ? 1 : 0.22}>
                {/* day or night */}
                <path d={arcPath(100, 100, 93, a + 0.8, a + span[i] - 0.8)} fill="none" strokeWidth="3" strokeLinecap="round" stroke={isDay(h.dt) ? 'hsl(var(--warning))' : 'hsl(var(--foreground))'} opacity={isDay(h.dt) ? 0.75 : 0.4} />
                {/* cool to hot */}
                <path d={arcPath(100, 100, 76, a + 0.8, a + span[i] - 0.8)} fill="none" strokeWidth="18" style={{ stroke: heat(h.temp) }} />
                {/* rain hangs inside the ring; more chance draws a thicker mark */}
                {chance > 0 && <path d={arcPath(100, 100, 62, a + 1.5, a + span[i] - 1.5)} fill="none" strokeLinecap="round" strokeWidth={2.5 + chance * 4} stroke="hsl(var(--info))" />}
              </g>
            );
          })}
          {/* a tap on a part of the day */}
          {parts.map((p, k) => (
            <path key={k} d={arcPath(100, 100, 72, angle(day[p.from].dt), angle(day[p.from].dt) + span.slice(p.from, p.from + p.len).reduce((x, y) => x + y, 0))} fill="none" stroke="transparent" strokeWidth="46" style={{ cursor: 'pointer' }} onClick={() => setPicked(picked === k ? null : k)} />
          ))}
          <circle cx={nowAt[0]} cy={nowAt[1]} r="12" fill="hsl(var(--card))" stroke="hsl(var(--foreground))" strokeWidth="2" />
        </svg>
        <NowIcon size={16} className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-warning" style={{ left: `${nowAt[0] / 2}%`, top: `${nowAt[1] / 2}%` }} aria-hidden />
        {/* the clock: noon on top, midnight below */}
        {[['12', 50, 24.5], ['6', 75.5, 50], ['12', 50, 75.5], ['6', 24.5, 50]].map(([txt, x, y], i) => (
          <span key={i} className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 font-semibold text-muted-foreground" style={{ ...NUM, fontSize: 12, left: `${x}%`, top: `${y}%` }} aria-hidden>{txt}</span>
        ))}
        <div className="pointer-events-none absolute left-1/2 top-1/2 flex w-[40%] -translate-x-1/2 -translate-y-1/2 flex-col items-center text-center" aria-live="polite">
          <span className="lf-lab font-bold text-primary">{mid.label}</span>
          <b className="lf-stat text-foreground" style={{ fontSize: 'clamp(38px, 12.5vw, 52px)', lineHeight: 1.05 }}>{mid.temp}°</b>
          {!sel && nowText && <span className="lf-cap w-full truncate text-muted-foreground">{nowText}</span>}
          <span className="lf-cap mt-0.5 flex items-center gap-2 font-semibold" style={NUM}>
            <span className={cn('flex items-center gap-0.5', mid.rain > 0 ? 'text-info' : 'text-muted-foreground')}><CloudRain size={14} aria-hidden />{mid.rain}%</span>
            <span className="flex items-center gap-0.5 text-foreground"><Wind size={14} className="text-muted-foreground" aria-hidden />{mid.wind}</span>
          </span>
        </div>
      </div>

      {/* the parts of the day as buttons: the same choice as tapping the dial */}
      <div className="mt-2 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.min(parts.length, 4)}, minmax(0, 1fr))` }}>
        {parts.slice(0, 4).map((p, k) => {
          const Icon = PART_ICON[p.part], on = picked === k;
          return (
            <button key={k} type="button" aria-pressed={on} onClick={() => setPicked(on ? null : k)}
              className={cn('flex min-w-0 flex-col items-center rounded-2xl border px-1 py-1.5', on ? 'border-primary bg-primary/10' : 'border-border bg-card')} style={{ minHeight: 'var(--lf-tap)' }}>
              <Icon size={18} className={p.part === 'night' ? 'text-muted-foreground' : 'text-warning'} aria-hidden />
              <span className="lf-cap w-full truncate text-center font-semibold text-foreground">{t(`weather.daypart.${p.part}`)}</span>
              <b className="lf-lab text-foreground" style={NUM}>{p.temp}°</b>
            </button>
          );
        })}
      </div>

      <p className="lf-cap mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground" aria-hidden>
        <span className="flex items-center gap-1">{t('weather.dial.cool')}<span className="h-2 w-10 rounded-full" style={{ background: 'linear-gradient(to right, hsl(var(--info)), hsl(var(--warning)))' }} />{t('weather.dial.hot')}</span>
        <span className="flex items-center gap-1"><span className="h-1.5 w-4 rounded-full bg-info" />{t('weather.forecast.rain_chance')}</span>
        <span className="flex items-center gap-1"><span className="h-1 w-4 rounded-full bg-foreground/40" />{t('weather.daypart.night')}</span>
      </p>
    </div>
  );
}

/** Where the wind comes from and how fast, as a compass: the arrow points the way the wind is going. */
export function WindCompass({ deg, value, unit, label, from, tone, short }: { deg: number | null; value: string; unit: string; label: string; from: string | null; tone: string; short: [string, string, string, string] }) {
  return (
    <div className="flex items-center gap-3">
      <div className={cn('relative shrink-0', tone)} style={{ width: 92, height: 92 }}>
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden>
          <circle cx="50" cy="50" r="46" fill="hsl(var(--muted))" />
          <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="3" opacity="0.5" />
          {Array.from({ length: 8 }, (_, i) => <path key={i} d={arcPath(50, 50, 40, i * 45 - 0.6, i * 45 + 0.6)} fill="none" stroke="hsl(var(--muted-foreground))" strokeWidth={i % 2 ? 3 : 6} />)}
        </svg>
        {short.map((s, i) => <span key={i} className="absolute -translate-x-1/2 -translate-y-1/2 font-bold text-muted-foreground" style={{ fontSize: 12, left: `${50 + [0, 27, 0, -27][i]}%`, top: `${50 + [-27, 0, 27, 0][i]}%` }} aria-hidden>{s}</span>)}
        {deg !== null && <ArrowUp size={38} strokeWidth={2.8} className="absolute left-1/2 top-1/2" style={{ transform: `translate(-50%, -50%) rotate(${(deg + 180) % 360}deg)` }} aria-hidden />}
      </div>
      <div className="min-w-0">
        <p className="lf-lab flex items-center gap-1.5 text-muted-foreground"><Wind size={16} className={tone} aria-hidden />{label}</p>
        <p className={cn('lf-stat', tone)} style={{ fontSize: 'clamp(30px, 9vw, 38px)', lineHeight: 1.1 }}>{value}<span className="lf-lab ms-1 font-normal text-muted-foreground">{unit}</span></p>
        {from && <p className="lf-lab text-foreground">{from}</p>}
      </div>
    </div>
  );
}

/** One reading as a half-round meter filled up to where it stands (0 to 1 of the meter's length). */
export function ArcGauge({ icon: Icon, label, value, unit, tone, at }: { icon: React.ElementType; label: string; value: string; unit: string; tone: string; at: number }) {
  return (
    <div className="flex min-w-0 flex-col items-center rounded-2xl bg-muted/60 px-1 pb-2 pt-2">
      <div className={cn('relative w-full', tone)} style={{ maxWidth: 104 }}>
        <svg viewBox="0 0 100 58" className="block w-full" aria-hidden>
          <path d="M 10 52 A 40 40 0 0 1 90 52" fill="none" stroke="hsl(var(--border))" strokeWidth="9" strokeLinecap="round" />
          <path d="M 10 52 A 40 40 0 0 1 90 52" fill="none" stroke="currentColor" strokeWidth="9" strokeLinecap="round" pathLength={1} strokeDasharray={`${Math.max(0.02, Math.min(1, at))} 1`} />
        </svg>
        <b className="lf-head absolute inset-x-0 bottom-0 text-center" style={NUM}>{value}</b>
      </div>
      <span className="lf-cap mt-1 w-full text-center text-foreground" style={{ lineHeight: 1.25 }}><Icon size={14} className={cn('me-1 inline', tone)} aria-hidden />{label}{unit && <span className="text-muted-foreground"> ({unit})</span>}</span>
    </div>
  );
}
