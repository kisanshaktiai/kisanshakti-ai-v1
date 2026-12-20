import { memo, useMemo } from 'react';
import type { LucideIcon } from 'lucide-react';
import { buildSlab, DEFAULT_RING, FIELD_QUARTERS, SCENE_H, SCENE_W, sunPoint, type FieldQuarter, type Pt } from './fieldGeometry';
import type { FieldLook } from './fieldLook';
import { SunDisc } from './SunDisc';
import { sunLook } from './sunLook';

export interface FieldPin { key: string; icon: LucideIcon; tone: 'do' | 'warn' | 'stop' | 'note' | 'weak'; label: string; onSelect: () => void;
  /** stands in this quarter of the field (a place the satellite says to look at) instead of near the middle */
  at?: FieldQuarter }

interface FieldSceneProps {
  /** boundary in the unit square (normaliseRing), or null to draw a plain plot */
  ring: Pt[] | null;
  /** 0..1 along the crop's own stage lane; null draws a bare field */
  stageProgress: number | null;
  /** governed irrigation flag: true = dry band, false = full band, null = no band */
  irrigationNeeded: boolean | null;
  /** 0..1 from sunrise to sunset; null when the sun is down or the times are unknown */
  sun: number | null;
  /** true only when the sun times are known and it is night */
  night?: boolean;
  cloudy: boolean;
  /** cloud cover 0..1 from the weather reading (cloudCover), null when unknown; shades the sun and lays a cloud across it */
  cloudCover?: number | null;
  /** draw clouds and rain on the left, for when the temperature is shown on the right */
  mirrorSky?: boolean;
  raining: boolean;
  pins: FieldPin[];
  /** false on pages that show the field without the day's sky */
  showSunPath?: boolean;
  stageLabel: string | null;
  waterLabel: string | null;
  ariaLabel: string;
  /** how this kind of crop is built (crops.metadata.plant_form); unknown or missing draws the single upright plant */
  plantForm?: string | null;
  /** colours from the newest satellite reading (fieldLook); null keeps the plain crop green */
  look?: FieldLook | null;
  /** opens the satellite page when the field itself is tapped */
  /** The pipeline's own picture of the field's areas (lower / like the rest / higher), laid on the block: only the lower areas are drawn. */
  weakAreas?: { url: string; transform: string } | null;
  onFieldSelect?: () => void;
  fieldSelectLabel?: string;
}

/**
 * One plant of the row, drawn by how that kind of crop is built. Drawing instructions only: no crop is named
 * here; the crops table says which form a crop has. `h` is the plant's drawn height for the stage reached.
 */
function plantGlyph(form: string | null | undefined, x: number, y: number, h: number): { d: string; dots: Array<[number, number, number]>; width: number } {
  const n = (v: number) => v.toFixed(1);
  switch (form) {
    case 'clump_grass':
      return { width: 1.8, dots: [], d: [[-5, 1], [0, 1.08], [5, 1], [-8, 0.62], [8, 0.62]].map(([dx, k]) => `M${n(x)} ${n(y)} q${n(dx * 0.15)} ${n(-h * k * 0.6)} ${n(dx)} ${n(-h * k)}`).join(' ') };
    case 'tall_cane': {
      // one thick jointed stalk with a crown of long arching leaves
      const H = h * 1.5, top = y - H * 0.68;
      const joints = [0.24, 0.46].map((k) => `M${n(x - 1.8)} ${n(y - H * k)} h3.6`).join(' ');
      const crown = `M${n(x)} ${n(top)} q${n(-H * 0.2)} ${n(-H * 0.3)} ${n(-H * 0.42)} ${n(-H * 0.04)} M${n(x)} ${n(top)} q${n(H * 0.2)} ${n(-H * 0.3)} ${n(H * 0.42)} ${n(-H * 0.04)} M${n(x)} ${n(top)} q${n(H * 0.03)} ${n(-H * 0.2)} ${n(H * 0.08)} ${n(-H * 0.32)}`;
      return { width: 2.2, dots: [], d: `M${n(x)} ${n(y)} V${n(top)} ${joints} ${crown}` };
    }
    case 'upright_single': {
      // one straight stem, leaves that bend down on alternate sides, a head on top
      const leaf = (k: number, side: number) => `M${n(x)} ${n(y - h * k)} q${n(side * h * 0.2)} ${n(-h * 0.16)} ${n(side * h * 0.36)} ${n(h * 0.06)}`;
      return { width: 2, d: `M${n(x)} ${n(y)} v${n(-h * 0.92)} ${leaf(0.3, -1)} ${leaf(0.5, 1)} ${leaf(0.68, -1)}`, dots: [[x, y - h, Math.max(1.5, h * 0.12)]] };
    }
    case 'bushy_broadleaf': {
      const r = Math.max(2, h * 0.2);
      return { width: 2, d: `M${n(x)} ${n(y)} v${n(-h * 0.55)}`, dots: [[x - r * 1.5, y - h * 0.5, r], [x + r * 1.5, y - h * 0.55, r], [x, y - h * 0.82, r * 1.1]] };
    }
    case 'rosette':
      return { width: 2.4, dots: [], d: [[-9, 0.3], [9, 0.3], [-4, 0.5], [4, 0.5]].map(([dx, k]) => `M${n(x)} ${n(y)} q${n(dx * 0.6)} ${n(-h * k * 0.3)} ${n(dx)} ${n(-h * k)}`).join(' ') };
    case 'trailing_vine': {
      const r = Math.max(1.8, h * 0.13);
      return { width: 1.8, d: `M${n(x - 10)} ${n(y - 1)} q5 ${n(-h * 0.3)} 10 0 q5 ${n(h * 0.25)} 10 -1`, dots: [[x - 5, y - h * 0.22, r], [x + 6, y - 1, r]] };
    }
    case 'tree': {
      const H = h * 1.25;
      return { width: 3, d: `M${n(x)} ${n(y)} v${n(-H * 0.6)}`, dots: [[x, y - H * 0.9, H * 0.34]] };
    }
    default:
      return { width: 2.4, dots: [], d: `M${n(x)} ${n(y)} v${n(-h)} M${n(x)} ${n(y - h * 0.55)} q-6 -3 -7 -9 M${n(x)} ${n(y - h * 0.7)} q6 -3 7 -9` };
  }
}
/** Trees stand far apart: only every third place of the row holds one. */
const PLACE_STEP: Record<string, number> = { tree: 3 };

