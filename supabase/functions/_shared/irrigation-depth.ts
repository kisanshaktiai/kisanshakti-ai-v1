/**
 * irrigation-depth.ts — HOW MUCH WATER ONE IRRIGATION IS, one definition for every edge function.
 *
 * 2026-12-29 — created. The schedule card printed the university's depth for the crop stage, while the
 *   daily alert asked for the whole root-zone deficit divided by the method's efficiency. On sugarcane in
 *   grand growth the two amounts differed by almost two times on the same field.
 *
 * ORDER OF AUTHORITY for a surface irrigation
 *   1. stage — the depth a state agricultural university prints for the crop's stage
 *      (decision_rules.irrigation_depth_mm_min/max);
 *   2. crop  — the depth printed for the crop: by the land's own state for its soil
 *      (sci_method_registry IRRIGATION_DEPTH_GUIDE_IN, params.states), else by the national
 *      irrigation guide (params.depth_mm);
 *   3. need  — the field's own need, never above the deepest irrigation the guide prints
 *      (params.max_single_irrigation_mm).
 * Inside a printed range the field's own need (root-zone depletion / efficiency) decides the figure.
 *
 * INVARIANTS
 * - Pure, except loadStageDepthRules. No crop, soil, stage or method name and no agronomic number is
 *   written here: every value comes from a row the caller passes in.
 * - Without the registry row the need is returned as it is; nothing is invented and nothing is blocked.
 */

type Row = Record<string, unknown>;
const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
const num = (v: unknown): number | null =>
  v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v);
const list = (v: unknown): string[] => (Array.isArray(v) ? v : []).map(norm).filter(Boolean);
const OPEN = new Set(["all", "any"]);

export const DEPTH_GUIDE_METHOD_ID = "IRRIGATION_DEPTH_GUIDE_IN";

export interface DepthRange { min: number; max: number }
export type DepthBasis = "university_stage_depth" | "crop_guide_depth" | "field_need" | "field_need_limited_to_one_irrigation";

const range = (lo: unknown, hi: unknown): DepthRange | null => {
  const a = num(lo), b = num(hi) ?? a;
  return a !== null && b !== null && a > 0 && b >= a ? { min: a, max: b } : null;
};

export interface StageDepthContext {
  cropCode: string | null;
  regionCode: string | null;
  /** crop_stage_master.growth_stage of the land's current stage. */
  growthStage: string | null;
  cropCycle: string | null;
  cultivationMethod: string | null;
  /** lands.irrigation_type; an unknown method never hides a rule (the schedule's convention). */
  irrigationType: string | null;
}

/** The university's depth for this field's crop stage; null when no rule was printed for its situation. */
export function stageDepth(rules: readonly Row[], c: StageDepthContext): (DepthRange & { ruleId: string }) | null {
  if (!norm(c.cropCode) || !norm(c.growthStage)) return null;
  const fits = (cell: unknown, mine: unknown) => !norm(cell) || OPEN.has(norm(cell)) || norm(cell) === norm(mine);
  const listFits = (cell: unknown, mine: unknown, unknownPasses: boolean) => {
    const l = list(cell);
    if (!l.length || l.some((x) => OPEN.has(x))) return true;
    return norm(mine) ? l.includes(norm(mine)) : unknownPasses;
  };
  const candidates = rules.filter((r) =>
    r.is_active !== false && norm(r.crop_code) === norm(c.cropCode) &&
    list(r.stage_applicable).includes(norm(c.growthStage)) &&
    fits(r.region_code, c.regionCode) && fits(r.crop_cycle, c.cropCycle) &&
    listFits(r.cultivation_method_applicable, c.cultivationMethod, false) &&
    listFits(r.irrigation_method_applicable, c.irrigationType, true) &&
    range(r.irrigation_depth_mm_min, r.irrigation_depth_mm_max) !== null);
  // The rule written for the nearest situation first: own state, then own way of planting.
  const own = (r: Row) => (norm(r.region_code) ? 2 : 0) + (list(r.cultivation_method_applicable).includes(norm(c.cultivationMethod)) ? 1 : 0);
  candidates.sort((a, b) => own(b) - own(a) || String(a.rule_id).localeCompare(String(b.rule_id)));
  const r = candidates[0];
  return r ? { ...range(r.irrigation_depth_mm_min, r.irrigation_depth_mm_max)!, ruleId: String(r.rule_id) } : null;
}

