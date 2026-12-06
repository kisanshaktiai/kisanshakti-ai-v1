/**
 * One value over time, drawn as a line with a soft fill. No chart library, no blur, no looping
 * animation: plain SVG sized in percent, colours from the theme tokens.
 *
 * The farmer slides a finger (or taps) on the picture and the line above it reads that point out.
 * The highest and the lowest point carry their own dot, and the scale's top and bottom values are
 * printed on the picture. An optional low–high band is shaded behind the line.
 */
import React from 'react';
import { cn } from '@/lib/utils';

export interface TrendPoint { label: string; value: number; low?: number | null; high?: number | null }

interface TrendChartProps {
  points: TrendPoint[];
  /** how a value is written (currency, unit) */
  format: (value: number) => string;
  /** accessible name of the picture */
  ariaLabel: string;
  height?: number;
  className?: string;
}

const NUM_FONT = { fontFamily: 'Inter, system-ui, sans-serif' } as const;

export function TrendChart({ points, format, ariaLabel, height = 168, className }: TrendChartProps) {
  const n = points.length;
  const [picked, setPicked] = React.useState(n - 1);
  const boxRef = React.useRef<HTMLDivElement>(null);
  const gradientId = React.useId().replace(/:/g, '');
  React.useEffect(() => { setPicked(n - 1); }, [n]);
  if (n === 0) return null;

  const values = points.map((p) => p.value);
  const lows = points.map((p) => (p.low ?? p.value));
  const highs = points.map((p) => (p.high ?? p.value));
  const hasBand = points.some((p) => p.low != null && p.high != null && p.high > p.low);
  const lo = Math.min(...(hasBand ? lows : values));
  const hi = Math.max(...(hasBand ? highs : values));
  const span = hi - lo || 1;
  const xOf = (i: number) => (n === 1 ? 50 : (i / (n - 1)) * 100);
  const yOf = (v: number) => 10 + (1 - (v - lo) / span) * 78;
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i)} ${yOf(p.value)}`).join(' ');
  const band = hasBand
    ? `${points.map((_, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i)} ${yOf(highs[i])}`).join(' ')} ${points.map((_, i) => `L ${xOf(n - 1 - i)} ${yOf(lows[n - 1 - i])}`).join(' ')} Z`
    : '';
  const iMax = values.indexOf(Math.max(...values));
  const iMin = values.indexOf(Math.min(...values));
  const at = Math.min(Math.max(picked, 0), n - 1);
  const sel = points[at];

  const pick = (clientX: number) => {
    const box = boxRef.current?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - box.left) / box.width));
    setPicked(Math.round(ratio * (n - 1)));
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') { setPicked((i) => Math.max(0, i - 1)); e.preventDefault(); }
    if (e.key === 'ArrowRight') { setPicked((i) => Math.min(n - 1, i + 1)); e.preventDefault(); }
  };
  const dot = (i: number, tone: string) => (
    <span className={cn('pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card', tone)} style={{ left: `${xOf(i)}%`, top: `${yOf(values[i])}%` }} />
  );

  return (
    <div className={className}>
      <p className="flex flex-wrap items-baseline gap-x-2" aria-live="polite">
        <b className="lf-head text-foreground" style={NUM_FONT}>{format(sel.value)}</b>
        <span className="lf-cap text-muted-foreground">{sel.label}</span>
        {sel.low != null && sel.high != null && sel.high > sel.low && (
          <span className="lf-cap text-muted-foreground" style={NUM_FONT}>{format(sel.low)} – {format(sel.high)}</span>
        )}
      </p>
      <div
        ref={boxRef}
        role="slider"
        tabIndex={0}
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={n - 1}
        aria-valuenow={at}
        aria-valuetext={`${sel.label} ${format(sel.value)}`}
        onKeyDown={onKey}
        onPointerDown={(e) => { (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId); pick(e.clientX); }}
        onPointerMove={(e) => { if (e.buttons > 0 || e.pointerType === 'touch') pick(e.clientX); }}
        className="relative mt-1 cursor-pointer select-none rounded-2xl bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        style={{ height, touchAction: 'pan-y' }}
      >
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="hsl(var(--primary))" stopOpacity="0.3" />
              <stop offset="1" stopColor="hsl(var(--primary))" stopOpacity="0" />
            </linearGradient>
          </defs>
          {hasBand && <path d={band} fill="hsl(var(--info))" fillOpacity="0.18" />}
          {n > 1 && <path d={`${line} L 100 100 L 0 100 Z`} fill={`url(#${gradientId})`} />}
          {n > 1 && <path d={line} fill="none" stroke="hsl(var(--primary))" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
          <line x1={xOf(at)} x2={xOf(at)} y1="0" y2="100" stroke="hsl(var(--foreground))" strokeOpacity="0.35" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        </svg>
        {iMax !== iMin && dot(iMax, 'bg-success')}
        {iMax !== iMin && dot(iMin, 'bg-warning')}
        <span className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-foreground" style={{ left: `${xOf(at)}%`, top: `${yOf(sel.value)}%` }} />
        <span className="lf-cap pointer-events-none absolute left-2 top-1 text-muted-foreground" style={{ ...NUM_FONT, fontSize: 12 }}>{format(hi)}</span>
        <span className="lf-cap pointer-events-none absolute bottom-1 left-2 text-muted-foreground" style={{ ...NUM_FONT, fontSize: 12 }}>{format(lo)}</span>
      </div>
      <p className="lf-cap mt-1 flex justify-between gap-2 text-muted-foreground" aria-hidden>
        <span>{points[0].label}</span>
        {n > 1 && <span>{points[n - 1].label}</span>}
      </p>
    </div>
  );
}
