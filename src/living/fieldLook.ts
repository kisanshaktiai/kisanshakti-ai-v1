/**
 * How the field block on the home screen is coloured from what the satellite saw.
 *
 * Nothing here decides agronomy. It turns three facts the app already holds into colours:
 *   - the crop's own stage table (crop_stage_master expected NDVI band per stage, as useFieldSky reads it)
 *   - the newest clear satellite reading of the field and of its four quarters (pipeline, ndvi_data)
 *   - the field state useFieldSky already worked out (a verdict exists only on a fresh, graded reading)
 *
 * Two things move the colour, both away from the theme's crop green:
 *   ripeness   after the crop's greenest stage, the stage table itself expects less green. The field is
 *              drawn that much riper (golden), so a crop near harvest does not look like a sick crop.
 *   shortfall  how far an area's greenness is under the lowest value the stage table expects for this
 *              stage. A small shortfall turns the area yellow, a large one the colour of dry straw.
 * The steps of the shortfall scale are drawing constants only. Whether the farmer is told to act is
 * decided elsewhere (the pipeline's "check this quarter" result and the proactive rules), never here.
 */
import type { FieldSky, Quarter } from '@/hooks/useFieldSky';

export interface FieldLook { whole: string; quarters: Record<Quarter, string> | null; ripeness: number }

/** Field states that rest on a fresh reading the pipeline graded as usable. Other states get no satellite colour. */
const READ_STATES = new Set(['as_expected', 'above_band', 'slower', 'something_wrong']);
/** Drawing scale: an area this far (as a share) under the stage's lowest expected greenness is drawn fully dry. */
const FULL_SHORTFALL = 0.5;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const pc = (v: number) => `${Math.round(clamp01(v) * 100)}%`;
const mid = (a: number | null, b: number | null) => (a != null && b != null ? (a + b) / 2 : a ?? b);

/** 0 while the crop is still building up to its greenest stage; rises toward 1 as the stage table expects less green after it. */
export function ripenessOf(ladder: FieldSky['stage']['ladder'], index: number | null): number {
  if (index == null) return 0;
  const mids = ladder.map((s) => mid(s.ndviMin, s.ndviMax));
  let peak = -1, greenest = 0;
  mids.forEach((m, i) => { if (m != null && m > greenest) { greenest = m; peak = i; } });
  const now = mids[index];
  if (peak < 0 || index <= peak || now == null || greenest <= 0) return 0;
  return clamp01(1 - now / greenest);
}

/** 0 when the reading reaches the stage's lowest expected greenness; 1 when it is FULL_SHORTFALL or more under it. */
export function shortfallOf(ndvi: number | null, expectedMin: number | null): number {
  if (ndvi == null || expectedMin == null || expectedMin <= 0) return 0;
  return clamp01((1 - ndvi / expectedMin) / FULL_SHORTFALL);
}

/** Theme colours only: crop green, the warning yellow for ripe or yellowing, the soil colour for dry. */
export function toneOf(ripeness: number, shortfall: number): string {
  const yellow = Math.max(ripeness, Math.min(1, shortfall * 2));
  const dry = shortfall > 0.5 ? (shortfall - 0.5) * 2 : 0;
  const grown = `color-mix(in srgb, hsl(var(--warning)) ${pc(yellow)}, hsl(var(--primary)))`;
  return dry > 0 ? `color-mix(in srgb, hsl(var(--tertiary, var(--secondary))) ${pc(dry)}, ${grown})` : grown;
}

/** The colours for the block, or null when there is no fresh graded reading to draw (the block keeps its plain look). */
export function fieldLook(sky: Pick<FieldSky, 'cropActive' | 'state' | 'stage' | 'zone'>): FieldLook | null {
  if (!sky.cropActive || !READ_STATES.has(sky.state) || !sky.stage.reading) return null;
  const ripeness = ripenessOf(sky.stage.ladder, sky.stage.index);
  const tone = (ndvi: number | null) => toneOf(ripeness, shortfallOf(ndvi, sky.stage.expectedMin));
  // Quarters get their own colour only when the pipeline itself found a real difference inside the field
  // (zone level watch/check). On a small field, or when the gap is within noise, it reports none: one colour then.
  const q = sky.zone.level !== 'none' ? sky.zone.quarters : null;
  return {
    ripeness,
    whole: tone(sky.stage.reading.value),
    quarters: q ? { NE: tone(q.NE.ndvi), NW: tone(q.NW.ndvi), SE: tone(q.SE.ndvi), SW: tone(q.SW.ndvi) } : null,
  };
}