/** The printed range for the crop on this land, from the registry row's params: own state first, then national. */
export function cropGuideDepth(guide: Row | null | undefined, l: { cropCode: string | null; regionCode: string | null; soilType: string | null }): DepthRange | null {
  const crop = norm(l.cropCode);
  if (!crop) return null;
  const of = (v: unknown) => (Array.isArray(v) ? range(v[0], v[1]) : null);
  const state = ((guide?.states ?? {}) as Record<string, Row>)[String(l.regionCode ?? "").trim().toUpperCase()];
  // A state's figure holds for the soils it was printed for and for no other.
  if (state && list(state.soils).includes(norm(l.soilType))) {
    const own = of(((state.depth_mm ?? {}) as Record<string, unknown>)[crop]);
    if (own) return own;
    const rest = of(state.other_crops_mm);
    if (rest && !list(state.other_crops_except).includes(crop)) return rest;
  }
  return of(((guide?.depth_mm ?? {}) as Record<string, unknown>)[crop]);
}

/** True when the method spreads water over the soil surface; an unknown method counts as surface. */
export function isSurfaceMethod(guide: Row | null | undefined, irrigationType: string | null): boolean {
  if (!norm(irrigationType)) return true;
  return list(guide?.surface_methods).includes(norm(irrigationType));
}

/** Share of the water given that reaches the root zone (IRRIGATION_METHOD_PARAMS.efficiency). */
export function methodEfficiency(params: Row | null | undefined, irrigationType: string | null): number | null {
  const t = (params?.efficiency ?? {}) as Record<string, unknown>;
  const v = num(t[String(irrigationType ?? "").trim().toUpperCase()] ?? t.default);
  return v !== null && v > 0 && v <= 1 ? v : null;
}

export interface OneIrrigation { grossMm: number; basis: DepthBasis; printed: DepthRange | null }

/** Depth to give at one irrigation. `needNetMm` is the water missing from the root zone. */
export function oneIrrigation(i: {
  needNetMm: number; efficiency: number; surface: boolean;
  stage: DepthRange | null; crop: DepthRange | null; maxSingleMm: number | null;
}): OneIrrigation | null {
  if (!(i.needNetMm > 0) || !(i.efficiency > 0)) return null;
  const need = i.needNetMm / i.efficiency;
  const printed = i.surface ? (i.stage ?? i.crop) : null;
  if (printed) {
    return { grossMm: Math.min(printed.max, Math.max(printed.min, need)), basis: i.stage ? "university_stage_depth" : "crop_guide_depth", printed };
  }
  // Sprinkler and the like have no printed minimum, but one run still never exceeds the deepest printed irrigation.
  const max = i.crop?.max ?? i.maxSingleMm;
  return max !== null && need > max
    ? { grossMm: max, basis: "field_need_limited_to_one_irrigation", printed: null }
    : { grossMm: need, basis: "field_need", printed: null };
}

/**
 * Depletion at which the next irrigation is due. Where the university prints the depth for the stage,
 * the field is irrigated when the root zone can take up what that irrigation delivers, so the day and the
 * amount belong together. Otherwise the FAO-56 readily available water stands unchanged.
 */
export function refillPointMm(rawMm: number, stage: DepthRange | null, efficiency: number | null, surface: boolean): number {
  return stage && surface && efficiency !== null ? Math.min(rawMm, stage.max * efficiency) : rawMm;
}

/** Every active rule that carries a printed depth. Read tolerantly: no column or no row gives an empty list. */
// deno-lint-ignore no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- database client
export async function loadStageDepthRules(supabase: any): Promise<Row[]> {
  try {
    const { data, error } = await supabase.from("decision_rules")
      .select("rule_id, crop_code, stage_applicable, region_code, crop_cycle, cultivation_method_applicable, irrigation_method_applicable, irrigation_depth_mm_min, irrigation_depth_mm_max, is_active")
      .eq("is_active", true).not("irrigation_depth_mm_min", "is", null);
    if (error) { console.warn(`[IRRIGATION_DEPTH] stage depths not read: ${error.message}`); return []; }
    return (data ?? []) as Row[];
  } catch (e) {
    console.warn(`[IRRIGATION_DEPTH] stage depths not read: ${String(e)}`);
    return [];
  }
}
