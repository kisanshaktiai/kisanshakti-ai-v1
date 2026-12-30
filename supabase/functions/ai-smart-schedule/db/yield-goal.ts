/**
 * db/yield-goal.ts — the farmer's own yield goal, with the dose the university's equation gives for it.
 *
 * 2026-12-30 — A state recommendation gives one dose per season. For a higher goal the universities print a
 * soil-test equation (soil test crop response): fertilizer = a x target - b x soil test - c x farmyard manure.
 * The equations are rows of fertilizer_yield_target_equation (crop, state, season, printed targets, coefficients,
 * source), so nothing here names a crop, a season or a dose. The form offers only the targets that were printed
 * for this field's crop, season and water system, and asks for the three figures of the farmer's soil report.
 * Without a goal, or without the soil figures, the schedule is made with the season's dose as before.
 */
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.57.2";
import type { FertilizerPlan } from "./agronomy-repo.ts";

export interface YieldEquationRow {
  id: string; crop_code: string; region_code: string | null; season: string | null; crop_cycle: string | null;
  irrigation_type: string | null; variety_id: string | null; targets_t_ha: number[];
  n_target: number; n_soil: number; n_manure: number; p_target: number; p_soil: number; p_manure: number; k_target: number; k_soil: number; k_manure: number;
  soil_n_min: number | null; soil_p_min: number | null; soil_k_min: number | null;
  dose_fraction: number; source: string; authority: string | null;
}
export interface YieldGoalRequest { equationId: string; targetTHa: number; soilN: number; soilP: number; soilK: number }
export interface YieldGoal { row: YieldEquationRow; targetTHa: number; soil: { n: number; p: number; k: number } }
export interface FieldContext { cropCode: string | null; regionCode: string | null; season: string | null; cropCycle: string | null; irrigationType: string | null; varietyId: string | null }

const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
const HECTARE_IN_ACRES = 2.47105;
/** A report figure above these is in another unit (ppm, percent) or a typing slip; it is not used. */
const SOIL_MAX = { n: 1000, p: 200, k: 2000 };

export const tonnesPerAcre = (tHa: number) => Math.round(tHa / HECTARE_IN_ACRES);

/** An equation fits when every thing it names is the field's own. */
export function equationsForField(rows: YieldEquationRow[], f: FieldContext): YieldEquationRow[] {
  const fits = (named: unknown, mine: unknown) => !norm(named) || norm(named) === norm(mine);
  return rows.filter((r) => norm(r.crop_code) === norm(f.cropCode) && fits(r.region_code, f.regionCode) && fits(r.season, f.season)
    && fits(r.variety_id, f.varietyId) && fits(r.crop_cycle, f.cropCycle) && fits(r.irrigation_type, f.irrigationType));
}

export function sanitizeYieldGoal(raw: unknown): YieldGoalRequest | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const n = (v: unknown, max: number) => typeof v === "number" && Number.isFinite(v) && v > 0 && v <= max ? v : null;
  const soilN = n(r.soilN, SOIL_MAX.n), soilP = n(r.soilP, SOIL_MAX.p), soilK = n(r.soilK, SOIL_MAX.k), targetTHa = n(r.targetTHa, 1000);
  return typeof r.equationId === "string" && soilN && soilP && soilK && targetTHa ? { equationId: r.equationId, targetTHa, soilN, soilP, soilK } : null;
}

/** The dose for the goal, kg per hectare. A soil poorer than the poorest printed one is read as that one: the dose is not stretched. */
export function doseForGoal(g: YieldGoal, manureTHa: number): { n: number; p: number; k: number } {
  const r = g.row;
  const one = (a: number, b: number, c: number, soil: number, min: number | null) =>
    Math.max(0, Math.round((a * g.targetTHa - b * Math.max(soil, min ?? 0) - c * manureTHa) * r.dose_fraction));
  return {
    n: one(r.n_target, r.n_soil, r.n_manure, g.soil.n, r.soil_n_min),
    p: one(r.p_target, r.p_soil, r.p_manure, g.soil.p, r.soil_p_min),
    k: one(r.k_target, r.k_soil, r.k_manure, g.soil.k, r.soil_k_min),
  };
}

