import { memo, useId } from 'react';
import { sunLook } from './sunLook';

/** Cloud outline in its own units: about 62 wide, centred on (335, 86). The same shape the field scene's clouds use. */
const CLOUD = 'M312 84 a16 16 0 0 1 30 -8 a13 13 0 0 1 24 8 a10 10 0 0 1 -4 19 h-46 a11 11 0 0 1 -4 -19z';

interface SunDiscProps {
  x: number;
  y: number;
  /** radius of the disc; the glow reaches about twice as far */
  r: number;
  /** 0 at sunrise, 1 at sunset */
  progress: number;
  /** cloud cover 0..1, null when unknown */
  cover?: number | null;
}

/** The sun in its natural colour for the hour, with a cloud drawn across it when the sky is cloudy. Static SVG group, no animation, no blur. */
export const SunDisc = memo(function SunDisc({ x, y, r, progress, cover = null }: SunDiscProps) {
  const id = useId().replace(/:/g, '');
  const look = sunLook(progress, cover);
  const glowR = r * 2.1;
  // Part cloud sits across the lower right of the sun; full cloud covers most of it.
  const scale = (look.cloudLevel === 2 ? r * 3 : r * 2.2) / 62;
  const cx = look.cloudLevel === 2 ? x + r * 0.15 : x + r * 0.7;
  const cy = look.cloudLevel === 2 ? y + r * 0.35 : y + r * 0.7;
  return (
    <g>
      <defs>
        <radialGradient id={`sun-glow-${id}`}>
          <stop offset="0.45" stopColor={look.glow} stopOpacity={look.glowAlpha} />
          <stop offset="1" stopColor={look.glow} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`sun-core-${id}`} cx="0.42" cy="0.4" r="0.65">
          <stop offset="0" stopColor={look.centre} />
          <stop offset="0.55" stopColor={look.core} />
          <stop offset="1" stopColor={look.core} />
        </radialGradient>
      </defs>
      <circle cx={x} cy={y} r={glowR} fill={`url(#sun-glow-${id})`} />
      <circle cx={x} cy={y} r={r} fill={`url(#sun-core-${id})`} stroke={look.rim} strokeWidth={Math.max(1, r * 0.1)} opacity={look.discAlpha} />
      {look.cloudLevel > 0 && (
        <path d={CLOUD} transform={`translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(${scale.toFixed(3)}) translate(-335 -86)`}
          fill={look.cloud} stroke="hsl(var(--foreground) / 0.25)" strokeWidth={1.5 / scale} />
      )}
    </g>
  );
});
