/**
 * PROVENANCE: verbatim copy of supabase/functions/weather/water-reference.ts, made 2026-12-28.
 * An Edge Function upload contains only its own folder plus _shared, so the crop
 * schedule cannot import a sibling function's file. The weather function stays the
 * source of truth: change it there and re-copy here.
 */
/**
 * Crop water reference for one crop season: which published Kc data applies to
 * this land's crop, and the Kc of a given day from it.
 *
 * Everything here is pure (no database, no clock). The caller reads the rows
 * of crop_kc_equation, crop_kc_curve, crop_kc_stage_measured,
 * crop_water_requirement and crop_root_zone_parameter and passes them in.
 *
 * Rules
 *  - A row is used only when it was written for this crop, this state, this
 *    crop cycle, this season and this cultivation method. A row that names a
 *    season cannot be used when the season of the crop is not known.
 *  - The order in which the sources are tried, and the review statuses that
 *    make a row usable, come from the registry row KC_REFERENCE_POLICY.
 *  - A source that has no value for a day (before the first day its equation
 *    is valid for) is skipped for that day and the next source is tried.
 *  - Past the last day a source was published for, its last value is held and
 *    the day is marked. Nothing is extrapolated.
 *
 * CREATED: 2026-12-23
 */

import { kcFromEquation, kcFromPeriods, kcFromStages, type KcPeriod } from "./water-demand.ts";

const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export interface SeasonWaterContext {
  cropCode: string;
  /** "IN-MH" style code of the land's state; null when the land has no state. */
  regionCode: string | null;
  /** Crop cycle of the season ("plant", "ratoon", or the crop's single-cycle value). */
  cropCycle: string | null;
  /** Season name from the published sowing windows; null when it cannot be decided. */
  season: string | null;
  cultivationMethod: string | null;
  /** Total crop period of the season's schedule, in days; null when not known. */
  totalDays: number | null;
}

export type KcSourceKind = "equation" | "curve" | "stage_measured" | "fao_stage";

export interface KcPolicyTier { source: KcSourceKind; statuses: string[] }

export interface KcReference {
  kind: KcSourceKind;
  /** equation_code, curve_code, measurement_code, or "fao56:<crop>:<cycle>". */
  code: string;
  reviewStatus: string;
  /** Lowest and highest Kc the source gives over its whole period. */
  kcMin: number;
  kcMax: number;
  /** Last day after planting the source was published for. */
  lastDay: number;
  /** First day after planting on which the source gives its highest Kc. */
  peakDay: number;
  valueAt: (dayAfterPlanting: number) => number | null;
}

export interface KcForDay {
  kc: number;
  reference: KcReference;
  /** True when the day lies past the source's published period and its last value was held. */
  heldPastPeriod: boolean;
}

type Row = Record<string, unknown>;

/** The crop cycles a row written for `rowCycle` may serve. */
function cycleFits(rowCycle: unknown, ctxCycle: string | null, singleCycleValues: readonly string[]): boolean {
  const r = norm(rowCycle), c = norm(ctxCycle);
  if (!r) return true;
  if (r === c) return true;
  // A crop with one cycle only is stored under the single-cycle value; a row written for the
  // plant crop describes it. A ratoon row never does.
  return singleCycleValues.includes(c) && r === "plant";
}

function contextFits(row: Row, ctx: SeasonWaterContext, singleCycleValues: readonly string[], regional: boolean): boolean {
  if (norm(row.crop_code) !== norm(ctx.cropCode)) return false;
  if (row.is_active === false) return false;
  if (regional) {
    // An institute row says which cultivation method it was measured on (or that it names none).
    // Until the table carries that column the row cannot be matched to a land, so it is not used.
    if (!("cultivation_method" in row)) return false;
    // A measurement belongs to the state it was made in.
    if (!norm(ctx.regionCode) || norm(row.region_code) !== norm(ctx.regionCode)) return false;
  }
  if (!cycleFits(row.crop_cycle, ctx.cropCycle, singleCycleValues)) return false;
  if (norm(row.season) && norm(row.season) !== norm(ctx.season)) return false;
  if (norm(row.cultivation_method) && norm(row.cultivation_method) !== norm(ctx.cultivationMethod)) return false;
  return true;
}

/** A row written for exactly this cultivation method comes before a row that names none. */
function specificity(row: Row, ctx: SeasonWaterContext): number {
  return (norm(row.cultivation_method) && norm(row.cultivation_method) === norm(ctx.cultivationMethod) ? 2 : 0)
    + (norm(row.season) ? 1 : 0);
}

function bounds(valueAt: (d: number) => number | null, lastDay: number): { min: number; max: number; peakDay: number } | null {
  let min = Infinity, max = -Infinity, peakDay = 0;
  for (let d = 0; d <= lastDay; d++) {
    const v = valueAt(d);
    if (v === null) continue;
    if (v < min) min = v;
    if (v > max) { max = v; peakDay = d; }
  }
  return Number.isFinite(min) && Number.isFinite(max) ? { min, max, peakDay } : null;
}