/** The season's plan with the goal's dose. The split days and percentages stay as printed for the season. */
export function applyYieldGoal(fert: FertilizerPlan, g: YieldGoal): FertilizerPlan {
  const dose = doseForGoal(g, fert.manure?.tPerHa ?? 0);
  const perAcre = { N: dose.n / HECTARE_IN_ACRES, P2O5: dose.p / HECTARE_IN_ACRES, K2O: dose.k / HECTARE_IN_ACRES };
  const f = fert.fertigation;
  const total = (k: "N" | "P2O5" | "K2O") => f ? f.periods.reduce((s, p) => s + p[k], 0) : 0;
  const share = (v: number, k: "N" | "P2O5" | "K2O") => total(k) > 0 ? Number((v / total(k) * perAcre[k]).toFixed(2)) : 0;
  return {
    ...fert, n_kg_ha: dose.n, p2o5_kg_ha: dose.p, k2o_kg_ha: dose.k,
    // The source's note belongs to its own reduced dose, not to this one.
    fertigation: f ? { ...f, note: null, periods: f.periods.map((p) => ({ ...p, N: share(p.N, "N"), P2O5: share(p.P2O5, "P2O5"), K2O: share(p.K2O, "K2O") })) } : f,
    gaps: [...fert.gaps, `fertilizer_dose_for_yield_goal:${g.targetTHa}_t_ha:${dose.n}:${dose.p}:${dose.k}`],
    provenance: { ...fert.provenance, source: `${g.row.source} | season schedule: ${fert.provenance.source ?? ""}` },
    note: `This dose is worked out from your soil report for a goal of ${tonnesPerAcre(g.targetTHa)} tonnes per acre.`,
  };
}

async function loadEquations(supabase: SupabaseClient, cropCode: string | null): Promise<YieldEquationRow[]> {
  if (!cropCode) return [];
  const { data, error } = await supabase.from("fertilizer_yield_target_equation").select("*")
    .eq("crop_code", norm(cropCode)).eq("review_status", "approved").eq("is_active", true);
  if (error) { console.warn("[yield-goal] equations not read:", error.message); return []; }
  const num = (v: unknown) => v == null ? null : Number(v);
  return ((data ?? []) as Array<Record<string, unknown>>).map((r) => {
    const out: Record<string, unknown> = { ...r, targets_t_ha: (Array.isArray(r.targets_t_ha) ? r.targets_t_ha : []).map(Number) };
    for (const k of Object.keys(r)) if (/^(n|p|k)_(target|soil|manure)$|^soil_._min$|^dose_fraction$/.test(k)) out[k] = num(r[k]);
    return out as unknown as YieldEquationRow;
  });
}

/** What the form may offer this field. Empty when nothing was printed for it. */
export async function yieldGoalOptions(supabase: SupabaseClient, f: FieldContext) {
  const rows = equationsForField(await loadEquations(supabase, f.cropCode), f);
  return rows.flatMap((r) => r.targets_t_ha.map((t) => ({ equation_id: r.id, target_t_ha: t, tonnes_per_acre: tonnesPerAcre(t) })))
    .sort((a, b) => a.target_t_ha - b.target_t_ha);
}

export async function resolveYieldGoal(supabase: SupabaseClient, raw: unknown, f: FieldContext): Promise<{ goal: YieldGoal | null; gap: string | null }> {
  if (!raw) return { goal: null, gap: null };
  const q = sanitizeYieldGoal(raw);
  const row = q ? equationsForField(await loadEquations(supabase, f.cropCode), f).find((r) => r.id === q.equationId && r.targets_t_ha.includes(q.targetTHa)) : null;
  return q && row ? { goal: { row, targetTHa: q.targetTHa, soil: { n: q.soilN, p: q.soilP, k: q.soilK } }, gap: null } : { goal: null, gap: "yield_goal_answer_not_usable" };
}
