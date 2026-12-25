import type { FieldSky, Quarter } from '@/hooks/useFieldSky';

/**
 * The one thing the page says first. It only orders what useFieldSky already decided; there is no threshold here.
 * A field that is wrong as a whole comes before one weak side, and a weak side before "all is well".
 */
export type SkyVerdict =
  | 'below' | 'behind' | 'slower' | 'corner' | 'above' | 'ok'
  | 'paused' | 'too_small' | 'before_sowing' | 'clouds' | 'no_picture' | 'seen_only';

/** the pipeline's own reason for the newest pass. Only this says "small": an old picture without a grade says nothing about the field's size. */
export const isSmallField = (sky: FieldSky): boolean => sky.zone.reason === 'field_too_small';
/** a reading that carries no judgement: graded too weak, or never graded. The picture and the reading are still shown as they are. */
export const cannotJudge = (sky: FieldSky): boolean => sky.latest != null && ['insufficient', 'unrated'].includes(String(sky.sky.evidence ?? '').toLowerCase());

/** the side of the field to walk to, by the pipeline's own "where to check": growth first, moisture when only that differs */
export function weakSide(sky: FieldSky): { quarter: Quarter; green: boolean; moist: boolean; repeated: boolean } | null {
  if (!sky.cropActive || cannotJudge(sky) || sky.state === 'unclear' || sky.state === 'no_data' || sky.stage.state === 'before_sowing') return null;
  const g = sky.zone.level !== 'none' ? sky.zone.quarter : null;
  const w = sky.zone.water.level !== 'none' ? sky.zone.water.quarter : null;
  const quarter = g ?? w;
  if (!quarter) return null;
  return { quarter, green: g != null, moist: w === quarter, repeated: (g ? sky.zone.level : sky.zone.water.level) === 'check' };
}

/** how this crop was started, from what its stage counts its days from (crop_stage_master.das_reference); a transplanted crop was sown first */
export function startedBy(sky: FieldSky): 'planting' | 'ratoon_initiation' | 'transplanting' | 'sowing' {
  const st = sky.stage;
  const reference = st.index != null ? st.ladder[st.index]?.dasReference ?? null : null;
  return reference === 'planting' ? 'planting' : reference === 'ratoon_initiation' ? 'ratoon_initiation' : reference === 'transplanting' && st.transplantAfter == null ? 'transplanting' : 'sowing';
}

export function skyVerdict(sky: FieldSky): SkyVerdict {
  switch (sky.state) {
    case 'crop_on_hold': return 'paused';
    case 'no_data': return 'no_picture';
    case 'unclear': return 'clouds';
    case 'something_wrong': return sky.stage.state === 'below' ? 'below' : 'behind';
    default: break;
  }
  if (sky.stage.state === 'before_sowing') return 'before_sowing';
  if (cannotJudge(sky)) return isSmallField(sky) ? 'too_small' : 'seen_only';
  if (weakSide(sky)) return 'corner';
  if (sky.state === 'slower') return 'slower';
  if (sky.state === 'above_band') return 'above';
  if (sky.state === 'as_expected') return 'ok';
  return 'seen_only';
}

export type WaterVerdict = 'dry_both' | 'dry' | 'leaves_drier' | 'standing' | 'ok' | 'not_worked_out';
/** `irrigationNeeded === null` means the balance has no answer for this field yet. It is never shown as "enough water". */
export function waterVerdict(sky: FieldSky): WaterVerdict {
  const w = sky.water;
  if (w.irrigationNeeded === true) return w.agreeing >= 2 ? 'dry_both' : 'dry';
  if ((w.surfaceEvidencePx ?? 0) > 0) return 'standing';
  if (w.agreeing >= 1) return 'leaves_drier';
  return w.irrigationNeeded === false ? 'ok' : 'not_worked_out';
}

export type GreenChange = 'more' | 'less' | 'same';
/** Older picture against the newest: "same" while the pipeline's 95% intervals of the two days overlap. Null without both intervals. */
export function greenChange(older: FieldSky['history'][number] | undefined, newest: FieldSky['history'][number] | undefined): GreenChange | null {
  if (!older || !newest || older.low == null || older.high == null || newest.low == null || newest.high == null) return null;
  return newest.low > older.high ? 'more' : newest.high < older.low ? 'less' : 'same';
}
