/** A share of a whole as a ring with the number in the middle. Plain SVG, theme colours, no animation. */
import React from 'react';

export function Ring({ percent, size = 76, label, tone = 'hsl(var(--primary))' }: { percent: number; size?: number; label: string; tone?: string }) {
  const p = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }} role="img" aria-label={`${label} ${p.toFixed(0)}%`}>
      <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="18" cy="18" r="15" fill="none" stroke="hsl(var(--muted))" strokeWidth="4" />
        <circle cx="18" cy="18" r="15" fill="none" stroke={tone} strokeWidth="4" strokeLinecap="round" pathLength={100} strokeDasharray={`${p} 100`} />
      </svg>
      <b className="absolute text-foreground" style={{ fontFamily: 'Inter, system-ui, sans-serif', fontSize: size * 0.26 }} aria-hidden>{p.toFixed(0)}%</b>
    </span>
  );
}