function equationReference(row: Row, ctx: SeasonWaterContext): KcReference | null {
  const coefficients = Array.isArray(row.coefficients) ? row.coefficients.map((c) => Number(c)) : [];
  // The crop period of the season itself; the period printed with the equation only when the season has none.
  const total = ctx.totalDays ?? num(row.total_days_as_printed);
  if (!coefficients.length || total === null || !(total > 0)) return null;
  const lastDay = Math.round(total);
  // Some equations are printed with a first day they hold from; before it the institute's table applies.
  const validFrom = num(row.valid_from_day) ?? 0;
  const valueAt = (d: number) => (d < validFrom ? null : kcFromEquation(coefficients, d, total));
  const b = bounds(valueAt, lastDay);
  if (!b) return null;
  return { kind: "equation", code: String(row.equation_code), reviewStatus: norm(row.review_status), kcMin: b.min, kcMax: b.max, lastDay, peakDay: b.peakDay, valueAt };
}

function curveReference(code: string, rows: Row[]): KcReference | null {
  const periods: KcPeriod[] = [];
  for (const r of rows) {
    const unit = norm(r.period_unit), start = num(r.period_start), end = num(r.period_end), kc = num(r.kc);
    if ((unit !== "week" && unit !== "day") || start === null || end === null || kc === null) return null;
    periods.push({ unit, start, end, kc });
  }
  if (!periods.length) return null;
  const lastDay = Math.max(...periods.map((p) => (p.unit === "week" ? p.end * 7 : p.end)));
  // A table that starts at week 1 has no row for the planting day itself; that day takes the first row.
  const firstDay = Math.min(...periods.map((p) => (p.unit === "week" ? (p.start - 1) * 7 + 1 : p.start)));
  const valueAt = (d: number) => kcFromPeriods(periods, Math.max(d, firstDay));
  const b = bounds(valueAt, lastDay);
  if (!b) return null;
  return { kind: "curve", code, reviewStatus: norm(rows[0].review_status), kcMin: b.min, kcMax: b.max, lastDay, peakDay: b.peakDay, valueAt };
}

/** Stage averages measured on a lysimeter: each stage holds its own average for its printed length. */
function stageMeasuredReference(code: string, rows: Row[]): KcReference | null {
  const stages = [...rows].sort((a, b) => (num(a.stage_order) ?? 0) - (num(b.stage_order) ?? 0));
  const periods: KcPeriod[] = [];
  let day = 0;
  for (const s of stages) {
    const length = num(s.duration_days), kc = num(s.kc_lysimeter);
    if (length === null || !(length > 0) || kc === null) return null;
    periods.push({ unit: "day", start: day === 0 ? 0 : day + 1, end: day + length, kc });
    day += length;
  }
  if (!periods.length) return null;
  const valueAt = (d: number) => kcFromPeriods(periods, d);
  const b = bounds(valueAt, day);
  if (!b) return null;
  return { kind: "stage_measured", code, reviewStatus: norm(rows[0].review_status), kcMin: b.min, kcMax: b.max, lastDay: day, peakDay: b.peakDay, valueAt };
}

function faoStageReference(row: Row): KcReference | null {
  const s = {
    kcIni: num(row.kc_ini), kcMid: num(row.kc_mid), kcEnd: num(row.kc_end),
    lIni: num(row.l_ini_days), lDev: num(row.l_dev_days), lMid: num(row.l_mid_days), lLate: num(row.l_late_days),
  };
  if (Object.values(s).some((v) => v === null)) return null;
  const stages = s as { kcIni: number; kcMid: number; kcEnd: number; lIni: number; lDev: number; lMid: number; lLate: number };
  const lastDay = stages.lIni + stages.lDev + stages.lMid + stages.lLate;
  const valueAt = (d: number) => kcFromStages(stages, d);
  const b = bounds(valueAt, lastDay);
  if (!b) return null;
  return {
    kind: "fao_stage", code: `fao56:${norm(row.crop_code)}:${norm(row.crop_cycle) || "any"}`,
    reviewStatus: norm(row.review_status), kcMin: b.min, kcMax: b.max, lastDay, peakDay: b.peakDay, valueAt,
  };
}

function grouped(rows: Row[], key: string): Map<string, Row[]> {
  const m = new Map<string, Row[]>();
  for (const r of rows) {
    const k = String(r[key] ?? "");
    if (!k) continue;
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(r);
  }
  return m;
}

export interface KcSourceRows {
  equations: Row[];
  curves: Row[];
  stageMeasured: Row[];
  fao: Row[];
}

/**
 * The usable Kc sources of one season, in the order of the policy. Empty when
 * no published data fits the crop, state, cycle, season and method.
 */
