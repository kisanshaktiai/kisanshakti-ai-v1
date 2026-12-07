/**
 * Small drawings for the Weather page. No chart library, no blur, no looping animation:
 * plain SVG and boxes sized in percent, so they fit every phone width and cost almost nothing
 * on a low-memory phone. Colours come from the theme tokens only. The drawings show the
 * numbers the page already has; nothing is calculated here beyond placing them on a scale.
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Droplets, Sunrise, Sunset } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SunDisc } from '@/living/SunDisc';

const NUM_FONT = { fontFamily: 'Inter, system-ui, sans-serif' } as const;

/** Smooth line through the points (Catmull-Rom turned into cubic curves). */
function smoothPath(points: Array<[number, number]>): string {
  if (points.length < 2) return '';
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1: [number, number] = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: [number, number] = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${c1[0]} ${c1[1]}, ${c2[0]} ${c2[1]}, ${p2[0]} ${p2[1]}`;
  }
  return d;
}

export interface HourPoint { dt: number; temp: number; feels_like: number; pop?: number }

/**
 * The next hours as one picture: a temperature curve on top, rain chance as bars under it.
 * Every hour is a column the farmer can tap; the line above the picture reads that hour out.
 */
export function HourlyCurve({ hours, numLocale }: { hours: HourPoint[]; numLocale: string }) {
  const { t } = useTranslation();
  const [picked, setPicked] = React.useState(0);
  const n = hours.length;
  const sel = hours[Math.min(picked, n - 1)];
  const temps = hours.map((h) => h.temp);
  const lo = Math.min(...temps);
  const hi = Math.max(...temps);
  const span = hi - lo || 1;
  // y in percent of the curve box: hottest hour near the top, coolest near the bottom
  const yOf = (temp: number) => 22 + (1 - (temp - lo) / span) * 60;
  const pts: Array<[number, number]> = hours.map((h, i) => [i + 0.5, yOf(h.temp)]);
  const line = smoothPath(pts);
  const hourText = (dt: number, i: number) => (i === 0 ? t('weather.hourly.now') : new Date(dt * 1000).toLocaleTimeString(numLocale, { hour: 'numeric' }));
  const chanceOf = (h: HourPoint) => Math.round((h.pop || 0) * 100);
  const gridCols = { gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` } as const;

  return (
    <div>
      <p className="lf-lab mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5" aria-live="polite">
        <span className="text-foreground">{hourText(sel.dt, Math.min(picked, n - 1))}</span>
        <b className="lf-head text-foreground" style={NUM_FONT}>{Math.round(sel.temp)}°</b>
        <span className="lf-cap text-muted-foreground">{t('weather.hourly.feels')} {Math.round(sel.feels_like)}°</span>
        <span className={cn('lf-cap flex items-center gap-0.5', chanceOf(sel) > 0 ? 'text-info' : 'text-muted-foreground')}>
          <Droplets size={13} aria-hidden /><span className="sr-only">{t('weather.hourly.rain')}</span>{chanceOf(sel)}%
        </span>
      </p>

      <div className="relative mt-1" style={{ height: 132 }}>
        <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 ${n} 100`} preserveAspectRatio="none" aria-hidden>
          <defs>
            <linearGradient id="lf-hour-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="hsl(var(--primary))" stopOpacity="0.28" />
              <stop offset="1" stopColor="hsl(var(--primary))" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${line} L ${n - 0.5} 100 L 0.5 100 Z`} fill="url(#lf-hour-fill)" />
          <path d={line} fill="none" stroke="hsl(var(--primary))" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="absolute inset-0 grid" style={gridCols}>
          {hours.map((h, i) => {
            const on = i === Math.min(picked, n - 1);
            const chance = chanceOf(h);
            return (
              <button key={h.dt} type="button" onClick={() => setPicked(i)} aria-pressed={on}
                aria-label={`${hourText(h.dt, i)} ${Math.round(h.temp)}° ${t('weather.hourly.rain')} ${chance}%`}
                className={cn('relative min-w-0 rounded-xl', on && 'bg-primary/10')}>
                <span className="lf-cap absolute left-1/2 -translate-x-1/2 font-semibold text-foreground" style={{ ...NUM_FONT, top: `calc(${yOf(h.temp)}% - 22px)`, fontSize: 12 }}>{Math.round(h.temp)}°</span>
                <span className={cn('absolute left-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card', on ? 'bg-foreground' : 'bg-primary')} style={{ top: `${yOf(h.temp)}%` }} />
                <span className="absolute bottom-0 left-1/2 flex h-5 w-1.5 -translate-x-1/2 items-end overflow-hidden rounded-full bg-muted"><span className="w-full rounded-full bg-info" style={{ height: `${chance}%` }} /></span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-1 grid" style={gridCols} aria-hidden>
        {hours.map((h, i) => (i % 3 === 0 ? (
          <span key={h.dt} className="lf-cap whitespace-nowrap text-muted-foreground" style={{ gridColumn: `span ${Math.min(3, n - i)}` }}>{hourText(h.dt, i)}</span>
        ) : null))}
      </div>
      <p className="lf-cap mt-1 flex items-center gap-3 text-muted-foreground" aria-hidden>
        <span className="flex items-center gap-1"><span className="h-0.5 w-4 rounded-full bg-primary" />{t('weather.hourly.temp')}</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-1.5 rounded-full bg-info" />{t('weather.hourly.rain')} %</span>
      </p>
    </div>
  );
}

/** The sun's path from sunrise to sunset, with the sun where it is now. Times are in seconds, as the weather reading gives them. */
export function SunArc({ sunrise, sunset, numLocale, cover = null }: { sunrise: number; sunset: number; numLocale: string; cover?: number | null }) {
  const now = Date.now() / 1000;
  const raw = (now - sunrise) / (sunset - sunrise || 1);
  const up = raw >= 0 && raw <= 1;
  const f = Math.min(1, Math.max(0, raw));
  const x = 100 - 88 * Math.cos(Math.PI * f);
  const y = 58 - 46 * Math.sin(Math.PI * f);
  const clock = (s: number) => new Date(s * 1000).toLocaleTimeString(numLocale, { hour: 'numeric', minute: '2-digit' });
  const arc = 'M 12 58 A 88 46 0 0 1 188 58';
  return (
    <div className="mt-3">
      <svg viewBox="0 0 200 66" className="block w-full" style={{ maxHeight: 84 }} aria-hidden>
        <path d={arc} fill="none" stroke="hsl(var(--border))" strokeWidth="2" strokeDasharray="3 4" strokeLinecap="round" />
        <path d={arc} fill="none" stroke="hsl(var(--warning))" strokeWidth="2.5" strokeLinecap="round" pathLength={1} strokeDasharray={`${f} 1`} />
        <line x1="4" y1="58" x2="196" y2="58" stroke="hsl(var(--border))" strokeWidth="1" />
        {up
          ? <SunDisc x={x} y={y} r={6} progress={f} cover={cover} />
          : <circle cx={x} cy={y} r="5" fill="hsl(var(--muted-foreground))" />}
      </svg>
      <div className="lf-cap flex items-center justify-between text-foreground" style={NUM_FONT}>
        <span className="flex items-center gap-1"><Sunrise size={16} className="text-warning" aria-hidden />{clock(sunrise)}</span>
        <span className="flex items-center gap-1">{clock(sunset)}<Sunset size={16} className="text-primary" aria-hidden /></span>
      </div>
    </div>
  );
}

/** Three steps lit up to the level a tone stands for (success 1, warning 2, destructive 3; anything else none). */
export function LevelMeter({ tone }: { tone: string }) {
  const steps = tone === 'text-destructive' ? 3 : tone === 'text-warning' ? 2 : tone === 'text-success' ? 1 : 0;
  const fill = tone === 'text-destructive' ? 'bg-destructive' : tone === 'text-warning' ? 'bg-warning' : 'bg-success';
  return (
    <span className="flex gap-1" aria-hidden>
      {[1, 2, 3].map((s) => <span key={s} className={cn('h-2 flex-1 rounded-full', s <= steps ? fill : 'bg-muted')} />)}
    </span>
  );
}

/** Stored millimetre values side by side on one scale, so water going out and water coming in can be compared by eye. */
export function MmBars({ rows }: { rows: Array<{ key: string; label: string; mm: number | null | undefined; fill: string }> }) {
  const shown = rows.filter((r) => r.mm !== null && r.mm !== undefined && Number.isFinite(Number(r.mm)));
  const top = Math.max(...shown.map((r) => Math.abs(Number(r.mm))), 0) || 1;
  if (!shown.length) return null;
  return (
    <div className="flex flex-col gap-1.5">
      {shown.map((r) => (
        <div key={r.key}>
          <p className="lf-cap text-foreground">{r.label}</p>
          <span className="mt-0.5 block h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden>
            <span className={cn('block h-full rounded-full', r.fill)} style={{ width: `${Math.max(2, (Math.abs(Number(r.mm)) / top) * 100)}%` }} />
          </span>
        </div>
      ))}
    </div>
  );
}