/** Areas the satellite sees as less green than the rest of the same field: the warning yellow pulled toward the soil colour. */
export const WEAK_AREA_COLOUR = 'color-mix(in srgb, hsl(var(--warning)) 62%, hsl(var(--tertiary, var(--secondary))))';
/** First scene row drawn when the sky is left out (the block's highest possible point is 139). */
const LAND_ONLY_TOP = 118;
const pct = (v: number, of: number) => `${((v / of) * 100).toFixed(1)}%`;
const TONE_FILL: Record<FieldPin['tone'], string> = { do: 'hsl(var(--primary))', warn: 'hsl(var(--warning))', stop: 'hsl(var(--destructive))', note: 'hsl(var(--muted-foreground))', weak: WEAK_AREA_COLOUR };
const TONE_PILL: Record<FieldPin['tone'], string> = {
  do: 'bg-primary text-primary-foreground',
  warn: 'bg-card text-warning border-[1.5px] border-warning',
  stop: 'bg-card text-destructive border-[1.5px] border-destructive',
  note: 'bg-card text-foreground border-[1.5px] border-border',
  weak: 'bg-card text-foreground border-[1.5px] border-border',
};

/** The farmer's field as a tilted block: crop on top, soil and water on the edge, sky above. Static SVG, no animation. */
export const FieldScene = memo(function FieldScene({ ring, stageProgress, irrigationNeeded, sun, night = false, cloudy, cloudCover = null, mirrorSky = false, showSunPath = true, raining, pins, stageLabel, waterLabel, ariaLabel, plantForm = null, look = null, weakAreas = null, onFieldSelect, fieldSelectLabel }: FieldSceneProps) {
  const slab = useMemo(
    () => buildSlab(ring ?? DEFAULT_RING, irrigationNeeded == null ? null : irrigationNeeded ? 0.22 : 0.7),
    [ring, irrigationNeeded],
  );
  const plantHeight = stageProgress == null ? 0 : 6 + Math.max(0, Math.min(1, stageProgress)) * 16;
  const sunAt = sun == null ? null : sunPoint(sun);
  // A pin with a quarter stands in that quarter; the others take the middle places in order.
  // The middle places furthest from a quarter pin are used first, so two pins do not stand on each other.
  const taken = pins.filter((pin) => pin.at).map((pin) => slab.quarters[pin.at!].anchor);
  const near = (a: Pt) => (taken.length ? Math.min(...taken.map((q) => Math.hypot(q.x - a.x, q.y - a.y))) : 0);
  const free = taken.length ? [...slab.anchors].sort((a1, a2) => near(a2) - near(a1)) : slab.anchors;
  let nextAnchor = 0;
  const shown = pins.flatMap((pin, i) => {
    if (pin.at) return [{ pin, a: slab.quarters[pin.at].anchor, stem: 22 }];
    if (nextAnchor >= free.length) return [];
    return [{ pin, a: free[nextAnchor++], stem: i === 0 ? 34 : 26 }];
  });
  const step = PLACE_STEP[plantForm ?? ''] ?? 1;
  // On a satellite-coloured field the plants take a lighter shade of the ground they stand on.
  const plantColour = (q: FieldQuarter) => (look ? `color-mix(in srgb, hsl(var(--card)) 46%, ${look.quarters?.[q] ?? look.whole})` : 'hsl(var(--accent))');
  // Without the day's sky the picture starts just above the block, so the field fills its frame.
  const y0 = showSunPath ? 0 : LAND_ONLY_TOP;
  const viewH = SCENE_H - y0;
  const top = (y: number) => pct(y - y0, viewH);
  // Ground line just under the block; the two labels sit below it so they never cover the field.
  const groundY = Math.min(SCENE_H - 8, slab.bounds.bottom + 6);
  const labelY = Math.min(SCENE_H - 14, groundY + 24);
  // The sun's weather drawings move to the other side when the reading is shown on the right.
  const flip = mirrorSky ? `translate(${SCENE_W} 0) scale(-1 1)` : undefined;

  return (
    <div className="lf-stage">
      <svg viewBox={`0 ${y0} ${SCENE_W} ${viewH}`} role="img" aria-label={ariaLabel}>
        {showSunPath && <path d="M24 120 Q195 -60 366 120" fill="none" stroke="hsl(var(--foreground) / 0.22)" strokeWidth="2" strokeDasharray="2 8" strokeLinecap="round" />}
        {sunAt && sun != null && <SunDisc x={sunAt.x} y={sunAt.y} r={19} progress={sun} cover={cloudCover} />}
        {night && (
          <g>
            <path d="M318 34 a24 24 0 1 0 22 36 a19 19 0 0 1 -22 -36z" fill="hsl(var(--card))" stroke="hsl(var(--border))" strokeWidth="1.5" />
            {[[60, 44], [112, 22], [150, 70], [232, 30], [268, 84], [40, 96]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2" fill="hsl(var(--foreground) / 0.4)" />)}
          </g>
        )}
        {cloudy && (
          <g fill={sun != null ? sunLook(sun, cloudCover).cloud : 'hsl(var(--card))'} stroke={sun != null ? 'hsl(var(--foreground) / 0.25)' : 'hsl(var(--border))'} strokeWidth="1.5" transform={flip}>
            <path d="M312 84 a16 16 0 0 1 30 -8 a13 13 0 0 1 24 8 a10 10 0 0 1 -4 19 h-46 a11 11 0 0 1 -4 -19z" />
            <path d="M176 40 a11 11 0 0 1 21 -5 a9 9 0 0 1 16 5 a7 7 0 0 1 -3 13 h-31 a8 8 0 0 1 -3 -13z" />
          </g>
        )}
        {raining && (
          <g stroke="hsl(var(--info))" strokeWidth="2.5" strokeLinecap="round" transform={flip}>
            {[318, 332, 346, 184, 196].map((x, i) => <path key={x} d={`M${x} ${i < 3 ? 112 : 62} l-4 10`} />)}
          </g>
        )}

        {/* The shadow sits under the block itself, whatever the field's shape */}
        <ellipse cx={(slab.bounds.minX + slab.bounds.maxX) / 2} cy={groundY} rx={Math.max(60, (slab.bounds.maxX - slab.bounds.minX) / 2 + 12)} ry="11" fill="hsl(var(--foreground) / 0.10)" />
        {slab.sides.map((s, i) => (
          <g key={i}>
            <polygon points={s.soil} fill={`hsl(var(--tertiary, var(--secondary)) / ${s.facingLeft ? 0.55 : 0.8})`} />
            {s.water && <polygon points={s.water} fill="hsl(var(--info) / 0.8)" />}
            {s.waterLine && <path d={`M${s.waterLine[0].x.toFixed(1)} ${s.waterLine[0].y.toFixed(1)} L${s.waterLine[1].x.toFixed(1)} ${s.waterLine[1].y.toFixed(1)}`} stroke="hsl(var(--card) / 0.7)" strokeWidth="1.5" strokeDasharray="3 4" />}
          </g>
        ))}
        <polygon points={slab.top} fill="hsl(var(--primary))" style={look ? { fill: look.whole } : undefined} stroke="hsl(var(--primary-variant, var(--primary)))" strokeWidth="2" strokeLinejoin="round" />
        <clipPath id="lf-field-top"><polygon points={slab.top} /></clipPath>
        <g clipPath="url(#lf-field-top)">
          {/* each quarter in the colour of its own satellite reading */}
          {look?.quarters && FIELD_QUARTERS.map((q) => <polygon key={q} points={slab.quarters[q].area} style={{ fill: look.quarters![q] }} />)}
          {slab.rows.map(([a, b], i) => <path key={i} d={`M${a.x.toFixed(1)} ${a.y.toFixed(1)} L${b.x.toFixed(1)} ${b.y.toFixed(1)}`} stroke={look ? 'hsl(var(--foreground) / 0.16)' : 'hsl(var(--primary-variant, var(--primary)) / 0.9)'} strokeWidth="5" />)}
        </g>
        {look && <polygon points={slab.top} fill="none" stroke="hsl(var(--foreground) / 0.3)" strokeWidth="2" strokeLinejoin="round" />}
        {plantHeight > 0 && slab.plants.map((p, i) => {
          if (i % step !== 0) return null;
          const g = plantGlyph(plantForm, p.x, p.y, plantHeight);
          const colour = plantColour(slab.plantQuarters[i]);
          return (
            <g key={i} style={{ stroke: colour, fill: colour }}>
              <path fill="none" strokeWidth={g.width} strokeLinecap="round" d={g.d} />
              {g.dots.map(([cx, cy, r], k) => <circle key={k} cx={cx.toFixed(1)} cy={cy.toFixed(1)} r={r.toFixed(1)} stroke="none" />)}
            </g>
          );
        })}

        {weakAreas && (
          <g>
            {/* keeps only the picture's "lower" class (its red); the colour drawn is the theme's, not the picture's */}
            <filter id="lf-weak-only" colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  4 -4 0 0 -0.9" /></filter>
            <mask id="lf-weak-mask" maskUnits="userSpaceOnUse" x="0" y="0" width={SCENE_W} height={SCENE_H}>
              <image href={weakAreas.url} width="1" height="1" preserveAspectRatio="none" transform={weakAreas.transform} filter="url(#lf-weak-only)" style={{ imageRendering: 'pixelated' }} />
            </mask>
            <g clipPath="url(#lf-field-top)" mask="url(#lf-weak-mask)">
              <rect x="0" y="0" width={SCENE_W} height={SCENE_H} style={{ fill: WEAK_AREA_COLOUR }} opacity="0.78" />
            </g>
          </g>
        )}

        {shown.map(({ pin, a, stem }) => {
          const Icon = pin.icon;
          return (
            <g key={pin.key}>
              <path d={`M${a.x.toFixed(1)} ${a.y.toFixed(1)} v${-stem}`} stroke="hsl(var(--foreground) / 0.55)" strokeWidth="2" />
              <circle cx={a.x} cy={a.y} r="4" fill="hsl(var(--card))" stroke="hsl(var(--foreground) / 0.6)" strokeWidth="2" />
              <circle cx={a.x} cy={a.y - stem - 19} r="21" fill={TONE_FILL[pin.tone]} stroke="hsl(var(--card))" strokeWidth="3" />
              <Icon x={a.x - 11} y={a.y - stem - 30} width={22} height={22} color="hsl(var(--card))" strokeWidth={2.2} />
            </g>
          );
        })}
      </svg>

      {onFieldSelect && (
        <button type="button" onClick={onFieldSelect} aria-label={fieldSelectLabel} className="lf-at"
          style={{ left: pct(slab.bounds.minX, SCENE_W), top: top(slab.bounds.bottom - 150), width: pct(slab.bounds.maxX - slab.bounds.minX, SCENE_W), height: pct(150, viewH), transform: 'none', background: 'transparent' }} />
      )}
      {shown.map(({ pin, a, stem }) => {
        return (
          <button key={pin.key} type="button" onClick={pin.onSelect} className="lf-at" style={{ left: pct(a.x, SCENE_W), top: top(a.y - stem - 30), minWidth: 'var(--lf-tap)', minHeight: 'var(--lf-tap)', display: 'grid', placeItems: 'start center' }}>
            <span className={`lf-pill lf-pill-sm ${TONE_PILL[pin.tone]}`} style={{ transform: 'translateY(-70%)', maxWidth: '40vw', overflow: 'hidden', textOverflow: 'ellipsis' }}>{pin.label}</span>
          </button>
        );
      })}
      {stageLabel && (
        <div className="lf-at" style={{ left: 0, top: top(labelY), transform: 'translateY(-50%)', maxWidth: '48%' }}>
          <span className="lf-pill lf-pill-sm bg-card text-primary border-[1.5px] border-primary" style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>{stageLabel}</span>
        </div>
      )}
      {waterLabel && (
        <div className="lf-at" style={{ left: 'auto', insetInlineEnd: 0, top: top(labelY), transform: 'translateY(-50%)', maxWidth: '48%' }}>
          <span className="lf-pill lf-pill-sm bg-card text-info border-[1.5px] border-info" style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>{waterLabel}</span>
        </div>
      )}
    </div>
  );
});
