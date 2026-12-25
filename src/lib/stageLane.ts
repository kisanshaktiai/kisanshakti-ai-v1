/**
 * The crop's lane of stages (crop_stage_master rows of one crop and one cultivation method), as the farmer
 * screens read it. Pure functions: windows and NDVI bands are used exactly as the table gives them.
 */
export interface LaneRow {
  id: string;
  das_min: number | null; das_max: number | null; das_reference: string | null; phenology_index: number | null;
  expected_ndvi_min: number | null; expected_ndvi_max: number | null;
}
/** the active schedule's own dates: what a stage's day window is counted from */
export interface CropDates { sowing: string | null; transplant: string | null }

const DAY_MS = 86400000;
export const dayDiff = (a: string, b: string): number | null => {
  const ms = new Date(a.slice(0, 10)).getTime() - new Date(b.slice(0, 10)).getTime();
  return Number.isFinite(ms) ? Math.round(ms / DAY_MS) : null;
};

/** The date a stage window counts from. A transplanted crop saved without a transplanting date counts from its sowing date. */
const anchorOf = (reference: string | null, dates: CropDates): string | null =>
  (reference === 'transplanting' ? dates.transplant ?? dates.sowing : dates.sowing ?? dates.transplant);

/** Day number of `date` in the count that `reference` uses; null when the crop has no date. */
export function dayInReference(date: string, reference: string | null, dates: CropDates): number | null {
  const anchor = anchorOf(reference, dates);
  return anchor ? dayDiff(date, anchor) : null;
}

/** Field preparation and other work whose window is over by day 0: nothing is growing yet, so it is not a crop stage. */
export const isBeforeCrop = (r: Pick<LaneRow, 'das_max'>): boolean => r.das_max != null && Number(r.das_max) <= 0;

/**
 * The lane in growing order, without the rows that end before the crop starts (the crop's current stage always stays).
 * Rows the table gives an order (phenology_index) keep it. A row without one goes where its own days put it, nursery days
 * before field days, instead of after harvest.
 */
export function orderLane<T extends LaneRow>(rows: T[], currentId: string | null): T[] {
  const kept = rows.filter((r) => r.id === currentId || !isBeforeCrop(r));
  const phase = (r: T) => (r.das_reference === 'nursery_sowing' ? 0 : 1);
  const from = (r: T) => Number(r.das_min ?? 0);
  const out = kept.filter((r) => r.phenology_index != null)
    .sort((a, b) => Number(a.phenology_index) - Number(b.phenology_index) || from(a) - from(b));
  const loose = kept.filter((r) => r.phenology_index == null).sort((a, b) => phase(a) - phase(b) || from(a) - from(b));
  for (const r of loose) {
    const at = out.findIndex((o) => phase(o) > phase(r) || (phase(o) === phase(r) && from(o) > from(r)));
    if (at < 0) out.push(r); else out.splice(at, 0, r);
  }
  return out;
}

export type PassStage<T> =
  /** the picture belongs to the stage the crop is in now */
  | { kind: 'current'; row: T }
  /** the picture is older than that stage: this is the stage whose days hold the day the picture was taken (null = the table has none) */
  | { kind: 'earlier'; row: T | null }
  /** the picture was taken before the crop was in the field */
  | { kind: 'before_crop' };

/**
 * Which stage a satellite picture has to be compared with: the stage on the day it was TAKEN, not today's.
 * The phenology engine decides the current stage; this only looks back from it, by the table's own day windows, when the
 * picture is older than the start of that stage. If the engine has the crop ahead of or behind the calendar, days cannot
 * say where the crop was, so the engine's stage is kept.
 */
export function stageOnPassDay<T extends LaneRow>(current: T, lane: T[], passDate: string, today: string, dates: CropDates): PassStage<T> {
  const start = dates.sowing ?? dates.transplant;
  if (!start) return { kind: 'current', row: current };
  if ((dayDiff(passDate, start) ?? 0) < 0) return { kind: 'before_crop' };
  const todayDay = dayInReference(today, current.das_reference, dates);
  const passDay = dayInReference(passDate, current.das_reference, dates);
  if (current.das_min == null || todayDay == null || passDay == null || todayDay < Number(current.das_min) || passDay >= Number(current.das_min)) return { kind: 'current', row: current };
  const holding = lane.filter((r) => {
    if (r.id === current.id || isBeforeCrop(r) || r.das_min == null || r.das_max == null) return false;
    const d = dayInReference(passDate, r.das_reference, dates);
    return d != null && d >= Number(r.das_min) && d <= Number(r.das_max);
  });
  // two rows can share the same days (one with an NDVI band, one without): the one with a band can be compared; then the later start
  const hasBand = (r: T) => (r.expected_ndvi_min != null && r.expected_ndvi_max != null ? 1 : 0);
  holding.sort((a, b) => hasBand(b) - hasBand(a) || (dayInReference(passDate, a.das_reference, dates)! - Number(a.das_min)) - (dayInReference(passDate, b.das_reference, dates)! - Number(b.das_min)));
  return { kind: 'earlier', row: holding[0] ?? null };
}