export function kcReferencesForSeason(
  ctx: SeasonWaterContext,
  rows: KcSourceRows,
  policy: { tiers: KcPolicyTier[]; singleCycleValues: string[] },
): KcReference[] {
  const single = (policy.singleCycleValues ?? []).map(norm);
  const out: KcReference[] = [];
  for (const tier of policy.tiers ?? []) {
    const statuses = new Set((tier.statuses ?? []).map(norm));
    const usable = (r: Row) => statuses.has(norm(r.review_status));
    const bySpecificity = (a: Row, b: Row) => specificity(b, ctx) - specificity(a, ctx);
    if (tier.source === "equation") {
      for (const r of rows.equations.filter((r) => usable(r) && contextFits(r, ctx, single, true)).sort(bySpecificity)) {
        const ref = equationReference(r, ctx);
        if (ref) out.push(ref);
      }
    } else if (tier.source === "curve") {
      const sets = [...grouped(rows.curves.filter((r) => usable(r) && contextFits(r, ctx, single, true)), "curve_code")]
        .sort((a, b) => bySpecificity(a[1][0], b[1][0]));
      for (const [code, set] of sets) {
        const ref = curveReference(code, set);
        if (ref) out.push(ref);
      }
    } else if (tier.source === "stage_measured") {
      const sets = [...grouped(rows.stageMeasured.filter((r) => usable(r) && contextFits(r, ctx, single, true)), "measurement_code")]
        .sort((a, b) => bySpecificity(a[1][0], b[1][0]));
      for (const [code, set] of sets) {
        const ref = stageMeasuredReference(code, set);
        if (ref) out.push(ref);
      }
    } else if (tier.source === "fao_stage") {
      // FAO-56 rows carry no state and no season: they are the general curve of the crop.
      for (const r of rows.fao.filter((r) => usable(r) && contextFits(r, ctx, single, false))) {
        const ref = faoStageReference(r);
        if (ref) out.push(ref);
      }
    }
  }
  return out;
}

/**
 * Kc of one day. The sources are tried in order. A source with no value for a
 * day inside its period (the days before its equation holds) is skipped for
 * that day. A day past a source's published period takes that source's last
 * value, marked as held; a lower source is not consulted for it.
 */
export function kcForSeasonDay(references: readonly KcReference[], dayAfterPlanting: number): KcForDay | null {
  if (!Number.isFinite(dayAfterPlanting) || dayAfterPlanting < 0) return null;
  for (const reference of references) {
    if (dayAfterPlanting > reference.lastDay) {
      // The crop has outlasted this source's published period: its last value is held.
      const kc = reference.valueAt(reference.lastDay);
      if (kc !== null) return { kc, reference, heldPastPeriod: true };
      continue;
    }
    const kc = reference.valueAt(dayAfterPlanting);
    if (kc !== null) return { kc, reference, heldPastPeriod: false };
  }
  return null;
}

export interface RootZone { rootDepthM: number; depletionFractionP: number; code: string }

/**
 * Root depth and depletion fraction of the crop from crop_root_zone_parameter.
 * Root depth is the lower bound of the published range of maximum depth, the
 * same convention the daily engine has always used.
 */
export function rootZoneForCrop(cropCode: string, regionCode: string | null, rows: Row[], statuses: readonly string[]): RootZone | null {
  const ok = new Set(statuses.map(norm));
  const fit = rows.filter((r) => norm(r.crop_code) === norm(cropCode) && r.is_active !== false && ok.has(norm(r.review_status)));
  const own = fit.filter((r) => norm(r.region_code) && norm(r.region_code) === norm(regionCode));
  const row = (own.length ? own : fit.filter((r) => !norm(r.region_code)))[0];
  if (!row) return null;
  const depth = num(row.max_root_depth_min_m), p = num(row.depletion_fraction_p);
  if (depth === null || !(depth > 0) || p === null || !(p > 0 && p < 1)) return null;
  return { rootDepthM: depth, depletionFractionP: p, code: `root_zone:${norm(row.crop_code)}` };
}

/**
 * Day after planting on which the crop's maximum root depth is reached: the
 * start of the mid-season of the FAO-56 stage lengths of the crop (Annex 8),
 * or, when the crop has no stage lengths, the day its Kc source first peaks.
 */
export function dayOfMaxRootDepth(
  ctx: SeasonWaterContext,
  faoRows: Row[],
  references: readonly KcReference[],
  policy: { tiers: KcPolicyTier[]; singleCycleValues: string[] },
): number | null {
  const single = (policy.singleCycleValues ?? []).map(norm);
  const statuses = new Set((policy.tiers ?? []).filter((t) => t.source === "fao_stage").flatMap((t) => t.statuses ?? []).map(norm));
  for (const r of faoRows) {
    if (!statuses.has(norm(r.review_status)) || !contextFits(r, ctx, single, false)) continue;
    const ini = num(r.l_ini_days), dev = num(r.l_dev_days);
    if (ini !== null && dev !== null && ini + dev > 0) return ini + dev;
  }
  const peak = references[0]?.peakDay;
  return typeof peak === "number" && peak > 0 ? peak : null;
}
