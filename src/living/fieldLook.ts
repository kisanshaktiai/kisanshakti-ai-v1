/**
 * How the field block on the home screen is coloured from what the satellite saw.
 *
 * Nothing here decides agronomy, and nothing here is a scale of its own. The colour is the pipeline's NDVI colour
 * (ndviScience.NDVI_COLOR_STOPS, the same colours the satellite picture and the satellite page use) for the newest
 * reading of the field. So the home block, the picture laid on it and the satellite page always agree.
 *
 * A colour is drawn only for a fresh reading the pipeline graded low, medium or high (v_ndvi_decision_grade). It does
 * not wait for a stage verdict: a crop whose stage row has no expected NDVI band still shows what was read.
 * Whether the farmer is told to act is decided elsewhere (the pipeline's zone result and the proactive rules).
 */
import type { FieldSky, Quarter } from '@/hooks/useFieldSky';
import { ndviToColor } from '@/lib/ndviScience';

export interface FieldLook { whole: string; quarters: Record<Quarter, string> | null }

/** Evidence grades the pipeline treats as a measurement of this field. */
const GRADED = new Set(['low', 'medium', 'high']);

/** The colours for the block, or null when there is no fresh graded reading to draw (the block keeps its plain look). */
export function fieldLook(sky: Pick<FieldSky, 'cropActive' | 'sky' | 'stage' | 'zone'>): FieldLook | null {
  const fresh = sky.sky.state === 'clear' || sky.sky.state === 'hazy';
  if (!sky.cropActive || !fresh || !sky.stage.reading || !GRADED.has(String(sky.sky.evidence ?? '').toLowerCase())) return null;
  const tone = (ndvi: number | null) => (ndvi == null ? ndviToColor(sky.stage.reading!.value) : ndviToColor(ndvi));
  // Quarters get their own colour only when the pipeline itself found a real difference inside the field
  // (zone level watch/check). On a small field, or when the gap is within noise, it reports none: one colour then.
  const q = sky.zone.level !== 'none' ? sky.zone.quarters : null;
  return {
    whole: ndviToColor(sky.stage.reading.value),
    quarters: q ? { NE: tone(q.NE.ndvi), NW: tone(q.NW.ndvi), SE: tone(q.SE.ndvi), SW: tone(q.SW.ndvi) } : null,
  };
}
