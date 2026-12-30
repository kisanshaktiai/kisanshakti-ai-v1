// CHANGE LOG
// 2026-12-29 (second update) — from the card-by-card audit of an adsali sugarcane schedule, fixed for every crop:
//   (1) a rule written for another planting season of the crop is not placed (decision_rules.season_applicable), so a
//       card no longer carries the practice of two seasons; (2) work tied to calendar months gets one card for each
//       run of those months inside its stages (schedule_months); (3) a water card is cut by season of the year, each
//       with its own interval (irrigation_interval_seasons, generator/calendar-runs.ts); (4) where a rule gives the
//       last irrigation before harvest, "no irrigation in this window" is not printed for the whole harvest window;
//       (5) a spray, a trap or a release of natural enemies has its own card (generator/stage-work-plan.ts).
// 2026-12-29 — ONE UPDATE FOR EVERY CROP, from the audit of 25 crops:
//   (1) stages count on their real clock (withEffectiveClock), so tomato, onion and chilli are dated from
//       transplanting; (2) scouting cards name the crop's pests and diseases with the signs to look for, from the
//       pest and disease graph (generator/scouting-signs.ts); (3) a ratoon rule is not used on a planted crop, nor the
//       reverse; (4) only a rule that states the standard N-P-K dose gives way to the fertilizer programme: gypsum,
//       zinc, micronutrient and foliar rules are placed; (5) manure stands before planting in the field, not on the
//       nursery card, and the row and plant distances stand on the transplanting card; (6) every nursery crop has a
//       transplanting card; (7) work written as "days before harvest" (the last irrigation) follows the harvest day
//       and closes the irrigation window; (8) a fertilizer card states each dose once.
// 2026-12-28 — WATER ENGINE ON THE SCHEDULE, and faults found by reading the sugarcane schedule card by card:
//   irrigation cards carry litres for the field (generator/water-plan.ts calls the daily water engine's own
//   functions); rules are chosen by water system and by nearest authority (db/rule-schedule-settings.ts, typed
//   database settings); farmyard manure and drip fertigation come from the fertilizer recommendation row
//   (generator/fertilizer-extras.ts); "planting" no longer reads as "pre planting"; the planting-day dose sits on
//   the planting stage; a day in a fertilizer programme counts from transplanting for nursery-raised crops; seed and
//   setts are treated on planting day; no drainage or crop walk before planting; harvest cards keep their practice;
//   rule priority is read on its 1-10 scale. Nothing is specific to one crop.
// 2026-12-24 — REGIONAL IRRIGATION AUTHORITY (replay: wheat, Maharashtra, schedule 8b14bdc6). The
//   irrigation events came from the crop-wide guideline rows (national source, no region), while the
//   farmer's own state university rules for the same crop were only folded in as extra lines: the
//   plan showed waterings on day 0 and day 10 that the state package does not list, and a card dated
//   day 25 whose own line said "30 to 35 days". When the farmer's region has irrigation rules for
//   the crop (decision_rules.region_code = the land's region, category irrigation), those rules are
//   the irrigation events and the crop-wide EVENT rows are not placed. Withdrawal rows (stop
//   irrigation before harvest) are kept. A region without such rules is unchanged.
// 2026-12-24 — the sowing card is filed under the stage that holds day 0 (stageHoldingDayZero), not
//   under land preparation.
// 2026-09-07 — validator receives each stage's sowing-axis das_min so graph-declared pre-season stages
//   (negative das) are admitted from the SSOT rather than rejected (V3).
// 2026-09-05 — v1.6.0 fertilizer completeness (verified against live schedule 6d95e1a4: the basal
//   split — 50% N, 100% P2O5, 50% K2O — was silently skipped on direct-seeded rice because the
//   only fertilizer row is written for a transplanted context and anchors basal to the
//   'transplanting' event, which does not exist in the direct-seeded stage graph):
//   (1) the fertilizer row is chosen with the farmer's method/stage clock; a context mismatch is
//       recorded as fertilizer_context_mismatch:<context>.
//   (2) a split anchored to a stage that is a CLOCK ORIGIN of this crop (crop_stage_master
//       clock_reference/das_reference — e.g. the establishment event of another method) but is
//       absent from the selected graph is re-anchored to the selected graph's establishment stage
//       (the stage at day 0 of the schedule clock) and recorded as
//       fertilizer_split_stage_remapped_to_establishment:<token>-><stage>. Any other unresolved
//       split is still skipped with fertilizer_split_without_timing_skipped. No dose changes.
//   (3) nutrient tasks name the basis the DB row uses (N, P2O5, K2O) and carry equivalent
//       single-nutrient product quantities computed from master_products.nutrient_analysis
//       (dose ÷ percentage) — catalog arithmetic, not a recommendation of a product.
// 2026-09-01 — v1.5.1 farmer-semantic projection fix: irrigation guideline.notes is a
// generic stage note and is NOT safe to project into an irrigation card. Only
// irrigation-specific DB fields are farmer-facing; the raw note remains unprojected.
// 2026-08-29 — v1.5.0 "same task every day" fix: (1) irrigation guideline rows are RULES,
//   not calendars — one recurring task per stage window carrying `recurrence`
//   {interval_days, window_start, window_end, expected_events} instead of one dated clone
//   per interval (rice germination interval=1 emitted 10 identical daily rows, each
//   stamped with the whole-stage water total). interval 0 now emits a "stop irrigation"
//   withdrawal advisory instead of being dropped as invalid. (2) Scouting collapses the
//   same way — one weekly-recurring task per stage window (was 26 clones). (3) task_name
//   is a short LABEL (rule.action_text paragraphs moved to task_description only).
//   (4) Lifecycle operations (land prep, seed treatment, nursery, harvest, post-harvest)
//   are emitted from the stage graph — schedules previously just stopped at grain filling.
// 2026-08-28 — P2: the generated baseline is now self-validated (generator/validate-schedule.ts)

//   and the result carries `validation` — index.ts refuses to persist on any violation.
// 2026-08-28 — P0 forensic fixes (schedule 5673e87a audit): (1) field-action and scouting
//   rules are now applicability-gated by the land's region and the schedule's cultivation
//   methods (see agronomy-repo). (2) Irrigation guidelines are scoped to the SELECTED stage
//   graph by stage_master_id FK — no more nursery/transplanting expansion into DSR. (3)
//   Schedule duration/harvest now come from the variety's own VCA maturity window when
//   stated (PB1509 direct_seeded: 115–125 d) instead of the generic stage-graph das_max
//   (rice: 190 d); the graph overrun is a named gap. Version → 1.4.0 so schedules are
//   self-identifying.
// 2026-08-28 — P0 counter-audit fixes: (1) NUTRIENT_PRODUCT (N→UREA, P→SSP, K→MOP) removed —
//   an application-level agronomic mapping. Nutrient-task cost is now computed ONLY when the
//   DB itself supplies the product identity; until it does, cost stays null with an explicit
//   gap. (2) getSeedRate now receives the stage-clock method for declared-hierarchy VCA
//   fallback. (3) Fertilizer split parsing is strict: an explicit percent/pct key in (0,100]
//   divides by 100; a fraction key must already be in (0,1]; a bare 'share' or an
//   out-of-range value is AMBIGUOUS ⇒ null quantity + named gap, never a /100 heuristic.
// 2026-08-28 — P0-A: stage lookup now uses ResolvedInputs.stageClockMethod (canonical clock
//   from fn_effective_method's declared parent-walk) so child methods like rice
//   direct_seeded_dry clock against their declared canonical graph. Seed/fertilizer/VCA
//   lookups still use the farmer's selected method — this change touches phenology only.
// 2026-08-24 18:20 UTC — task content: scouting brief from condition_code/etl_threshold,
//   irrigation notes + critical moisture, sowing fallback detail, rule ETL/dose/source
//   instructions, precautions from rule contraindications. Empty content → named gap.
// 2026-08-24 17:47 UTC — P0: transplant clock (crop_stage_master.clock_reference='transplanting'
//   stages are days-after-transplant and are shifted onto the sowing axis via toDas /
//   transplantOffset; unresolvable offset → gap transplant_offset_unresolved + skip);
//   CONTEXT_SCHEDULE rules emit exactly ONE task (earliest matched stage); scouting rule_ids
//   capped at the top 12 by priority; deterministic final sort.
// 2026-08-24 17:05 UTC — BUG B/C: irrigation expansion de-duplicated to one task per DAS
//   (narrowest overlapping window wins; interval<=0 → "irrigation_interval_invalid";
//   overlaps reported once as "irrigation_windows_overlapping"), and stage_applicable tokens
//   now match namespaced stage_codes via stageMatchesToken (suffix / exact / growth_stage).
// 2026-08-23 07:20 UTC — Phase 2 taxonomy: emitted task_type values are canonical
//   ("sowing"/"nutrition"), field-action rule categories are canonicalised through the
//   DB table task_type_map (loaded once per generation, unmapped → "advisory" + gap
//   "task_type_unmapped"), and fertilizer splits without a nutrient are skipped with the
//   "fertilizer_split_nutrient_missing" gap instead of defaulting to NPK.
// 2026-08-23 06:20 UTC — FIX 1/2/3: field-action rules restricted to trigger_class=CONTEXT_SCHEDULE
//   (OBSERVATION rules are conditional, never dated tasks) + one weekly "Field scouting" task per
//   stage carrying OBSERVATION rules; costing keyed on a new structured `nutrient` field
//   (N→UREA, P→SSP, K→MOP) instead of task_name, compound splits reported as a gap;
//   sowing/planting task emitted unconditionally whenever stages exist.

// 2026-08-18 18:20 UTC — Phase A: every task now carries stage_uuid (crop_stage_master.id) alongside
//   stage_key; unresolvable stage labels stay null and add the "task_stage_unmappable" gap.
// 2026-08-18 15:45 UTC — hardened the fertilizer split loop: malformed splits skipped with a named gap,
//   dasFromSplit guarded, and splits with a non-computable dose are recorded instead of emitting null-dose tasks.
// 2026-08-17 14:02 UTC — Phase 2: created day-0 baseline generator. Builds the whole schedule
//   from database rows only. Any missing source is reported as a coverage gap — never invented.
// 2026-08-18 15:25 UTC — 546 fix: guarded the irrigation expansion loop (interval must be >=1,
//   valid DAS range, max 200 events per guideline row) — a 0-interval DB row looped forever
//   and exhausted the edge worker memory.

import { fieldDose, perAcreAmountsForField, seedTreatmentDose } from "./field-dose.ts";
import { establishmentDescription } from "./establishment-text.ts";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.57.2";
import type { ResolvedInputs } from "../db/resolve-inputs.ts";
import { validateBaseline } from "./validate-schedule.ts";
import { isConditionalNutrientRule, isTransplantClockWording, stagesUseTransplantClock, isBiologicalHarvestStage, biologicalHarvestStages } from "./agronomy-scientific-contract.ts";
import { resolveRuleTiming } from "./rule-timing.ts";
import { plantingCountLine, plantingLayoutLine, spacingRulesAnsweredByLayout } from "../db/planting-layout.ts";
import { getRuleScheduleSettings, rulesForSchedule } from "../db/rule-schedule-settings.ts";
import { isNurseryStage, purchaseCard, stagesOfOwnWork } from "./seedling-source.ts";
import { runsInMonths, seasonRuns } from "./calendar-runs.ts";
import { applyYieldGoal } from "../db/yield-goal.ts";
import { applyStageWater, dripPlan, seasonWater, waterForStage, type WaterPlanContext } from "./water-plan.ts";
import { fertigationTasks, manureTask } from "./fertilizer-extras.ts";
import { getScoutingGraph } from "../db/scouting-graph.ts";
import { scoutingLines, scoutingSignsForStage, type ScoutingSign } from "./scouting-signs.ts";
import {
  getStages,
  getSeedRate,
  getFertilizerPlan,
  regionalStageScope,
  getIrrigationGuidelines,
  getFieldActionRules,
  scopeRulesToUniversity,
  getDiagnosticCodes,
  getObservationRules,
  ruleFitsCropCycle,
  getVarietyDuration,
  getBannedChemicals,
  getLaborRate,
  getCropClockOrigins,
  getStraightFertilizerProducts,
  type Provenance,
  type StageRow,
} from "../db/agronomy-repo.ts";

export const GENERATOR_VERSION = "baseline-db-ssot@1.12.0-season-calendar";

/** Canonical task_type vocabulary — mirrors schedule_tasks_task_type_check. */
const CANONICAL_TASK_TYPES = new Set([
  "land_preparation", "seed_treatment", "nursery", "sowing", "gap_filling",
  "nutrition", "micronutrient", "irrigation", "weed_management", "intercultural",
  "pest_management", "disease_management", "growth_regulation", "monitoring",
  "harvest", "post_harvest", "residue_management", "planning", "advisory",
]);

/** Loads public.task_type_map once per generation. DB is the only taxonomy author. */
/** The stage that holds day 0; of several, the one that starts latest, then the one that ends first. */
export function stageHoldingDayZero<T>(rows: Array<{ stage: T; from: number | null; to: number | null }>): T | null {
  let best: { stage: T; from: number; to: number } | null = null;
  for (const r of rows) {
    if (r.from == null || r.from > 0 || (r.to != null && r.to < 0)) continue;
    // Of two stages that start on the same day, the one that ends first is the earlier stage
    // (sowing 0-7 before germination 0-9); a stage with no end is never preferred on a tie.
    const to = r.to ?? Number.POSITIVE_INFINITY;
    if (!best || r.from > best.from || (r.from === best.from && to < best.to)) best = { stage: r.stage, from: r.from, to };
  }
  return best?.stage ?? null;
}

/** Irrigation rules written for the farmer's own region (never the crop-wide ones). */
export function regionalIrrigationRules(rules: Array<{ rule_id: string; category: string | null; region_code?: string | null }>, regionCode: string | null): string[] {
  const region = String(regionCode ?? "").trim();
  if (!region) return [];
  return rules.filter((r) => String(r.category ?? "").toLowerCase() === "irrigation" && String(r.region_code ?? "").trim() === region).map((r) => r.rule_id);
}

async function loadTaskTypeMap(supabase: SupabaseClient): Promise<Map<string, string>> {
  const { data } = await supabase.from("task_type_map").select("raw_value, canonical").limit(2000);
  const map = new Map<string, string>();
  for (const r of (data || []) as Array<{ raw_value: string; canonical: string }>) {
    map.set(String(r.raw_value), String(r.canonical));
    map.set(String(r.raw_value).toLowerCase(), String(r.canonical));
  }
  return map;
}

function canonicaliseTaskType(
  map: Map<string, string>,
  ...candidates: Array<string | null | undefined>
): { taskType: string; unmapped: boolean } {
  for (const c of candidates) {
    const raw = (c ?? "").trim();
    if (!raw) continue;
    const hit = map.get(raw) ?? map.get(raw.toLowerCase());
    if (hit && CANONICAL_TASK_TYPES.has(hit)) return { taskType: hit, unmapped: false };
    if (CANONICAL_TASK_TYPES.has(raw.toLowerCase())) return { taskType: raw.toLowerCase(), unmapped: false };
  }
  return { taskType: "advisory", unmapped: true };
}

export interface BaselineTask {
  task_name: string;
  task_type: string;
  task_description: string;
  days_from_sowing: number;
  anchor_type: "DAS" | "DAT" | "STAGE" | "GDD";
  anchor_stage: string | null;
  gdd_target: number | null;
  stage_key: string | null;
  stage_uuid: string | null;
  stage_name: string | null;
  stage_order: number;
  priority: string;
  weather_dependent: boolean;
  nutrient: string | null;
  quantity: { value: number; unit: string } | null;
  /** Field water volume derived from depth x land area (1 mm over 1 m2 = 1 L). Pumps and drip
   *  lines are set in litres, so the farmer gets the volume as well as the agronomic depth. */
  water_volume?: { stage_total_liters: number; per_event_liters: number | null; per_event_liters_min?: number; per_event_liters_max?: number; events: number | null; basis: string; field_area_m2: number } | null;
  estimated_cost: number | null;
  rule_ids: string[];
  confidence: number | null;
  source_refs: Provenance[];
  instructions: string[];
  precautions: string[];
  /** Provenance / audit lines (ETL, dose, PHI, source, derivations). Never farmer text. */
  technical_details?: string[];
  resources?: Record<string, unknown>;

  /**
   * A repeating instruction (irrigation every N days inside a stage window, weekly
   * scouting). ONE task carries the recurrence; the calendar is never expanded into
   * one clone per occurrence — the daily reconciler decides the real events from
   * weather / soil state.
   */
  recurrence?: {
    interval_days: number;
    window_start: number;
    window_end: number;
    expected_events: number;
  } | null;
}

/** A card's own practice sentence, kept when the card is folded into another (2026-12-28: it was dropped on harvest cards). */
const practiceLine = (t: BaselineTask): string[] => t.resources?.stage_window_card === true || !String(t.task_description ?? "").trim() ? [] : [t.task_description];

/** A run of calendar months shorter than this inside a stage gives no card: the work needs at least one repeat turn. */
const MIN_CALENDAR_DAYS = 10;

/** Task names are labels, never prose. Long DB action_text belongs in the description. */
const MAX_TASK_NAME = 60;
function shortName(...candidates: Array<string | null | undefined>): string {
  for (const c of candidates) {
    const raw = String(c ?? "").trim().replace(/\s+/g, " ");
    if (!raw) continue;
    if (raw.length <= MAX_TASK_NAME) return raw;
    // Cut at the first sentence/clause boundary that fits, else hard-truncate.
    const cut = raw.slice(0, MAX_TASK_NAME);
    const boundary = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf(": "), cut.lastIndexOf(" — "), cut.lastIndexOf(", "));
    return (boundary > 20 ? cut.slice(0, boundary) : cut.trimEnd()) + "…";
  }
  return "";
}

/** Human label for a stage row ("tillering" → "tillering"), DB values only. */
const stageLabel = (s: { growth_stage?: string | null; stage_code?: string | null } | null): string =>
  String(s?.growth_stage ?? s?.stage_code ?? "").replace(/_/g, " ").trim();


export interface BaselineResult {
  tasks: BaselineTask[];
  validation?: { violations: string[]; warnings: string[] };
  gaps: string[];
  coverage: Record<string, boolean>;
  totals: {
    seed_kg: number | null;
    /** Which rung of the seed-rate ladder supplied seed_kg: verified / crop standard / estimate / none. */
    seed_rate_basis?: string;
    /** True only when seed_kg is a verified, variety-specific rate. */
    seed_rate_variety_tuned?: boolean;
    n_kg: number | null;
    p_kg: number | null;
    k_kg: number | null;
    water_mm: number | null;
    duration_days: number | null;
    estimated_cost: number | null;
  };
  provenance: Provenance[];
  generator_version: string;
  /** Rules left out on purpose (typed schedule settings); the evidence step must not add them back. */
  left_out_rule_ids?: string[];
  /** 2026-11-13 — the crop's biological stages on the schedule's days-after-sowing axis (null where a boundary cannot be placed). */
  stage_timeline?: Array<{ order: number; stage_key: string | null; stage_name: string | null; das_from: number | null; das_to: number | null }>;
}

// 2026-12-28: decision_rules.priority is 1 to 10 (database check constraint). It was compared with a
// 0-100 scale, so every rule card of every crop was marked "low".
export const priorityFromRule = (p: number | null): string =>
  p == null ? "medium" : p >= 9 ? "critical" : p >= 7 ? "high" : p >= 4 ? "medium" : "low";

function stageOrderOf(stages: StageRow[], stageCode: string | null): number {
  if (!stageCode) return 0;
  const idx = stages.findIndex(
    (s) => (s.stage_code || s.growth_stage || "").toLowerCase() === stageCode.toLowerCase(),
  );
  return idx >= 0 ? idx + 1 : 0;
}

/**
 * Transplant clock. Stages tagged clock_reference='transplanting' count days AFTER
 * transplanting, but the whole schedule is dated days-after-sowing. The offset is the
 * nursery duration: the measured sowing→transplant gap when both dates are known,
 * otherwise the largest das_max among the crop's nursery / transplanting stages.
 * Never invented — when neither source exists the caller reports a gap and skips.
 */
export function computeTransplantOffset(
  stages: StageRow[],
  sowingDate: string | null,
  transplantDate: string | null,
): number | null {
  if (sowingDate && transplantDate) {
    const d = Math.round(
      (new Date(transplantDate).getTime() - new Date(sowingDate).getTime()) / 86400000,
    );
    if (Number.isFinite(d) && d >= 0) return d;
  }
  let best: number | null = null;
  for (const s of stages) {
    const code = String(s.stage_code ?? "").toUpperCase();
    const growth = String(s.growth_stage ?? "").toUpperCase();
    const isNursery =
      code.endsWith("_NURSERY") || code.endsWith("_TRANSPLANTING") ||
      growth === "NURSERY" || growth === "TRANSPLANTING";
    if (isNursery && s.das_max != null && Number.isFinite(Number(s.das_max))) {
      const v = Number(s.das_max);
      if (best == null || v > best) best = v;
    }
  }
  return best;
}

const isTransplantClock = (stage: StageRow): boolean =>
  String(stage.clock_reference ?? "sowing").toLowerCase() === "transplanting";

/** Convert a stage-relative day onto the days-after-sowing axis. */
export function toDas(stage: StageRow, d: number | null, transplantOffset: number | null): number | null {
  if (d == null || !Number.isFinite(Number(d))) return null;
  if (!isTransplantClock(stage)) return Number(d);
  if (transplantOffset == null) return null;
  return Number(d) + transplantOffset;
}

/** Stages whose work IS putting the crop in the ground (canonical stage names, as in the quality gates). */
const isEstablishmentStage = (s: StageRow): boolean => /^(sowing|planting)$/i.test(String(s.growth_stage ?? "").trim());

/**
 * The stage a day belongs to. On a boundary day two stages hold the same day; the one that STARTS there is
 * the running one, not the one ending there (2026-12-28: the day-0 fertilizer dose was put under
 * pre-planting, a stage that ends on day 0). Same start: the planting stage, then the shorter one.
 */
export function stageForDas(stages: StageRow[], das: number, transplantOffset: number | null): StageRow | null {
  let best: { s: StageRow; from: number; to: number } | null = null;
  for (const s of stages) {
    const from = toDas(s, s.das_min, transplantOffset), to = toDas(s, s.das_max, transplantOffset);
    if (from == null || to == null || das < from || das > to) continue;
    const better = !best || from > best.from ||
      (from === best.from && (Number(isEstablishmentStage(s)) - Number(isEstablishmentStage(best.s)) || best.to - to) > 0);
    if (better) best = { s, from, to };
  }
  return best?.s ?? null;
}

/**
 * Stage tokens on decision_rules.stage_applicable are short labels ("booting"), while
 * crop_stage_master.stage_code is namespaced ("RICE_TP_BOOTING"). Match on suffix,
 * exact code, or growth_stage — all case-insensitive.
 */
function stageMatchesToken(stage: StageRow, token: string): boolean {
  const t = String(token ?? "").trim().toLowerCase();
  if (!t) return false;
  const code = (stage.stage_code || "").toLowerCase();
  const growth = (stage.growth_stage || "").toLowerCase();
  return code === t || growth === t || (!!code && code.endsWith(`_${t}`));
}

/**
 * The stages a rule names. A token that is itself a stage name of this graph means that stage only:
 * the suffix match alone also read "planting" as "pre planting" and "post planting", and "harvest" as
 * "post harvest" (2026-12-28: planting-day practice was printed 15 days before planting).
 */
export function stagesNamed(stages: StageRow[], tokens: string[]): StageRow[] {
  const hit = new Set<string>();
  for (const token of tokens) {
    const t = String(token ?? "").trim().toLowerCase();
    if (!t) continue;
    const exact = stages.filter((s) => (s.growth_stage || "").toLowerCase() === t || (s.stage_code || "").toLowerCase() === t);
    for (const s of exact.length ? exact : stages.filter((s) => stageMatchesToken(s, t))) hit.add(s.id);
  }
  return stages.filter((s) => hit.has(s.id));
}

/** Read a DAS anchor out of a DB split-schedule entry without assuming any agronomy. */
function dasFromSplit(
  split: Record<string, unknown>,
  stages: StageRow[],
  transplantOffset: number | null,
): { das: number | null; stage: StageRow | null } {
  if (!split || typeof split !== "object") return { das: null, stage: null };
  const dasKeys = ["das", "day", "days", "days_after_sowing", "dap", "das_start"];
  for (const k of dasKeys) {
    const v = split[k];
    if (v != null && !isNaN(Number(v))) {
      // A day in a fertilizer programme counts from the crop's establishment in the field. For a crop
      // raised in a nursery that is transplanting, not nursery sowing (2026-12-28: the planting dose of
      // sugarcane seedlings was dated on the day the nursery was sown).
      const das = Number(v) + (transplantOffset != null && stages.some(isTransplantClock) ? transplantOffset : 0);
      // 2026-12-29: the dose of the planting day goes down before the seedlings, so it stands on the transplanting stage.
      const atTransplanting = das === transplantOffset ? stages.find((s) => /^transplanting$/i.test(String(s.growth_stage ?? "")) && (toDas(s, s.das_min, transplantOffset) ?? Infinity) <= das && (toDas(s, s.das_max, transplantOffset) ?? -Infinity) >= das) : undefined;
      return { das, stage: atTransplanting ?? stageForDas(stages, das, transplantOffset) };
    }
  }
  const stageKeys = ["stage", "stage_code", "growth_stage", "timing"];
  for (const k of stageKeys) {
    const v = split[k];
    if (typeof v === "string") {
      const stage = stages.find(
        (s) =>
          (s.stage_code || "").toLowerCase() === v.toLowerCase() ||
          (s.growth_stage || "").toLowerCase() === v.toLowerCase(),
      );
      if (stage) return { das: toDas(stage, stage.das_min, transplantOffset), stage };
    }
  }
  return { das: null, stage: null };
}

/** decision_rules.application_method says the input is applied to the seed (seed_treatment, seed_treatment_slurry, …). */
export const isSeedApplied = (applicationMethod: unknown): boolean => /^(?:seed[_ ]?treatment|sett[_ ]?(?:dip|treatment))/i.test(String(applicationMethod ?? "").trim());

export async function generateBaseline(
  supabase: SupabaseClient,
  inputs: ResolvedInputs,
): Promise<BaselineResult> {
  const gaps: string[] = [...inputs.gaps];
  const coverage: Record<string, boolean> = {};
  const provenance: Provenance[] = [];
  let tasks: BaselineTask[] = [];

  if (!inputs.cropCode) {
    return {
      tasks: [],
      gaps: [...gaps, "cannot_generate_without_crop_code"],
      coverage: { stages: false, seed: false, fertilizer: false, irrigation: false, field_actions: false },
      totals: { seed_kg: null, n_kg: null, p_kg: null, k_kg: null, water_mm: null, duration_days: null, estimated_cost: null },
      provenance,
      generator_version: GENERATOR_VERSION,
    };
  }

  const areaAcres = inputs.landAreaAcres;
  const areaHa = inputs.landAreaHa;

  // ── Stages (phenology spine) ───────────────────────────────────────────────
  // P0-A: clock stages by the DB-resolved canonical method (declared-hierarchy walk).
  // Falls back to the farmer's method string only when resolution itself was skipped;
  // an unresolvable clock still hard-fails to zero stage rows — no phenology mixing.
  const graph = await getStages(
    supabase,
    inputs.cropCode,
    inputs.cropCycle,
    inputs.stageClockMethod ?? inputs.cultivationMethod,
    inputs.varietyId,
    regionalStageScope(inputs),
  );
  // 2026-12-30: seedlings bought from a nursery: the nursery's own work is not this farmer's work, so nothing is placed there.
  const boughtSeedlings = inputs.seedlingSource === "bought" && graph.some((s) => isTransplantClock(s));
  const stages = stagesOfOwnWork(graph, boughtSeedlings ? "bought" : null);
  if (boughtSeedlings) gaps.push("nursery_work_not_placed_seedlings_bought");
  coverage.stages = stages.length > 0;
  // 2026-12-20: the land's own regional stage calendar replaced crop-level windows.
  const regionalCalendar = stages.some((s) => s.regional_window_source);
  if (regionalCalendar) gaps.push(`stage_windows_from_regional_calendar:${inputs.regionCode}`);
  if (stages.some((s) => s.variety_window_source)) gaps.push("stage_windows_from_variety_phenology_profile");
  if (!stages.length) {
    gaps.push(inputs.cultivationMethod ? "crop_stage_master_no_rows_for_method" : "crop_stage_master_no_rows");
  }

  // Transplant clock: stages tagged clock_reference='transplanting' are days-after-transplant.
  const transplantOffset = computeTransplantOffset(graph, inputs.sowingDate, inputs.transplantDate);
  const needsTransplantOffset = stages.some((s) => isTransplantClock(s));
  if (needsTransplantOffset && transplantOffset == null) gaps.push("transplant_offset_unresolved");
  /** Days-after-sowing for a stage boundary, or null when it cannot be placed. */
  const das0 = (s: StageRow, d: number | null) => toDas(s, d, transplantOffset);

  const graphDurationDays =
    stages.reduce((max, s) => Math.max(max, das0(s, s.das_max) ?? 0), 0) || null;

  // Applicability context reused by every rule/guideline lookup below: the farmer's
  // method plus the declared stage-clock method (both DB-resolved, never guessed).
  const applicMethods = [
    ...new Set([inputs.cultivationMethod, inputs.stageClockMethod].filter(Boolean)),
  ] as string[];

  // Schedule duration: the variety's own stated maturity window (VCA, per method) beats
  // the generic stage-graph span — a 115–125 d basmati must not inherit rice's 190 d
  // graph tail as its harvest date. The overrun is recorded, never silently dropped.
  // 1 mm of depth over 1 m2 is exactly 1 litre, so field volume needs only the land area.
  const fieldAreaM2: number | null = inputs.landAreaAcres != null ? Number(inputs.landAreaAcres) * 4046.856 : (inputs.landAreaHa != null ? Number(inputs.landAreaHa) * 10000 : null);
  if (fieldAreaM2 == null) gaps.push("field_area_unknown_water_volume_unavailable");
  const varietyDuration = await getVarietyDuration(supabase, inputs.varietyId, applicMethods, transplantOffset);
  // A graph is a provisional phenology window, not a proven variety harvest date.
  let durationDays: number | null = null;
  if(varietyDuration?.issue) gaps.push(varietyDuration.issue);
  if (varietyDuration && varietyDuration.maxDays != null) {
    durationDays = varietyDuration.maxDays;
    provenance.push(varietyDuration.provenance);
    if (graphDurationDays != null && graphDurationDays > varietyDuration.maxDays) {
      gaps.push("stage_graph_exceeds_variety_duration");
    }
  }

  // ── Seed / planting task ───────────────────────────────────────────────────
  // The day-0 anchor operation is always emitted when a phenology spine exists.
  // A missing seed rate degrades the quantity to null (with a named gap) — it never
  // removes the operation itself.
  const seed = boughtSeedlings ? null : await getSeedRate(supabase, inputs.varietyId, inputs.cultivationMethod, inputs.stageClockMethod, inputs.cropCode, { regionCode: inputs.regionCode, universityCode: inputs.universityCode ?? null, sowingClass: inputs.sowingClass ?? null, waterRegime: inputs.waterRegime ?? null });
  // 2026-12-28: for a crop planted by count (setts, seedlings) the farmer's own row and plant gap give
  // the quantity. It is a count, so seed_kg stays empty.
  // 2026-12-29: raised in a nursery, the first card is the nursery: it gives the count, the transplanting card the distances.
  const nurseryRaised = needsTransplantOffset && transplantOffset != null && transplantOffset > 0;
  const plantCountLine = inputs.plantingLayout ? (nurseryRaised ? plantingCountLine : plantingLayoutLine)(inputs.plantingLayout) : null;
  coverage.seed = !!seed || !!plantCountLine || boughtSeedlings;
  // 2026-11-14 — a seed rate is never left blank. getSeedRate falls back from a verified variety rate
  // to the authored crop standard to an unverified variety estimate; the basis is carried so the card
  // and the review flags stay honest about which one the farmer is looking at.
  const seedBasis = seed?.basis ?? "none";
  if (boughtSeedlings) { /* no seed is bought or treated */ }
  else if (!seed && plantCountLine) gaps.push(`planting_count_from_layout:${inputs.plantingLayout?.chosen_from}`);
  else if (!seed) gaps.push("seed_rate_verified_source_required");
  else if (seed.basis === "crop_standard") gaps.push("seed_rate_from_crop_standard_not_variety_tuned");
  else if (seed.basis === "variety_unverified") gaps.push("seed_rate_from_unverified_variety_estimate");
  if (seed?.outsideCropBand) gaps.push("seed_rate_outside_crop_standard_band_review");
  let seedKg: number | null = null;
  if (!seed) {
    if (!plantCountLine && !boughtSeedlings) gaps.push("seed_rate_unavailable");
  } else {
    provenance.push(seed.provenance);
    if (areaAcres == null) {
      gaps.push("seed_quantity_not_computed_missing_area");
    } else {
      seedKg = Number((seed.kgPerAcre * areaAcres).toFixed(2));
    }
  }

  if (stages.length && !boughtSeedlings) {
    // 2026-12-24: the sowing card belongs to the stage that holds day 0 and starts latest. The old
    // pick was the first stage starting on or before day 0, which is land preparation (-180 to -15)
    // on any crop that has pre-sowing stages, so the gate reported "day 0 not in -180--15".
    const sowStage = stages.find((s) => isEstablishmentStage(s) && das0(s, s.das_min) === 0) || stageHoldingDayZero(stages.map((s) => ({ stage: s, from: das0(s, s.das_min), to: das0(s, s.das_max) }))) || stages[0] || null;
    // 2026-09-03: seed.rationale is a DERIVATION string ("150 plants/m2 x 18.0 g TGW,
    // corrected for 90% germination, 98% purity …") — audit evidence, not farmer text.
    // The farmer line is built from the same DB numbers in plain words.
    const sowTechnical: string[] = [];
    if (seed?.rationale) sowTechnical.push(`Derivation: ${seed.rationale}`);
    // The computed rate assumes the sowing method the DB row was written for (drill / line sown).
    // A farmer broadcasting by hand needs the broadcast rate from the SAME row, so the card says
    // which method the figure is for and gives the hand-sowing quantity when the DB supplies it.
    const seedBasisLine = seed?.basisCode === "FIELD_LINE_SOWN" ? "This seed quantity is for line sowing with a drill." : null;
    const bc = seed?.broadcastKgPerAcre;
    const broadcastLine = bc && areaAcres != null && (bc.min != null || bc.max != null)
      ? `If you broadcast the seed by hand instead, use ${[bc.min != null ? Number((bc.min * areaAcres).toFixed(2)) : null, bc.max != null ? Number((bc.max * areaAcres).toFixed(2)) : null].filter((x) => x != null).join(" to ")} kg for ${areaAcres} acre.`
      : null;
    if (seed && seed.basisCode && !broadcastLine) gaps.push(`seed_rate_broadcast_band_missing:${seed.basisCode}`);
    // 2026-11-13: the day-0 card names the crop, the variety the farmer selected and the growth
    // stage it belongs to (all database labels) instead of saying "the crop".
    const sowDescription = establishmentDescription({ cropLabel: inputs.cropLabel, cropCode: inputs.cropCode, varietyName: inputs.varietyName, stageLabel: sowStage && !isEstablishmentStage(sowStage) ? String(sowStage.growth_stage ?? "").replace(/_/g, " ") || null : null, seedKg, areaAcres, plantCountLine, regrowsFromStubble: String(inputs.cropCycle ?? "").trim().toLowerCase() === "ratoon" });
    const sowInstructions: string[] = [];
    // Say plainly which seed rate this is, so a standard or an estimate is never shown as if it were
    // a verified figure for the farmer's own variety. Names are DB labels; the composer translates.
    const cropWord = inputs.cropLabel || inputs.cropCode || "the crop";
    const varietyWord = inputs.varietyName || "this variety";
    if (seedBasis === "crop_standard") sowInstructions.push(`This is the standard seed rate for ${cropWord} (${inputs.cultivationMethod ?? "this method"}); it is a general recommendation, not yet tuned to the ${varietyWord} variety.`);
    else if (seedBasis === "variety_unverified") sowInstructions.push(`This seed rate for ${varietyWord} is a working estimate and is still being verified.`);
    if (seedBasisLine) sowInstructions.push(seedBasisLine);
    if (seedKg != null && plantCountLine) sowInstructions.push(plantCountLine);
    // 2026-12-24: with intercrops on the land, say which part these quantities are for.
    if ((inputs.intercropPercent ?? 0) > 0 && areaAcres != null && inputs.landTotalAreaAcres != null) {
      const others = (inputs.intercrops ?? []).map((x) => `${x.localizedCropName || x.cropName} ${x.areaPercent}%`).join(", ");
      sowInstructions.push(`All quantities in this schedule are for the ${Number(areaAcres.toFixed(2))} acres under ${cropWord}, out of the ${Number(Number(inputs.landTotalAreaAcres).toFixed(2))} acres of this land. The rest of the land is under: ${others}.`);
    }
    if (broadcastLine) sowInstructions.push(broadcastLine);
    if (!sowDescription) {
      if (sowStage?.growth_stage) sowInstructions.push(`Stage: ${sowStage.growth_stage}`);
      if (!sowInstructions.length) gaps.push("sowing_task_no_detail");
    }

    const sowProvenance: Provenance[] = seed
      ? [seed.provenance]
      : sowStage
        ? [{ table: "crop_stage_master", row_id: sowStage.id }]
        : [];
    tasks.push({
      task_name: "Sowing / planting",
      task_type: "sowing",
      task_description: sowDescription,
      days_from_sowing: 0,
      anchor_type: "DAS",
      anchor_stage: sowStage?.stage_code || sowStage?.growth_stage || null,
      gdd_target: sowStage?.gdd_min ?? null,
      stage_key: sowStage?.stage_code || null,
      stage_uuid: sowStage?.id || null,
      stage_name: sowStage?.growth_stage || null,
      stage_order: 1,
      priority: "critical",
      weather_dependent: true,
      nutrient: null,
      quantity: seedKg != null ? { value: seedKg, unit: "kg" } : null,
      estimated_cost: null,
      rule_ids: [],
      confidence: seed ? 0.9 : null,
      source_refs: sowProvenance,
      instructions: sowInstructions,
      precautions: [],
      technical_details: sowTechnical,
      ...(inputs.plantingLayout ? { resources: { planting_layout: inputs.plantingLayout } } : {}),
    });

  }


  // ── Fertilizer split tasks ─────────────────────────────────────────────────
  const seasonFert = await getFertilizerPlan(supabase, inputs.cropCode, inputs.regionCode, inputs.soilFertilityClass, [inputs.cultivationMethod, inputs.stageClockMethod].filter(Boolean) as string[], inputs.cropCycle ?? null, inputs.waterRegime ?? null, inputs.sowingClass ?? null, inputs.sowingSeason ?? null, inputs.varietyId ?? null, inputs.universityCode ?? null);
  // 2026-12-30: the farmer's own yield goal, with the dose of the university's soil-test equation for it.
  const fert = seasonFert && inputs.yieldGoal ? applyYieldGoal(seasonFert, inputs.yieldGoal) : seasonFert;
  coverage.fertilizer = !!fert && (fert.splits.length > 0 || (inputs.waterEngine?.irrigationType === "drip" && !!fert.fertigation));
  // Clock-origin names of this crop (DB) and the establishment stage of THIS graph: the stage at
  // day 0 of the schedule clock. Used only to re-anchor a split written against another method's
  // establishment event; every such re-anchor is recorded as a gap.
  const clockOrigins = fert ? new Set(await getCropClockOrigins(supabase, inputs.cropCode)) : new Set<string>();
  const graphClock = String(stages.find((s) => toDas(s, s.das_min, transplantOffset) === 0)?.clock_reference ?? "").toLowerCase();
  const establishmentStage = stages.find((s) => toDas(s, s.das_min, transplantOffset) === 0) ?? null;
  const straightProducts = fert ? await getStraightFertilizerProducts(supabase) : [];
  const policyKind = String(inputs.farmingPolicy ?? "").toLowerCase();
  const organicOnly = policyKind === "organic" || policyKind === "organic_only" || policyKind === "natural";
  let nKg: number | null = null, pKg: number | null = null, kKg: number | null = null;
  if (!fert) {
    gaps.push("fertilizer_recommendation_master_no_row");
  } else {
    provenance.push(fert.provenance);
    if (areaHa == null) {
      gaps.push("fertilizer_quantity_not_computed_missing_area");
    } else {
      nKg = fert.n_kg_ha != null ? Number((fert.n_kg_ha * areaHa).toFixed(2)) : null;
      pKg = fert.p2o5_kg_ha != null ? Number((fert.p2o5_kg_ha * areaHa).toFixed(2)) : null;
      kKg = fert.k2o_kg_ha != null ? Number((fert.k2o_kg_ha * areaHa).toFixed(2)) : null;
    }
    if (fert.gaps?.length) gaps.push(...fert.gaps);
    // 2026-12-28: bulk manure of the same recommendation row, and its drip schedule when the land is on drip.
    const manure = manureTask(fert, stages, das0, areaHa, areaAcres, nurseryRaised ? transplantOffset : 0);
    if (manure) tasks.push(manure);
    const drip = inputs.waterEngine?.irrigationType === "drip" ? fertigationTasks(fert, stages, stageForDas, transplantOffset != null && needsTransplantOffset ? transplantOffset : 0, transplantOffset, areaAcres) : null;
    if (drip) {
      tasks.push(...drip.tasks);
      ({ n: nKg, p: pKg, k: kKg } = drip.totals);
      fert.splits = [];
      gaps.push(`fertilizer_programme_through_drip:${drip.doses}_weekly_doses`);
    } else if (!fert.splits.length) gaps.push("fertilizer_split_schedule_missing");

    for (const split of fert.splits) {
      if (!split || typeof split !== "object" || Array.isArray(split)) {
        gaps.push("fertilizer_split_malformed");
        continue;
      }
      let das: number | null = null;
      let stage: StageRow | null = null;
      try {
        ({ das, stage } = dasFromSplit(split, stages, transplantOffset));
      } catch {
        gaps.push("fertilizer_split_malformed");
        continue;
      }
      if (das == null) {
        // Re-anchor ONLY when the split names a clock origin of this crop (e.g. the establishment
        // event of another cultivation method) that is absent from the selected graph.
        const token = String(split.stage ?? split.stage_code ?? split.growth_stage ?? split.timing ?? "").trim().toLowerCase();
        if (token && clockOrigins.has(token) && token !== graphClock && establishmentStage) {
          stage = establishmentStage;
          das = toDas(stage, stage.das_min, transplantOffset);
          gaps.push(`fertilizer_split_stage_remapped_to_establishment:${token}->${stage.stage_code || stage.growth_stage}`);
        }
      }
      if (das == null) {
        gaps.push("fertilizer_split_without_timing_skipped");
        continue;
      }
      // 2026-11-13: a split may state its own timing inside its stage (stage_offset_days, a
      // database value). Without it the dose is due on the stage's first day, as before.
      const splitOffset = Number(split.stage_offset_days);
      if (stage && split.stage_offset_days != null && Number.isFinite(splitOffset) && splitOffset >= 0) {
        const stageEnd = toDas(stage, stage.das_max, transplantOffset);
        if (stageEnd == null || das + splitOffset <= stageEnd) das += splitOffset;
        else gaps.push("fertilizer_split_offset_outside_stage_ignored");
      }
      // Strict split semantics — agronomic quantities never come from a heuristic.
      // percent/pct in (0,100] ⇒ /100; fraction in (0,1] used as-is; anything else
      // (a bare 'share', an out-of-range number) is ambiguous ⇒ null + named gap.
      let fraction: number | null = null;
      const pctRaw = split.percent ?? split.pct;
      const fracRaw = split.fraction;
      if (pctRaw != null && !isNaN(Number(pctRaw)) && Number(pctRaw) > 0 && Number(pctRaw) <= 100) {
        fraction = Number(pctRaw) / 100;
      } else if (fracRaw != null && !isNaN(Number(fracRaw)) && Number(fracRaw) > 0 && Number(fracRaw) <= 1) {
        fraction = Number(fracRaw);
      } else if (pctRaw != null || fracRaw != null || split.share != null) {
        gaps.push("fertilizer_split_semantics_ambiguous");
      }
      const nutrientSource = split.nutrient ?? split.name ?? null;
      if (nutrientSource == null || String(nutrientSource).trim() === "") {
        // No nutrient named by the DB row — never assume a compound blend.
        gaps.push("fertilizer_split_nutrient_missing");
        continue;
      }
      const nutrientRaw = String(nutrientSource).trim().toUpperCase();
      // Exact nutrient semantics — no prefix guessing, no compound approximation.
      const nutrient =
        nutrientRaw === "N"
          ? "N"
          : nutrientRaw === "P" || nutrientRaw === "P2O5"
            ? "P"
            : nutrientRaw === "K" || nutrientRaw === "K2O"
              ? "K"
              : nutrientRaw;
      const qtyBase = nutrient === "N" ? nKg : nutrient === "P" ? pKg : nutrient === "K" ? kKg : null;
      if (qtyBase == null) {
        // A compound/unknown nutrient split cannot be resolved to a single dose.
        gaps.push(
          nutrient === "N" || nutrient === "P" || nutrient === "K"
            ? "fertilizer_split_dose_not_computable"
            : "fertilizer_split_compound_dose_ambiguous",
        );
        continue;
      }
      const qty = fraction != null ? Number((qtyBase * fraction).toFixed(2)) : null;
      if (qty == null) {
        // Never emit a task with an unknown dose — record the gap and move on.
        gaps.push("fertilizer_split_dose_not_computable");
        continue;
      }

      // 2026-09-03: the card used to read "Fertilizer application (N)" with an EMPTY
      // description. Nutrient letters are spelled out and the farmer line is composed
      // from the SAME DB numbers already computed above (no new agronomy).
      // The DB row is on N / P2O5 / K2O basis; say so, and express the dose as equivalent
      // single-nutrient product quantities from the catalog (dose ÷ nutrient %).
      const basisKey = nutrient === "N" ? "N" : nutrient === "P" ? "P2O5" : nutrient === "K" ? "K2O" : nutrient;
      const nutrientLabel = nutrient === "N" ? "Nitrogen (N)" : nutrient === "P" ? "Phosphorus (P2O5 basis)" : nutrient === "K" ? "Potassium (K2O basis)" : nutrient;
      const splitNote = String(split.note ?? split.description ?? "").trim();
      const equivalents = straightProducts
        .filter((p) => p.nutrient === basisKey && (!organicOnly || p.organicCertified))
        .slice(0, 3)
        .map((p) => ({ product_id: p.id, product_name: p.name, nutrient: basisKey, percent: p.percent, product_kg: Number((qty / (p.percent / 100)).toFixed(2)) }));
      const equivalentLines = equivalents.map((e) => `Equivalent product quantity: ${e.product_kg} kg ${e.product_name}${e.product_name.includes(`${e.percent}% ${basisKey}`) ? "" : ` (${e.percent}% ${basisKey})`}`);
      if (!equivalents.length) gaps.push(`fertilizer_product_equivalent_unavailable:${basisKey}`);
      tasks.push({
        task_name: `Apply ${nutrientLabel} fertilizer`,
        task_type: "nutrition",
        task_description: splitNote || `Apply ${qty} kg of ${nutrientLabel} to this field.`,

        days_from_sowing: das,
        anchor_type: stage ? "STAGE" : "DAS",
        anchor_stage: stage?.stage_code || stage?.growth_stage || null,
        gdd_target: stage?.gdd_min ?? null,
        stage_key: stage?.stage_code || null,
        stage_uuid: stage?.id || null,
        stage_name: stage?.growth_stage || null,
        stage_order: stageOrderOf(stages, stage?.stage_code || null),
        priority: "high",
        weather_dependent: true,
        nutrient,
        quantity: { value: qty, unit: "kg" },
        estimated_cost: null,

        rule_ids: [],
        confidence: fert.provenance.confidence ?? null,
        source_refs: [fert.provenance, ...equivalents.map((e) => ({ table: "master_products", row_id: e.product_id, source: null } as Provenance))],
        // The dose is said once: in the description, or here when the database row brings its own description.
        instructions: [...(fert.note && split === fert.splits[0] ? [fert.note] : []), ...(splitNote ? [`Apply ${qty} kg ${nutrientLabel} on this field for this application.`] : []), ...equivalentLines],
        precautions: [],
        resources: { requirement_semantics: "BASELINE", nutrient_basis: basisKey, product_equivalents: equivalents, fertilizer_context: fert.cultivation_context, dose_basis: fert.basis },
      });
    }
  }

  // ── Irrigation plan (ONE recurring task per stage window) ──────────────────
  // v1.5.0: a guideline row is a RULE ("every 3 days through tillering, 60 mm for the
  // stage"), not a calendar. Expanding it into one dated task per interval produced the
  // "same task every day" defect (rice germination interval=1 → 10 identical daily rows)
  // and stamped the whole-stage water total on every one of them. The baseline now emits
  // one recurring task per window; the nightly reconciler turns it into real events from
  // weather / soil water state.
  // 2026-12-24: the field-action rules are read here (they were read just below) so the irrigation
  // section can see whether the farmer's region has its own irrigation rules.
  const ruleScope = await scopeRulesToUniversity(supabase, inputs.cropCode, inputs.universityCode, (await getFieldActionRules(supabase, inputs.cropCode, inputs.regionCode, applicMethods)).filter((r) => ruleFitsCropCycle(r.crop_cycle, inputs.cropCycle ?? null)));
  // 2026-12-28: typed schedule settings of the rules (irrigation method, what a state rule replaces, printed depth).
  const ruleSettings = await getRuleScheduleSettings(supabase, ruleScope.rows.map((r) => r.rule_id));
  const irrigationType = inputs.waterEngine?.irrigationType ?? null;
  const scheduled = rulesForSchedule(ruleScope.rows, ruleSettings, irrigationType, { season: inputs.sowingSeason ?? null, seasonNames: inputs.sowingSeasonNames ?? [], seedlingSource: inputs.seedlingSource ?? null });
  // The rule on choosing seedlings goes on the booking card, not on a nursery card.
  const purchaseRules = scheduled.rules.filter((r) => ruleSettings.get(r.rule_id)?.seedlingSource === "bought");
  // The farmer's own state first, then the rule's priority: the first practice leads a merged card.
  const ownRegion = (r: { region_code?: string | null }) => String(r.region_code ?? "").trim() !== "" && String(r.region_code).trim() === String(inputs.regionCode ?? "").trim() ? 1 : 0;
  const rules = scheduled.rules.filter((r) => !purchaseRules.includes(r)).sort((a, b) => ownRegion(b) - ownRegion(a) || Number(b.priority ?? 0) - Number(a.priority ?? 0) || a.rule_id.localeCompare(b.rule_id));
  gaps.push(...scheduled.gaps);
  for (const s of ruleScope.superseded) gaps.push(`rules_of_own_university_used:${inputs.universityCode}:${s.practice}:${s.count}_rules_of_other_universities_not_placed`);
  // Work dated from the harvest (the last irrigation) is no irrigation calendar of the region.
  const beforeHarvest = (id: string) => ruleSettings.get(id)?.daysBeforeHarvest ?? null;
  const irrigation = await getIrrigationGuidelines(supabase, inputs.cropCode, inputs.varietyId, stages.map((s) => s.id));
  const datedRules = rules.filter((r) => beforeHarvest(r.rule_id) == null);
  // The source's last irrigation (so many days before the cut) speaks for the end of the season.
  const hasLastIrrigationRule = rules.some((r) => beforeHarvest(r.rule_id) != null && String(r.category ?? "").toLowerCase() === "irrigation");
  const ownRegionIrrigation = regionalIrrigationRules(datedRules, inputs.regionCode);
  // 2026-12-29: a crop with no irrigation rule of the farmer's state and no irrigation row at all is watered by the
  // irrigation rules written for every state, so its cards carry litres too. Any other crop is unchanged.
  const regionalIrrigationRuleIds = ownRegionIrrigation.length || irrigation.length ? ownRegionIrrigation
    : datedRules.filter((r) => String(r.category ?? "").toLowerCase() === "irrigation" && !String(r.region_code ?? "").trim()).map((r) => r.rule_id);
  let supersededGuidelineRows = 0;
  coverage.irrigation = irrigation.length > 0 || regionalIrrigationRuleIds.length > 0;
  if (!irrigation.length && !regionalIrrigationRuleIds.length) gaps.push("crop_baseline_guidelines_v2_no_irrigation_rows");
  let waterMm = 0;
  /** One irrigation task per window start; overlapping rows keep the narrowest window. */
  const irrigationByStart = new Map<number, { task: BaselineTask; width: number }>();
  let irrigationOverlap = false;
  // ── The daily water engine for this field and season (2026-12-28) ──────────
  const water: WaterPlanContext | null = inputs.waterEngine && areaAcres != null && areaAcres > 0 ? {
    engine: inputs.waterEngine, areaAcres, totalDays: durationDays,
    plantingOffset: needsTransplantOffset ? transplantOffset ?? 0 : 0,
    todayDas: inputs.sowingDate ? Math.round((Date.parse(inputs.waterEngine.todayIso) - Date.parse(String(inputs.sowingDate).slice(0, 10))) / 86400000) : null,
    singleRowGapFt: inputs.plantingLayout && inputs.plantingLayout.pair_gap_ft == null ? Number(inputs.plantingLayout.row_gap_ft) : null,
  } : null;
  const waterSeason = water ? seasonWater(water) : null;
  if (inputs.waterEngine) gaps.push(...inputs.waterEngine.gaps);
  if (waterSeason && !waterSeason.references.length) gaps.push("water_engine_no_kc_for_crop_season");
  const onDrip = !!(water && waterSeason?.references.length && dripPlan(water));
  for (const g of irrigation) {
    if (boughtSeedlings && isNurseryStage({ growth_stage: g.growthStage })) continue;
    // A cadence of many days is a furrow or flood cadence; on drip the water engine sets the turns.
    if (onDrip && Number(g.intervalDays) >= 1) { gaps.push(`irrigation_row_for_surface_irrigation_not_used_on_drip:${g.growthStage}`); continue; }
    if (regionalIrrigationRuleIds.length && Number(g.intervalDays) >= 1) { supersededGuidelineRows++; continue; }
    if (g.waterMm != null) waterMm += g.waterMm;
    if (g.dasStart == null || g.dasEnd == null) continue;
    if (!Number.isFinite(g.dasStart) || !Number.isFinite(g.dasEnd) || g.dasEnd < g.dasStart) {
      gaps.push("irrigation_das_range_invalid_row_skipped");
      continue;
    }
    const rawStep = g.intervalDays == null ? null : Number(g.intervalDays);
    const step = rawStep != null && Number.isFinite(rawStep) ? rawStep : null;
    if (step == null) continue;
    provenance.push(g.provenance);

    const namedStage = stages.find(
      (s) => (s.growth_stage || "").toLowerCase() === String(g.growthStage ?? "").toLowerCase(),
    );
    // 2026-12-20: under a regional stage calendar, a guideline row written for a stage that
    // calendar leaves out belongs to another region's crop. It is not placed by its generic day.
    if (regionalCalendar && !namedStage && String(g.growthStage ?? "").trim()) {
      gaps.push(`irrigation_row_stage_not_in_regional_calendar:${g.growthStage}`);
      continue;
    }
    const stage = namedStage || stageForDas(stages, g.dasStart, transplantOffset);
    // 2026-11-13: a guideline row names its growth stage; its water belongs to THAT stage's window
    // on this crop's own calendar (variety-scaled stage graph). The row's generic DAS range is kept
    // only when the stage cannot be identified by name.
    const stageFrom = namedStage ? das0(namedStage, namedStage.das_min) : null;
    const stageTo = namedStage ? das0(namedStage, namedStage.das_max) : null;
    const anchored = stageFrom != null && stageTo != null && stageTo >= stageFrom;
    const dasStart = anchored ? stageFrom as number : g.dasStart;
    const dasEnd = anchored ? stageTo as number : g.dasEnd;
    if (anchored && (dasStart !== g.dasStart || dasEnd !== g.dasEnd)) gaps.push(`irrigation_window_aligned_to_stage:${g.growthStage}:${g.dasStart}-${g.dasEnd}->${dasStart}-${dasEnd}`);
    const label = stageLabel(stage) || String(g.growthStage ?? "").replace(/_/g, " ");
    const width = dasEnd - dasStart;
    const isNurseryWater = /nursery/i.test(String(stage?.growth_stage ?? g.growthStage ?? ""));
    if(isNurseryWater && g.waterMm != null) gaps.push("nursery_irrigation_volume_requires_nursery_area");

    const irrigationInstructions: string[] = [];
    // 2026-09-03: machine/provenance detail no longer sits in the farmer instruction
    // list — it is carried as technical_details and shown only under "details".
    const irrigationTechnical: string[] = [];
    if (g.criticalMoisturePercent != null) irrigationTechnical.push(`Critical soil moisture: ${g.criticalMoisturePercent}%`);
    if (g.provenance.source) irrigationTechnical.push(`Source: ${g.provenance.source}`);

    // interval 0 is NOT an invalid row: the DB says "no irrigation in this window"
    // (rice maturity/harvest = drain the field). Emit the withdrawal advisory instead
    // of dropping late-season water management entirely.
    // 2026-12-24: "no interval" is a withdrawal only when the row also says the crop needs no water
    // in that window (maturity, harvest). A row with no interval that itself states a water need
    // (a germination row: 15 mm) was turned into "do not irrigate, let the field drain" — the
    // opposite of what the row says. Such a row gives no irrigation timing, so no card is made
    // from it and the reason is recorded.
    if (step < 1 && g.waterMm != null && Number(g.waterMm) > 0) {
      gaps.push(`irrigation_row_without_interval_states_water_need:${g.growthStage}:${g.waterMm}mm_no_withdrawal_card`);
      continue;
    }
    const isWithdrawal = step < 1;
    // Before the crop is in the ground there is no irrigation to stop and no field to drain
    // (2026-12-28: "let the field drain" stood on the land preparation and pre-planting cards).
    if (isWithdrawal && dasEnd <= 0) { gaps.push(`irrigation_withdrawal_before_planting_not_placed:${g.growthStage}`); continue; }
    // 2026-12-29: a harvest window can be two months long; "no irrigation in this window" would dry a crop that waits for its cut.
    if (isWithdrawal && hasLastIrrigationRule) { gaps.push(`irrigation_withdrawal_row_replaced_by_last_irrigation_rule:${g.growthStage}`); continue; }
    if (isWithdrawal) {
      irrigationInstructions.unshift("No irrigation in this window — let the field drain.");
    } else {
      // 2026-11-13: the guideline gives a cadence and a STAGE total, not a dose per irrigation. The
      // card is a field-water decision: check at the cadence and irrigate when the field needs it.
      irrigationInstructions.unshift(
        `Check the field water about every ${step} day${step === 1 ? "" : "s"} from DAS ${dasStart} to ${dasEnd} and irrigate when the field needs water.`,
      );
      if (g.waterMm != null) irrigationInstructions.push(`Total water for this stage: ${g.waterMm} mm. This is a planning total for the whole stage, not the amount for one irrigation.`);
    }


    const expectedEvents = isWithdrawal ? 0 : Math.floor(width / step) + 1;
    const task: BaselineTask = {
      task_name: isWithdrawal
        ? shortName(label ? `Stop irrigation — ${label}` : "Stop irrigation")
        : shortName(label ? `Irrigation — ${label}` : "Irrigation"),
      task_type: isWithdrawal ? "advisory" : "irrigation",
      // Generic guideline notes can contain nutrition, nursery, seed-treatment or
      // other stage guidance. They are not an irrigation-specific field and must not
      // be shown under an irrigation action. The farmer sentence is the cadence line
      // built above, so the card is never blank.
      task_description: irrigationInstructions[0] ?? "",

      days_from_sowing: dasStart,
      anchor_type: stage ? "STAGE" : "DAS",
      anchor_stage: stage?.stage_code || g.growthStage || null,
      gdd_target: stage?.gdd_min ?? null,
      stage_key: stage?.stage_code || null,
      stage_uuid: stage?.id || null,
      stage_name: stage?.growth_stage || g.growthStage || null,
      stage_order: stageOrderOf(stages, stage?.stage_code || null),
      priority: stage?.is_moisture_critical ? "critical" : "high",
      weather_dependent: true,
      nutrient: null,
      // The DB value is the STAGE total, so it belongs on the stage-level task —
      // never repeated per event.
      // Depth is the agronomic figure; the farmer runs a pump or a drip line, so the field volume
      // is what he can act on. litres = depth(mm) x field area(m2) — exact, no efficiency assumed.
      // Stage totals are NOT per-event irrigation recommendations.
      // Event depth requires a validated soil-water model or explicit guideline.
      // Never convert a seasonal target into an actionable dose by equal splitting.
      quantity: !isWithdrawal && g.waterMm != null ? { value: g.waterMm, unit: "mm" } : null,
      estimated_cost: null,
      rule_ids: [],
      confidence: null,
      source_refs: [g.provenance],
      instructions: [...irrigationInstructions],
      precautions: [],
      technical_details: irrigationTechnical,
      water_volume: !isWithdrawal && !isNurseryWater && g.waterMm != null && fieldAreaM2 != null
        ? {
            stage_total_liters: Math.round(g.waterMm * fieldAreaM2),
            per_event_liters: null,
            events: expectedEvents,
            basis: "stage_total_depth_mm_x_field_area_m2_no_event_dose",
            field_area_m2: Math.round(fieldAreaM2),
          }
        : null,

      recurrence: isWithdrawal
        ? null
        : { interval_days: step, window_start: dasStart, window_end: dasEnd, expected_events: expectedEvents },
      resources: {
        requirement_semantics: isWithdrawal ? "BASELINE_WITHDRAWAL" : "BASELINE",
        // No verified depth per irrigation exists for this field: the card is a field-water check.
        ...(isWithdrawal ? {} : { irrigation_decision: { mode: "field_water_check", check_interval_days: step, per_event_depth_mm: null, per_event_basis: "not_verified_stage_total_only" } }),
        ...(g.notes ? { source_note_unprojected: true } : {}),
      },
    };

    const existing = irrigationByStart.get(dasStart);
    if (!existing) {
      irrigationByStart.set(dasStart, { task, width });
    } else {
      irrigationOverlap = true;
      if (width < existing.width) irrigationByStart.set(dasStart, { task, width });
    }
  }
  if (irrigationOverlap) gaps.push("irrigation_windows_overlapping");
  if (supersededGuidelineRows) gaps.push(`irrigation_events_from_regional_rules:${inputs.regionCode}:${regionalIrrigationRuleIds.length}_rules:${supersededGuidelineRows}_crop_wide_rows_not_placed`);
  for (const { task } of irrigationByStart.values()) tasks.push(task);


  // ── Field-action rules (scouting, protection, operations) ──────────────────
  const banned = await getBannedChemicals(supabase);
  const taskTypeMap = await loadTaskTypeMap(supabase);
  coverage.field_actions = rules.length > 0;
  if (!rules.length) gaps.push("decision_rules_no_field_actions");

  // ── Farming-policy selection (DB-driven, never inventive) ─────────────────
  // organic_only          → a synthetic-chemical rule is used ONLY through its
  //                         decision_rules.organic_alternative; with no alternative the
  //                         rule is suppressed and recorded as a gap.
  // organic_fertilizer    → chemical nutrition allowed; plant-protection rules prefer the
  //                         organic_alternative when the DB provides one.
  // fertilizer_pesticide  → no restriction (previous behaviour).
  const farmingPolicy = String(inputs.farmingPolicy ?? "").toLowerCase() || null;
  const PROTECTION_CATEGORIES = new Set(["pest", "disease", "weed", "ipm", "proactive_pest", "proactive_monitoring"]);
  const policyApplied: string[] = [];
  const policySuppressed: string[] = [];

  // 2026-11-13: diagnostic flags of the rules' conditions (observation catalog), and whether this
  // method's stage graph has a transplanting clock at all.
  const diagnosticCodes = await getDiagnosticCodes(supabase, rules.map((r) => String(r.condition_code ?? "")));
  const isDiagnosticCode = (code: string) => diagnosticCodes?.has(code) === true;
  const transplantClock = stagesUseTransplantClock(stages);
  /** Rules left out because their months never fall inside their stages; the evidence step must not add them back. */
  const outOfCalendar: string[] = [];
  const answeredSpacingRules = spacingRulesAnsweredByLayout(rules, inputs.plantingLayout);
  for (const rule of rules) {
    if (answeredSpacingRules.has(rule.rule_id)) {
      gaps.push(`spacing_rule_not_placed_farmer_layout_known:${rule.rule_id}`);
      continue;
    }
    if(isConditionalNutrientRule(rule,isDiagnosticCode)){
      gaps.push(`conditional_nutrient_requires_observation:${rule.rule_id}`);
      continue;
    }
    // A rule written on the transplanting clock cannot be dated in a method that has no
    // transplanting (direct-seeded crops): its day numbers would be read against the wrong event.
    if(!transplantClock&&isTransplantClockWording(rule.action_text)){
      gaps.push(`rule_wording_on_transplant_clock_not_applicable:${rule.rule_id}`);
      continue;
    }
    // 2026-11-12: ONE dose authority per schedule. With an approved fertilizer programme on the
    // calendar, a dose-bearing nutrition rule card would be a second application of the same
    // nutrient. Without a programme the expert-approved rule card is the nutrient guidance
    // (the old "no soil test => no nutrition rule" skip left such farmers with nothing).
    // A culture put on the seed or sett is a seed treatment filed under nutrition, not a second dose.
    if(coverage.fertilizer && String(rule.category??"").toLowerCase()==="nutrition" && rule.is_programme_dose===true && !isSeedApplied(rule.application_method)){
      gaps.push(`nutrition_rule_not_scheduled_fertilizer_programme_present:${rule.rule_id}`);
      continue;
    }
    const chem = String(rule.chemical_class ?? "").toLowerCase();
    if (chem && banned.has(chem)) {
      gaps.push(`rule_skipped_banned_chemical:${rule.rule_id}`);
      continue;
    }

    const organicAlt = String(rule.organic_alternative ?? "").trim() || null;
    const isProtection = PROTECTION_CATEGORIES.has(String(rule.category ?? "").toLowerCase());
    const isSynthetic = Boolean(chem) || Boolean(rule.dosage_per_acre);
    // No unreviewed plant-protection or material input recommendation may
    // become a scheduled farmer action. Lower-risk observation rules remain
    // available in the separate scouting/OBSERVATION path.
    if ((isProtection || isSynthetic) && rule.expert_approved !== true) {
      gaps.push(`rule_blocked_pending_expert_approval:${rule.rule_id}`);
      continue;
    }
    let policyActionText: string | null = null;

    if (farmingPolicy === "organic_only" && isSynthetic) {
      if (!organicAlt) {
        policySuppressed.push(rule.rule_id);
        gaps.push(`rule_suppressed_by_farming_policy:${rule.rule_id}`);
        continue;
      }
      policyActionText = organicAlt;
      policyApplied.push(rule.rule_id);
    } else if (farmingPolicy === "organic_fertilizer" && isProtection && isSynthetic && organicAlt) {
      policyActionText = organicAlt;
      policyApplied.push(rule.rule_id);
    }
    const stageList: string[] = Array.isArray(rule.stage_applicable)
      ? (rule.stage_applicable as string[])
      : rule.stage_applicable
        ? [String(rule.stage_applicable)]
        : [];
    // ONE task per rule. A rule whose stage token matches several stages (rice matched
    // both the transplanted and the DSR tillering rows) was emitted once per match —
    // the farmer saw N_TOP1 twice and would have applied double nitrogen.
    let matched = stagesNamed(stages, stageList)
      .map((s) => ({ stage: s, das: das0(s, s.das_min) }))
      .filter((m) => m.das != null)
      .sort((a, b) => (a.das as number) - (b.das as number) ||
        String(a.stage.stage_code ?? "").localeCompare(String(b.stage.stage_code ?? "")));
    if (!matched.length) continue;
    // Seed and setts are treated just before they are planted: of the stages the rule names, the one
    // that holds the planting day is used when the rule states no day of its own.
    if (isSeedApplied(rule.application_method) && rule.crop_age_days_min == null && rule.crop_age_days_max == null) {
      const atPlanting = matched.filter((m) => m.das === 0);
      if (atPlanting.length) matched = atPlanting;
    }

    {
      // 2026-11-12: event-relative rules are anchored, not dropped (generator/rule-timing.ts).
      const timing = resolveRuleTiming({
        ruleId: rule.rule_id, ageMin: rule.crop_age_days_min, ageMax: rule.crop_age_days_max,
        actionText: rule.action_text, transplantOffset,
        stages: matched.map((m) => ({ dasMin: m.das, dasMax: das0(m.stage, m.stage.das_max) })),
      });
      if (timing.gap) gaps.push(timing.gap);
      let stage = matched[timing.stageIndex].stage;
      let das = timing.das ?? matched[timing.stageIndex].das;
      // 2026-12-29: work tied to calendar months is placed on the first day of each run of those months.
      const months = ruleSettings.get(rule.rule_id)?.months ?? [];
      const calendarDays: Array<{ stage: StageRow; from: number; to: number }> = [];
      if (months.length) {
        const lo = rule.crop_age_days_min != null ? Number(rule.crop_age_days_min) : -Infinity, hi = rule.crop_age_days_max != null ? Number(rule.crop_age_days_max) : Infinity;
        const spans = matched.map((m) => ({ stage: m.stage, from: Math.max(m.das as number, lo), to: Math.min(das0(m.stage, m.stage.das_max) ?? (m.das as number), hi) })).filter((x) => x.to >= x.from);
        const days = [...new Set(spans.flatMap((x) => runsInMonths(inputs.sowingDate, x.from, x.to, months).flatMap((r) => Array.from({ length: r.to - r.from + 1 }, (_, i) => r.from + i))))].sort((a, b) => a - b);
        for (const d of days) { const last = calendarDays[calendarDays.length - 1]; if (last && d === last.to + 1) last.to = d; else calendarDays.push({ stage: spans.find((x) => d >= x.from && d <= x.to)!.stage, from: d, to: d }); }
        const usable = calendarDays.filter((r) => r.to - r.from + 1 >= MIN_CALENDAR_DAYS);
        calendarDays.splice(0, calendarDays.length, ...usable);
        if (!calendarDays.length) { gaps.push(`rule_months_outside_its_stages:${rule.rule_id}`); outOfCalendar.push(rule.rule_id); continue; }
        ({ stage } = calendarDays[0]); das = calendarDays[0].from;
      }
      // 2026-11-15: an input applied TO THE SEED (decision_rules.application_method seed_treatment…)
      // is a seed treatment whatever its category (a fungicide dressing filed under disease, a
      // biofertilizer filed under organic). It is done before sowing, not as field feeding or scouting.
      const ruleCategory = isSeedApplied(rule.application_method) ? "seed_treatment" : rule.category;
      const { taskType, unmapped } = canonicaliseTaskType(taskTypeMap, ruleCategory, rule.action_type);
      if (unmapped) gaps.push("task_type_unmapped");
      // 2026-09-03: ETL / dose / PHI / source are AUDIT detail — they used to be the
      // farmer instruction list. They now ride in technical_details.
      const ruleTechnical: string[] = [];
      if (rule.etl_threshold) ruleTechnical.push(`ETL: ${rule.etl_threshold}`);
      // Under an organic substitution the chemical dose is NOT the applied dose — never show it.
      if (rule.dosage_per_acre && !policyActionText) ruleTechnical.push(`Dose/acre: ${rule.dosage_per_acre}`);
      if (rule.phi_days != null) ruleTechnical.push(`PHI: ${rule.phi_days} days`);
      if (rule.scientific_source) ruleTechnical.push(`Source: ${rule.scientific_source}`);
      const ruleInstructions: string[] = [];
      // 2026-12-24: the rule's per-acre dose worked out for this field (never under an organic
      // substitution, where the chemical dose is not the applied dose).
      if (!policyActionText) {
        const forField = fieldDose(rule.dosage_per_acre, rule.water_volume_per_acre, areaAcres);
        // A seed-treatment dose is written per kg of seed: it is worked out for this field's seed.
        const forSeed = forField.line ? null : seedTreatmentDose(rule.dosage_per_acre, seedKg);
        if (forField.line) ruleInstructions.push(forField.line);
        else if (forSeed) ruleInstructions.push(forSeed);
        else if (forField.gap && !gaps.includes(forField.gap)) gaps.push(forField.gap);
      }
      // A per-acre amount written inside the rule's own sentence is worked out for the field too.
      if (!ruleInstructions.length) {
        const fromText = perAcreAmountsForField(policyActionText || rule.action_text, areaAcres);
        if (fromText) ruleInstructions.push(fromText);
      }
      const rulePrecautions: string[] = Array.isArray(rule.contraindications)
        ? (rule.contraindications as unknown[]).map((c) => String(c)).filter(Boolean)
        : [];
      const effectiveActionText = policyActionText || rule.action_text;
      if (!effectiveActionText && !ruleTechnical.length && !rulePrecautions.length) {
        gaps.push("rule_task_no_detail");
      }

      // v1.5.0: the name is a LABEL. Previously rule.action_text (a full advisory
      // paragraph) became the task_name, so cards showed prose as a title.
      const ruleLabel = String(ruleCategory ?? rule.action_type ?? taskType).replace(/_/g, " ").trim();
      const stageTag = stageLabel(stage);
      tasks.push({
        task_name:
          shortName(
            ruleLabel && stageTag ? `${ruleLabel} — ${stageTag}` : ruleLabel || stageTag,
            effectiveActionText,
            rule.rule_id,
          ) || rule.rule_id,

        task_type: taskType,
        task_description: effectiveActionText || "",
        days_from_sowing: das as number,
        anchor_type: "STAGE",
        anchor_stage: stage.stage_code || stage.growth_stage,
        gdd_target: stage.gdd_min ?? null,
        stage_key: stage.stage_code,
        stage_uuid: stage.id || null,
        stage_name: stage.growth_stage,
        stage_order: stageOrderOf(stages, stage.stage_code),
        priority: taskType === "irrigation" ? (stage.is_moisture_critical ? "critical" : "high") : priorityFromRule(rule.priority),
        weather_dependent: true,
        nutrient: null,
        quantity: null,
        estimated_cost: null,
        rule_ids: [rule.rule_id],
        confidence: null,
        source_refs: [{
          table: "decision_rules",
          row_id: rule.rule_id,
          source: rule.scientific_source ?? null,
          ...(policyActionText ? { field: "organic_alternative", farming_policy: farmingPolicy } : {}),
        }],
        instructions: ruleInstructions,
        precautions: rulePrecautions,
        technical_details: ruleTechnical,
        resources: { timing_basis: timing.basis, timing_window_das: [das as number, timing.dasEnd ?? das0(stage, stage.das_max)], ...(timing.gap ? { timing_review: timing.gap.split(":")[0] } : {}),
          ...(beforeHarvest(rule.rule_id) != null ? { days_before_harvest: beforeHarvest(rule.rule_id) } : {}),
          ...(calendarDays.length ? { calendar_dated: true, window: { from_das: calendarDays[0].from, to_das: calendarDays[0].to, clock: "sowing", timing_source: "decision_rules.schedule_months", rule_id: rule.rule_id } } : {}),
          // DB order of operations within the day (stage-work-plan.ts orders folded steps by it).
          ...(Array.isArray(rule.sequence_after) && rule.sequence_after.length ? { sequence_after: rule.sequence_after.map(String) } : {}) },

      });
      // The same work again when its months come round a second time in a long crop.
      const firstCard = tasks[tasks.length - 1];
      for (const run of calendarDays.slice(1)) tasks.push({
        ...structuredClone(firstCard), days_from_sowing: run.from,
        task_name: shortName(ruleLabel ? `${ruleLabel} — ${stageLabel(run.stage)}` : stageLabel(run.stage), effectiveActionText, rule.rule_id) || rule.rule_id,
        anchor_stage: run.stage.stage_code || run.stage.growth_stage, gdd_target: run.stage.gdd_min ?? null, stage_key: run.stage.stage_code, stage_uuid: run.stage.id || null, stage_name: run.stage.growth_stage, stage_order: stageOrderOf(stages, run.stage.stage_code),
        resources: { ...(firstCard.resources ?? {}), window: { ...((firstCard.resources?.window as Record<string, unknown>) ?? {}), from_das: run.from, to_das: run.to } },
      });
    }
  }

  // ── Recurring scouting (derived from conditional OBSERVATION rules) ────────
  // OBSERVATION rules are conditional knowledge and are never materialised as dated
  // tasks. Instead, a stage that carries at least one active protection OBSERVATION rule
  // gets one weekly field-scouting task inside its DAS window.
  const MAX_SCOUT_RULE_IDS = 12;
  /** Top rule ids by priority, deterministically ordered. */
  const topRuleIds = (refs: Array<{ id: string; p: number | null }>): string[] =>
    [...new Map(refs.map((r) => [r.id, r])).values()]
      .sort((a, b) => (b.p ?? -1) - (a.p ?? -1) || a.id.localeCompare(b.id))
      .slice(0, MAX_SCOUT_RULE_IDS)
      .map((r) => r.id);

  const observationRules = (await scopeRulesToUniversity(supabase, inputs.cropCode, inputs.universityCode, (await getObservationRules(supabase, inputs.cropCode, inputs.regionCode, applicMethods)).filter((r) => ruleFitsCropCycle(r.crop_cycle, inputs.cropCycle ?? null)))).rows;
  coverage.monitoring = false;
  if (observationRules.length) {
    const ruleById = new Map(observationRules.map((r) => [r.rule_id, r]));
    // 2026-09-03: scouting briefs showed raw condition codes ("tungro yellow stunt").
    // observation_translations is the DB authority for the farmer-readable label —
    // in the farmer's own language, with English as the only fallback. Nothing invented:
    // an unmapped code keeps its own text and is reported as a gap.
    const lang = String((inputs as { language?: string }).language || "en").trim().toLowerCase();
    const condCodes = [...new Set(
      observationRules.map((r) => String(r.condition_code ?? "").trim()).filter(Boolean),
    )];
    const labelByCode = new Map<string, string>();
    const notASymptom = new Set<string>();
    if (condCodes.length) {
      const { data: trs } = await supabase
        .from("observation_translations")
        .select("observation_code, language_code, display_text")
        .in("observation_code", condCodes)
        .in("language_code", [lang, "en"]);
      for (const row of (trs || []) as Array<Record<string, unknown>>) {
        const code = String(row.observation_code);
        const isLang = String(row.language_code).toLowerCase() === lang;
        const text = String(row.display_text ?? "").trim();
        if (!text) continue;
        if (isLang || !labelByCode.has(code)) labelByCode.set(code, text);
      }
      // 2026-11-13: only a diagnostic, farmer-visible symptom is something to "inspect for". Generic
      // buckets (observation_master.is_diagnostic = false) were printed as if they were symptoms.
      const { data: flags, error: flagsError } = await supabase.from("observation_master").select("observation_code, is_diagnostic, is_farmer_observable").in("observation_code", condCodes);
      if (!flagsError) for (const row of (flags || []) as Array<Record<string, unknown>>) {
        if (row.is_diagnostic !== true || row.is_farmer_observable === false) notASymptom.add(String(row.observation_code));
      }
      const unmapped = condCodes.filter((c) => !labelByCode.has(c));
      if (unmapped.length) gaps.push(`observation_label_missing:${unmapped.length}`);
    }
    /** Farmer-facing scouting brief built strictly from DB rule fields. */
    const scoutBrief = (ids: string[], matchedCount: number) => {
      const conditions: string[] = [];
      const technical: string[] = [];
      for (const id of ids) {
        const r = ruleById.get(id);
        if (!r) continue;
        const cc = String(r.condition_code ?? "").trim();
        if (cc && !notASymptom.has(cc)) {
          const label = labelByCode.get(cc) || cc.replace(/_/g, " ");
          if (!conditions.includes(label)) conditions.push(label);
          const etl = String(r.etl_threshold ?? "").trim();
          if (etl && technical.length < 6) technical.push(`ETL: ${label} — ${etl}`);
        }
      }
      return {
        description: conditions.length ? `Inspect for: ${conditions.slice(0, 8).join(", ")}` : "",
        technical,
        resources: { scouting_targets: matchedCount },
      };
    };

    const byStage = new Map<string, { stage: StageRow; refs: Array<{ id: string; p: number | null }>; priority: number | null }>();
    for (const r of observationRules) {
      const stageList: string[] = Array.isArray(r.stage_applicable)
        ? (r.stage_applicable as string[])
        : r.stage_applicable
          ? [String(r.stage_applicable)]
          : [];
      const matched = stagesNamed(stages, stageList);
      for (const stage of matched) {
        const entry = byStage.get(stage.id) || { stage, refs: [], priority: null };
        const p = r.priority != null ? Number(r.priority) : null;
        entry.refs.push({ id: r.rule_id, p });
        if (p != null && (entry.priority == null || p > entry.priority)) entry.priority = p;
        byStage.set(stage.id, entry);
      }
    }
    // 2026-12-29 — what to look for comes from the pest and disease graph (db/scouting-graph.ts).
    const graph = await getScoutingGraph(supabase, inputs.cropCode, lang);
    if (!graph) gaps.push("scouting_graph_read_failed");
    const signsAt = (stage: StageRow): ScoutingSign[] => {
      const ageFrom = das0(stage, stage.das_min), ageTo = das0(stage, stage.das_max);
      if (!graph?.problems.length || ageFrom == null || ageTo == null) return [];
      return scoutingSignsForStage(graph, ruleById, { growthStage: stage.growth_stage, stageCode: stage.stage_code, ageFrom, ageTo, transplantOffset, ruleIds: new Set((byStage.get(stage.id)?.refs ?? []).map((r) => r.id)) },
        { regionCode: inputs.regionCode, methods: applicMethods, cropCycle: inputs.cropCycle ?? null });
    };
    const signsByStage = new Map<string, ScoutingSign[]>();
    for (const stage of stages) {
      const signs = signsAt(stage);
      if (!signs.length) continue;
      signsByStage.set(stage.id, signs);
      // A stage the rules do not name, but the problem's own record does, has a field walk too.
      if (!byStage.has(stage.id) && isTransplantClock(stage) === needsTransplantOffset) byStage.set(stage.id, { stage, refs: signs.flatMap((s) => s.rule_ids.map((id) => ({ id, p: ruleById.get(id)?.priority ?? null }))), priority: null });
    }
    const WEEK = 7;
    const cutStages = biologicalHarvestStages(stages);
    const firstCut = cutStages.length === 1 ? das0(cutStages[0], cutStages[0].das_min) : null;
    // v1.5.0: ONE recurring scouting task per stage window (was one clone per week —
    // 26 identical "Field scouting" cards on a single rice schedule). Overlapping
    // stage windows merge on the window start, keeping the narrowest window.
    type ScoutCard = { task: BaselineTask; width: number; refs: Array<{ id: string; p: number | null }> };
    const scoutCandidates = new Map<number, ScoutCard[]>(); const scoutByStart = new Map<number, ScoutCard>();
    for (const { stage, refs, priority } of byStage.values()) {
      const start = das0(stage, stage.das_min);
      const end = das0(stage, stage.das_max);
      if (start == null || end == null || !Number.isFinite(start) || !Number.isFinite(end) || end < start) {
        gaps.push("monitoring_stage_das_range_missing");
        continue;
      }
      // No crop stands in the field before planting, so there is no weekly crop walk (it printed "-15 to 0 days").
      if (end <= 0) { gaps.push(`scouting_before_planting_not_placed:${stage.stage_code || stage.growth_stage}`); continue; }
      // A crop cut once is not walked after its harvest has begun; a crop picked many times still is.
      if (firstCut != null && start >= firstCut) { gaps.push(`scouting_after_harvest_not_placed:${stage.stage_code || stage.growth_stage}`); continue; }
      const width = end - start;
      const label = stageLabel(stage);
      const task: BaselineTask = {
        task_name: shortName(label ? `Scouting — ${label}` : "Field scouting"),
        task_type: "monitoring",
        task_description: "",
        days_from_sowing: start,
        anchor_type: "STAGE",
        anchor_stage: stage.stage_code || stage.growth_stage,
        gdd_target: stage.gdd_min ?? null,
        stage_key: stage.stage_code,
        stage_uuid: stage.id || null,
        stage_name: stage.growth_stage,
        stage_order: stageOrderOf(stages, stage.stage_code),
        // A weekly walk is routine work, whatever the rank of the problem it looks for.
        priority: "medium",
        weather_dependent: false,
        nutrient: null,
        quantity: null,
        estimated_cost: null,
        rule_ids: topRuleIds(refs),
        confidence: null,
        source_refs: [{ table: "decision_rules" }],
        instructions: [`Walk the field once a week from DAS ${start} to ${end}.`],
        precautions: [],
        recurrence: {
          interval_days: WEEK,
          window_start: start,
          window_end: end,
          expected_events: Math.floor(width / WEEK) + 1,
        },
      };
      const sameDay = scoutCandidates.get(start) ?? [];
      sameDay.push({ task, width, refs: [...refs] });
      scoutCandidates.set(start, sameDay);
      coverage.monitoring = true;
    }
    // 2026-12-29: several stages can start on one day (planting 0-5, first weeks 0-15, germination 0-59). One card stands
    // for that day: a stage that can say what to look for, and the shortest one that reaches the next walk. The shortest of
    // all used to win, so the crop was not walked between its end and the next stage.
    const speaks = (c: ScoutCard) => signsByStage.has(c.task.stage_uuid ?? "");
    const walkStarts = [...scoutCandidates].filter(([, list]) => !signsByStage.size || list.some(speaks)).map(([day]) => day);
    for (const [start, list] of scoutCandidates) {
      const pool = (list.some(speaks) ? list.filter(speaks) : [...list]).sort((x, y) => x.width - y.width);
      const next = Math.min(...walkStarts.filter((day) => day > start));
      const card = pool.find((c) => start + c.width >= next - 1) ?? pool[pool.length - 1];
      const refs = list.flatMap((c) => c.refs);
      card.task.rule_ids = topRuleIds(refs);
      scoutByStart.set(start, { ...card, refs });
    }
    const anySigns = [...scoutByStart.values()].some((e) => (signsByStage.get(e.task.stage_uuid ?? "") ?? []).length > 0);
    for (const entry of scoutByStart.values()) {
      const signs = signsByStage.get(entry.task.stage_uuid ?? "") ?? [];
      if (signs.length) {
        entry.task.task_description = entry.task.instructions[0] ?? "";
        entry.task.instructions = scoutingLines(signs);
        entry.task.rule_ids = [...new Set([...signs.flatMap((s) => s.rule_ids.slice(0, 2)), ...entry.task.rule_ids])].slice(0, MAX_SCOUT_RULE_IDS);
        entry.task.resources = { scouting_targets: entry.refs.length, scouting_signs: signs };
        tasks.push(entry.task);
        continue;
      }
      // A walk card that cannot say what to look for is left out when other stages can say it.
      if (anySigns) { gaps.push(`scouting_card_without_signs_not_placed:${entry.task.stage_key ?? entry.task.anchor_stage}`); continue; }
      const brief = scoutBrief(entry.task.rule_ids, entry.refs.length);
      entry.task.task_description = brief.description || entry.task.instructions[0] || "";
      entry.task.technical_details = [...(entry.task.technical_details ?? []), ...brief.technical];
      entry.task.resources = brief.resources;
      if (!brief.description && !brief.technical.length) gaps.push("scouting_brief_empty");

      tasks.push(entry.task);
    }
  }

  // ── Lifecycle anchor operations (land prep, seed treatment, harvest, post-harvest) ──
  // v1.5.0: the stage graph carries these phases (rice: RICE_HARVEST 140–160,
  // RICE_POST_HARVEST 160–190) but the baseline never emitted an operation for them,
  // so a farmer's plan simply ended after grain filling. One task per lifecycle stage
  // present in the graph — the stage row itself is the only source.
  const LIFECYCLE_STAGES: Array<{ match: RegExp; taskType: string; label: string; priority: string }> = [
    { match: /land[_ ]?prep/i, taskType: "land_preparation", label: "Land preparation", priority: "high" },
    { match: /seed[_ ]?treat/i, taskType: "seed_treatment", label: "Seed treatment", priority: "high" },
    { match: /^nursery$/i, taskType: "nursery", label: "Nursery management", priority: "high" },
    // 2026-12-29: tomato, onion, chilli and brinjal had no card for moving the seedlings to the field.
    { match: /^(transplanting|transplant_establishment)$/i, taskType: "sowing", label: "Transplanting", priority: "critical" },
    { match: /^(harvest|harvest_maturity|maturation_harvest|first_picking|successive_harvest)$/i, taskType: "harvest", label: "Harvest readiness / picking", priority: "critical" },
    { match: /post[_ ]?harvest/i, taskType: "post_harvest", label: "Post-harvest handling", priority: "medium" },
  ];
  const emittedLifecycle = new Set<string>();
  for (const stage of stages) {
    const key = `${stage.growth_stage ?? ""}|${stage.stage_code ?? ""}`;
    // Where the graph has both, the card stands on "transplanting", not on the establishment stage after it.
    if (/^transplant_establishment$/i.test(String(stage.growth_stage ?? "")) && stages.some((s) => /^transplanting$/i.test(String(s.growth_stage ?? "")))) continue;
    const spec = LIFECYCLE_STAGES.find((l) => l.match.test(String(stage.growth_stage ?? "")) || l.match.test(String(stage.stage_code ?? "")));
    if (!spec || emittedLifecycle.has(spec.taskType)) continue;
    const das = das0(stage, stage.das_min);
    if (das == null || !Number.isFinite(das)) continue;
    // A transplanting rule already gives the farmer this card.
    if (spec.taskType === "sowing" && (!nurseryRaised || tasks.some((t) => t.task_type === "sowing" && t.stage_uuid === stage.id))) { emittedLifecycle.add(spec.taskType); continue; }
    // Never plan an operation past the variety's own maturity window.
    if (durationDays != null && das > durationDays + 30) continue;
    emittedLifecycle.add(spec.taskType);
    void key;
    const end = das0(stage, stage.das_max);
    const lifecycleWindow = end != null && Number.isFinite(end)
      ? `Window: DAS ${das} to ${end} (${stageLabel(stage)}).`
      : null;
    tasks.push({
      task_name: spec.label,
      task_type: spec.taskType,
      task_description: spec.taskType === "sowing" ? "Move the seedlings from the nursery to the field and plant them." : lifecycleWindow ?? "",

      days_from_sowing: das,
      anchor_type: "STAGE",
      anchor_stage: stage.stage_code || stage.growth_stage,
      gdd_target: stage.gdd_min ?? null,
      stage_key: stage.stage_code,
      stage_uuid: stage.id || null,
      stage_name: stage.growth_stage,
      stage_order: stageOrderOf(stages, stage.stage_code),
      priority: spec.priority,
      weather_dependent: true,
      nutrient: null,
      quantity: null,
      estimated_cost: null,
      rule_ids: [],
      confidence: null,
      source_refs: [{ table: "crop_stage_master", row_id: stage.id }],
      instructions:
        spec.taskType === "sowing" ? [] : end != null && Number.isFinite(end)
          ? [`Window: DAS ${das} to ${end} (${stageLabel(stage)}).`]
          : [],
      precautions: [],
      // The stage row authorizes the operation and its window only; the practice text comes from
      // the stage's rule cards, which stage-work-plan.ts folds into this card.
      resources: { stage_window_card: true },
    });
  }





  // The farmer's own row and plant distances stand on the card of the day the crop goes into the field.
  if (nurseryRaised && inputs.plantingLayout) {
    const line = plantingLayoutLine(inputs.plantingLayout);
    const card = tasks.find((t) => t.task_type === "sowing" && t.days_from_sowing > 0);
    if (line && card) { card.instructions = [...card.instructions, line]; card.resources = { ...(card.resources ?? {}), planting_layout: inputs.plantingLayout }; }
  }

  // ── Bought seedlings (2026-12-30): the planting card is the first card of the crop ──
  if (boughtSeedlings) {
    const plantingCard = tasks.find((t) => t.task_type === "sowing");
    if (plantingCard) {
      plantingCard.resources = { ...(plantingCard.resources ?? {}), seedling_source: "bought" };
      if ((inputs.intercropPercent ?? 0) > 0 && areaAcres != null && inputs.landTotalAreaAcres != null) {
        const others = (inputs.intercrops ?? []).map((x) => `${x.localizedCropName || x.cropName} ${x.areaPercent}%`).join(", ");
        plantingCard.instructions = [...plantingCard.instructions, `All quantities in this schedule are for the ${Number(areaAcres.toFixed(2))} acres under ${inputs.cropLabel || inputs.cropCode || "the crop"}, out of the ${Number(Number(inputs.landTotalAreaAcres).toFixed(2))} acres of this land. The rest of the land is under: ${others}.`];
      }
    }
  }

  // ── Water of the field on every irrigation card (2026-12-28) ───────────────
  if (water && waterSeason) {
    const windowOf = (t: BaselineTask): [number, number] => {
      const st = t.stage_uuid ? stages.find((x) => x.id === t.stage_uuid) : null;
      return [t.recurrence?.window_start ?? t.days_from_sowing, t.recurrence?.window_end ?? (st ? das0(st, st.das_max) : null) ?? t.days_from_sowing];
    };
    const harvestStages = stages.filter((s) => isBiologicalHarvestStage(s.growth_stage)).map((s) => das0(s, s.das_min)).filter((d): d is number => d != null);
    const firstHarvest = harvestStages.length ? Math.min(...harvestStages) : null;
    const inField = water.plantingOffset;
    const own = tasks.filter((t) => t.task_type === "irrigation");
    if (waterSeason.references.length && (onDrip || (!own.length && water.engine.irrigated !== false && water.engine.irrigationType))) {
      // One card per crop stage in the field; a stage that lies inside a longer one adds no card.
      const inCrop = stages.map((s) => ({ s, from: das0(s, s.das_min), to: das0(s, s.das_max) }))
        .filter((x): x is { s: StageRow; from: number; to: number } => x.from != null && x.to != null && x.from >= inField && (firstHarvest == null || x.from < firstHarvest)
          // 2026-12-29: a crop that is ripening is not watered.
          && !/maturity$/i.test(String(x.s.growth_stage ?? "")))
        .map((x) => ({ ...x, to: firstHarvest != null ? Math.min(x.to, firstHarvest - 1) : x.to })).filter((x) => x.to > x.from)
        // The biological stage speaks for its days; an operational stage over the same days adds no card.
        .sort((a, b) => Number(b.s.phenology_index != null) - Number(a.s.phenology_index != null));
      const outer = inCrop.filter((x, i) => !inCrop.some((y, j) => j !== i && y.from <= x.from && y.to >= x.to && (y.to - y.from > x.to - x.from || j < i)));
      const step = dripPlan(water)?.intervalDays ?? null;
      for (const x of outer) {
        const last = x.to;
        tasks.push({
          task_name: shortName(`Irrigation — ${stageLabel(x.s)}`), task_type: "irrigation",
          // 2026-12-29: a card that held only the litres did not say what to do.
          task_description: onDrip ? "" : "Check the soil in this stage and irrigate when the field needs water.",
          days_from_sowing: x.from, anchor_type: "STAGE", anchor_stage: x.s.stage_code || x.s.growth_stage, gdd_target: x.s.gdd_min ?? null,
          stage_key: x.s.stage_code, stage_uuid: x.s.id, stage_name: x.s.growth_stage, stage_order: stageOrderOf(stages, x.s.stage_code),
          priority: x.s.is_moisture_critical ? "critical" : "high", weather_dependent: true, nutrient: null, quantity: null, estimated_cost: null,
          rule_ids: [], confidence: null, source_refs: [{ table: "sci_method_registry", row_id: "KC_REFERENCE_POLICY", source: "daily water engine" }],
          instructions: [], precautions: [],
          recurrence: step != null ? { interval_days: step, window_start: x.from, window_end: last, expected_events: Math.floor((last - x.from) / step) + 1 } : null,
          resources: { requirement_semantics: "BASELINE" },
        });
      }
      coverage.irrigation = true;
    }
    // One amount per stage and day: the card whose rule prints a depth speaks for the stage.
    const byDay = new Map<string, BaselineTask[]>();
    for (const t of tasks) if (t.task_type === "irrigation" && t.resources?.requirement_semantics !== "BASELINE_WITHDRAWAL" && t.resources?.days_before_harvest == null && t.days_from_sowing >= inField) {
      const key = `${t.stage_uuid ?? t.stage_key}|${t.days_from_sowing}`;
      (byDay.get(key) ?? byDay.set(key, []).get(key)!).push(t);
    }
    for (const group of byDay.values()) {
      const depthOf = (t: BaselineTask) => t.rule_ids.map((id) => ruleSettings.get(id)?.depthMm).find(Boolean) ?? null;
      const card = group.find((t) => depthOf(t)) ?? group[0];
      const [from, to] = windowOf(card);
      // One card for each season of the year inside the stage, with that season's own interval (2026-12-29).
      const seasons = onDrip ? [] : card.rule_ids.map((id) => ruleSettings.get(id)?.irrigationSeasons ?? []).find((x) => x.length) ?? [];
      const parts = seasonRuns(inputs.sowingDate, from, to, seasons);
      if (parts.length) {
        const copy = structuredClone(card);
        parts.forEach((part, i) => {
          const t = i === 0 ? card : structuredClone(copy);
          const s = part.season;
          t.days_from_sowing = part.from;
          t.recurrence = { interval_days: s.maxDays, window_start: part.from, window_end: part.to, expected_events: Math.floor((part.to - part.from) / s.maxDays) + 1 };
          t.instructions = [`In this part of the year (${s.season}) irrigate every ${s.minDays === s.maxDays ? s.minDays : `${s.minDays} to ${s.maxDays}`} days, adjusted to the crop's need.`, ...(s.note ? [s.note] : []), ...t.instructions];
          t.resources = { ...(t.resources ?? {}), season_of_year: s.season, ...(i ? { calendar_dated: true } : {}), window: { from_das: part.from, to_das: part.to, clock: "sowing", anchor_event: "season_of_year" } };
          const water_ = waterForStage(water, waterSeason, part.from, part.to, depthOf(copy));
          if (water_.lines.length) applyStageWater(t, water_);
          if (i) tasks.push(t);
        });
        continue;
      }
      const w = waterForStage(water, waterSeason, from, to, depthOf(card));
      if (!w.lines.length) {
        // A card made only to carry the engine's amount says nothing without one (rice in standing water, unknown soil).
        if (!card.rule_ids.length && !card.task_description) { gaps.push(`water_engine_no_amount_for_stage:${card.stage_key}`); tasks = tasks.filter((t) => t !== card); }
        continue;
      }
      applyStageWater(card, w);
      if (!card.task_description) { card.task_description = card.instructions[0]; card.instructions = card.instructions.slice(1); }
    }
  }

  // ── Costing (only from priced DB rows) ─────────────────────────────────────
  const labor = await getLaborRate(supabase, inputs.state, null);
  coverage.labor_rate = !!labor;
  if (!labor) gaps.push("labor_rates_no_row");
  const estimatedCost: number | null = null;
  // Nutrient→product mapping is NOT an application decision (N→UREA etc. was a hardcoded
  // agronomic assumption). Cost is computed only when the DB explicitly supplies the input
  // product identity for the recommendation; no such authoritative mapping exists in the
  // live data yet (input_prices is also empty), so cost stays null with an explicit gap.
  if (tasks.some((t) => t.quantity && t.task_type === "nutrition")) {
    gaps.push("input_price_not_authoritatively_mappable");
  }

  // 2026-09-03: collapse exact duplicates (same type + same label + same day) that two
  // DB rows can produce. Evidence is UNIONED, never dropped; different nutrients or
  // different labels on the same day remain separate tasks (that is real agronomy).
  const dedup = new Map<string, BaselineTask>();
  for (const t of tasks) {
    // 2026-11-15: the practice text is part of the identity. Rule cards are named "<category> — <stage>",
    // so five different nursery practices shared one key and only the FIRST description survived:
    // the fungicide seed dressing, the seed rate, the nursery bed and sowing window were dropped from
    // every transplanted-rice schedule. Only cards that say the same thing are duplicates now; distinct
    // practices of one stage are folded later, with all their text, by stage-work-plan.ts.
    const key = `${t.task_type}|${t.task_name}|${t.days_from_sowing}|${t.nutrient ?? ""}|${String(t.task_description ?? "").trim().toLowerCase()}`;
    const prev = dedup.get(key);
    if (!prev) { dedup.set(key, t); continue; }
    prev.rule_ids = [...new Set([...prev.rule_ids, ...t.rule_ids])];
    prev.instructions = [...new Set([...prev.instructions, ...t.instructions])];
    prev.precautions = [...new Set([...prev.precautions, ...t.precautions])];
    prev.technical_details = [...new Set([...(prev.technical_details ?? []), ...(t.technical_details ?? [])])];
    prev.source_refs = [...prev.source_refs, ...t.source_refs];
    if (!prev.task_description && t.task_description) prev.task_description = t.task_description;
    gaps.push("duplicate_task_merged");
  }
  tasks = [...dedup.values()];

  // ── The crop cycle ends at the variety's maturity ──────────────────────────
  // The stage graph is written for the crop, so its late stages can run past a given variety's
  // maturity and can overlap each other (a maturity window and a harvest window sharing days).
  // Emitting one task per stage then produced several harvest cards weeks apart and post-harvest
  // work dated after the farmer's own harvest date. The variety duration is the authority here —
  // it already sets total_duration_days and the harvest date — so the calendar is closed to it:
  // ONE harvest card at maturity carrying the merged harvest guidance, post-harvest immediately
  // after it, and nothing else scheduled beyond maturity. Every change is recorded as a gap.
  // 2026-11-12: structural, crop-agnostic — a graph that declares more than one biological
  // harvest stage is a repeated-picking crop (was a hardcoded pair of stage names).
  const pickingStages = biologicalHarvestStages(stages);
  const repeatedPicking = pickingStages.length > 1;
  // First maturity is not the end of a repeated-picking crop's lifecycle.
  if (varietyDuration?.maxDays != null && !repeatedPicking) {
    const maturityDas = varietyDuration.maxDays;
    const harvestTasks = tasks.filter((t) => t.task_type === "harvest");
    if (harvestTasks.length) {
      const primary = harvestTasks.reduce((a, b) => (Math.abs(a.days_from_sowing - maturityDas) <= Math.abs(b.days_from_sowing - maturityDas) ? a : b));
      for (const t of harvestTasks) {
        if (t === primary) continue;
        primary.instructions = [...new Set([...primary.instructions, ...practiceLine(t), ...t.instructions])];
        primary.precautions = [...new Set([...primary.precautions, ...t.precautions])];
        primary.technical_details = [...new Set([...(primary.technical_details ?? []), ...(t.technical_details ?? [])])];
        primary.rule_ids = [...new Set([...primary.rule_ids, ...t.rule_ids])];
        primary.source_refs = [...primary.source_refs, ...t.source_refs];
      }
      if (harvestTasks.length > 1) gaps.push(`harvest_tasks_merged:${harvestTasks.length}->1`);
      if(primary.days_from_sowing!==maturityDas){
        const harvestStage=stages.find(s=>s.id===primary.stage_uuid);
        const start=harvestStage?das0(harvestStage,harvestStage.das_min):null;
        const end=harvestStage?das0(harvestStage,harvestStage.das_max):null;
        if(isBiologicalHarvestStage(harvestStage?.growth_stage)
           && start!=null && end!=null && maturityDas>=start && maturityDas<=end){
          gaps.push(`harvest_aligned_with_verified_maturity:${primary.days_from_sowing}->${maturityDas}`);
          primary.days_from_sowing=maturityDas;
        }else{
          gaps.push("harvest_maturity_stage_conflict_needs_review");
        }
      }
      tasks = tasks.filter((t) => t.task_type !== "harvest" || t === primary);
    }
    // Post-harvest belongs after the harvest, not on the crop stage graph's own late calendar.
    for (const t of tasks) {
      if ((t.task_type === "post_harvest" || t.task_type === "residue_management") && t.days_from_sowing > maturityDas) {
        gaps.push(`post_harvest_moved_to_after_harvest:${t.days_from_sowing}->${maturityDas + 1}`);
        t.days_from_sowing = maturityDas + 1;
        if (t.recurrence) { t.recurrence.window_start = maturityDas + 1; t.recurrence.window_end = Math.max(maturityDas + 1, t.recurrence.window_end); }
      }
    }
    // Anything else that starts after maturity is not part of this crop cycle.
    const beyond = tasks.filter((t) => t.days_from_sowing > maturityDas && t.task_type !== "post_harvest" && t.task_type !== "residue_management");
    if (beyond.length) {
      gaps.push(`tasks_after_variety_maturity_dropped:${beyond.length}`);
      tasks = tasks.filter((t) => !beyond.includes(t));
    }
    // A stage window may still overrun maturity; close it so no card promises work past harvest.
    for (const t of tasks) if (t.recurrence && t.recurrence.window_end > maturityDas && t.task_type !== "post_harvest" && t.task_type !== "residue_management") {
      t.recurrence.window_end = maturityDas;
      t.recurrence.expected_events = Math.max(1, Math.floor((maturityDas - t.recurrence.window_start) / Math.max(1, t.recurrence.interval_days)) + 1);
    }
  }

  // Re-anchor the transplanting operation to the farmer's actual recorded event,
  // not to the default nursery-age boundary. When that event falls outside the
  // selected graph, the seedling age is stated on the stage's card; inputs are not withheld.
  if(inputs.transplantDate && transplantOffset!=null){
    let seedlingAge:{age_days:number;expected_from:number;expected_to:number}|null=null;
    for(const t of tasks){
      const stage=t.stage_uuid?stages.find(s=>s.id===t.stage_uuid):null;
      if(String(stage?.growth_stage??"").toLowerCase()!=="transplanting")continue;
      if(t.resources?.manure!=null)continue; // 2026-12-29: manure keeps its own day before planting.
      const graphFrom=stage?das0(stage,stage.das_min):null;
      const graphTo=stage?das0(stage,stage.das_max):null;
      if(t.days_from_sowing!==transplantOffset){
        gaps.push("transplanting_event_reanchored_from_default_stage");
        t.days_from_sowing=transplantOffset;
      }
      t.resources={...(t.resources??{}),window:{from_das:transplantOffset,to_das:transplantOffset,
        clock:"sowing",anchor_event:"transplanting",date_source:"farmer_record"}};
      if(t.recurrence){
        // The stage's irrigation cadence was written for the stage's default day window. On the
        // farmer's recorded transplanting day it is one irrigation, so the stale window sentence
        // is replaced; the stage total and every other line are kept.
        const stale=/^Irrigate about every \d+ days? from DAS \d+ to \d+\.$/;
        const eventLine="Irrigate the field on the transplanting day.";
        if(stale.test(String(t.task_description??"").trim())) t.task_description=eventLine;
        t.instructions=t.instructions.map(l=>stale.test(String(l).trim())?eventLine:l);
        // The weekly-walk line of the stage quotes the same default window; on the recorded day it is one check.
        const staleWalk=/^Walk the field once a week from DAS \d+ to \d+\.$/;
        t.instructions=t.instructions.map(l=>staleWalk.test(String(l).trim())?"Check the seedlings and the field on the transplanting day.":l);
        t.recurrence=null;
        gaps.push("transplant_recurrence_requires_event_specific_plan");
      }
      if(graphFrom!=null && graphTo!=null &&
        (transplantOffset<graphFrom || transplantOffset>graphTo)){
        // 2026-11-13: seedling age outside the stage's nursery window is a FIELD FACT to tell the
        // farmer, not a reason to withhold the transplanting inputs. The basal dose is set per
        // area and is due at transplanting whatever the seedling age; blanking it left the plan
        // with no basal fertilizer at all. The fact is stated once, on one card of the stage.
        gaps.push("seedling_age_outside_stage_nursery_window");
        seedlingAge={ age_days:transplantOffset, expected_from:graphFrom, expected_to:graphTo };
        t.resources.seedling_age=seedlingAge;
      }
    }
    if(seedlingAge){
      const inStage=tasks.filter(t=>{const st=t.stage_uuid?stages.find(s=>s.id===t.stage_uuid):null;return String(st?.growth_stage??"").toLowerCase()==="transplanting";});
      const target=inStage.find(t=>!["nutrition","micronutrient","irrigation","monitoring"].includes(t.task_type))??inStage[0];
      if(target) target.instructions=[...target.instructions,`Seedlings were ${seedlingAge.age_days} days old at transplanting; the expected nursery age for this stage is ${seedlingAge.expected_from} to ${seedlingAge.expected_to} days. All later stage dates are counted from the transplanting date.`];
    }
  }

  // Harvest is a distinct biological operation. A grain-filling rule must
  // never turn into a harvest card on the grain-filling stage.
  const harvestStage=stages.find(s=>isBiologicalHarvestStage(s.growth_stage));
  if(harvestStage && !repeatedPicking){
    const day=das0(harvestStage,harvestStage.das_min);
    if(day!=null){
      const harvestTasks=tasks.filter(t=>t.task_type==="harvest");
      if(harvestTasks.length){
        const primary=harvestTasks.find(t=>t.stage_uuid===harvestStage.id)??harvestTasks[0];
        for(const old of harvestTasks){
          if(old===primary)continue;
          primary.instructions=[...new Set([...primary.instructions,...practiceLine(old),...old.instructions])];
          primary.rule_ids=[...new Set([...primary.rule_ids,...old.rule_ids])];
          primary.source_refs.push(...old.source_refs);
        }
        tasks=tasks.filter(t=>t.task_type!=="harvest"||t===primary);
        if(primary.stage_uuid!==harvestStage.id || primary.days_from_sowing<day){
          gaps.push("harvest_reanchored_to_biological_harvest_stage");
          primary.days_from_sowing=day;
        }
        primary.stage_uuid=harvestStage.id;
        primary.stage_key=harvestStage.stage_code;
        primary.stage_name=harvestStage.growth_stage;
        primary.anchor_stage=harvestStage.stage_code || harvestStage.growth_stage;
        primary.stage_order=stageOrderOf(stages,harvestStage.stage_code);
        primary.resources={...(primary.resources??{}),window:{
          from_das:day,to_das:das0(harvestStage,harvestStage.das_max)??day,
          clock:"sowing",anchor_event:"biological_harvest_stage"},
          requirement_semantics:"HARVEST_READINESS_CONFIRMATION"};
        if(!durationDays)gaps.push("harvest_window_provisional_variety_maturity_unverified");
      }
    }
  }

  // ── Repeated-picking crops: one harvest card PER DB picking phase ─────────
  // Each biological harvest stage of the graph keeps its own card with the stage's own window.
  // Picking frequency and the number of pickings are NOT in the database, so no interval,
  // count or end date is produced: the card asks for a field readiness check inside the window.
  // Rule-derived harvest cards are kept and bound to their own phase; phases are never merged
  // and the calendar is never closed at first maturity.
  if (repeatedPicking) {
    pickingStages.forEach((stage, i) => {
      const from = das0(stage, stage.das_min);
      if (from == null) { gaps.push(`picking_phase_window_unresolved:${stage.stage_code || stage.growth_stage}`); return; }
      const to = das0(stage, stage.das_max) ?? from;
      const window = { from_das: from, to_das: to, clock: "sowing", anchor_event: "biological_harvest_stage" };
      const own = tasks.filter((t) => t.task_type === "harvest" && t.stage_uuid === stage.id);
      for (const t of own) t.resources = { ...(t.resources ?? {}), window, picking_phase: i + 1, picking_phases_total: pickingStages.length, picking_interval_verified: false, requirement_semantics: "HARVEST_READINESS_CONFIRMATION" };
      if (own.length) return;
      tasks.push({
        task_name: `Picking — ${stageLabel(stage)}`, task_type: "harvest",
        task_description: "Check the crop for harvest-ready produce during this picking phase and pick what is ready. Confirm readiness in the field before each picking.",
        days_from_sowing: from, anchor_type: "STAGE", anchor_stage: stage.stage_code || stage.growth_stage,
        gdd_target: stage.gdd_min ?? null, stage_key: stage.stage_code, stage_uuid: stage.id,
        stage_name: stage.growth_stage, stage_order: stageOrderOf(stages, stage.stage_code),
        priority: "high", weather_dependent: true, nutrient: null, quantity: null, estimated_cost: null,
        rule_ids: [], confidence: null, source_refs: [{ table: "crop_stage_master", row_id: stage.id }],
        instructions: ["Inspect the crop for harvest-ready produce and pick only what is ready.", "Record each picking date so the next check can be planned from it."],
        precautions: [],
        resources: { window, picking_phase: i + 1, picking_phases_total: pickingStages.length, picking_interval_verified: false, requirement_semantics: "HARVEST_READINESS_CONFIRMATION", stage_based_provisional: true },
      });
    });
    gaps.push("repeated_picking_interval_not_in_database");
  }

  // ── Work counted back from the harvest (2026-12-29) ─────────────────────────
  // The last irrigation is a number of days before the crop is cut, so its card follows the harvest card, and the
  // irrigation cards of the stage before it stop on that day.
  const firstCutCard = tasks.filter((t) => t.task_type === "harvest").sort((a, b) => a.days_from_sowing - b.days_from_sowing)[0];
  for (const t of tasks) {
    const days = Number(t.resources?.days_before_harvest ?? NaN);
    if (!Number.isFinite(days) || !firstCutCard) continue;
    const day = firstCutCard.days_from_sowing - days;
    const stage = stageForDas(stages, day, transplantOffset);
    t.days_from_sowing = day;
    if (stage) Object.assign(t, { stage_uuid: stage.id, stage_key: stage.stage_code, stage_name: stage.growth_stage, anchor_stage: stage.stage_code || stage.growth_stage, gdd_target: stage.gdd_min ?? null, stage_order: stageOrderOf(stages, stage.stage_code) });
    t.task_name = shortName(`${String(t.task_name).split(" — ")[0]} — ${days} days before harvest`);
    t.recurrence = null;
    t.resources = { ...(t.resources ?? {}), window: { from_das: day, to_das: firstCutCard.days_from_sowing, clock: "sowing", anchor_event: "harvest" } };
    if (t.task_type !== "irrigation") continue;
    // The crop is watered no more after its last irrigation: a cadence card that starts later is not placed.
    const after = tasks.filter((w) => w !== t && w.task_type === "irrigation" && w.recurrence && (!w.rule_ids.length || w.resources?.season_of_year != null) && w.recurrence.window_start >= day);
    if (after.length) { tasks = tasks.filter((w) => !after.includes(w)); gaps.push(`irrigation_after_last_irrigation_not_placed:${after.length}`); }
    for (const w of tasks) if (w !== t && w.task_type === "irrigation" && w.recurrence && w.recurrence.window_start < day && w.recurrence.window_end > day) {
      w.recurrence.window_end = day;
      const win = w.resources?.window as { to_das?: number } | undefined;
      if (win && Number(win.to_das) > day) win.to_das = day;
      w.recurrence.expected_events = Math.max(1, Math.floor((day - w.recurrence.window_start) / Math.max(1, w.recurrence.interval_days)) + 1);
    }
  }

  // Preserve the complete lifecycle without inventing doses. The stage graph
  // authorizes monitoring windows, not fertilizer or irrigation quantities.
  const maturityStage=stages.find(s=>String(s.growth_stage??"").toLowerCase()==="maturity");
  if(maturityStage && !tasks.some(t=>t.stage_uuid===maturityStage.id)){
    const day=das0(maturityStage,maturityStage.das_min);
    if(day!=null)tasks.push({
      task_name:"Assess crop maturity",task_type:"monitoring",
      task_description:"Observe and record crop maturity. Harvest readiness must be confirmed in the field before cutting.",
      days_from_sowing:day,anchor_type:"STAGE",anchor_stage:maturityStage.stage_code,
      gdd_target:maturityStage.gdd_min??null,stage_key:maturityStage.stage_code,stage_uuid:maturityStage.id,
      stage_name:maturityStage.growth_stage,stage_order:stageOrderOf(stages,maturityStage.stage_code),
      priority:"high",weather_dependent:false,nutrient:null,quantity:null,estimated_cost:null,
      rule_ids:[],confidence:null,source_refs:[{table:"crop_stage_master",row_id:maturityStage.id}],
      instructions:["Inspect crop maturity and confirm harvest-readiness signs before cutting."],precautions:[],
      resources:{requirement_semantics:"MONITOR",stage_based_provisional:true}
    });
  }
  if(!coverage.fertilizer && stages.length){
    const stage=stages.find(s=>/land[_ ]?prep/i.test(String(s.growth_stage??"")))??stages[0];
    const day=das0(stage,stage.das_min);
    if(day!=null)tasks.push({
      task_name:"Soil test and fertilizer planning",task_type:"advisory",
      task_description:"A complete fertilizer programme is unavailable for this field. Check soil fertility before selecting basal and stage-wise nutrient quantities.",
      days_from_sowing:day,anchor_type:"STAGE",anchor_stage:stage.stage_code,
      gdd_target:stage.gdd_min??null,stage_key:stage.stage_code,stage_uuid:stage.id,
      stage_name:stage.growth_stage,stage_order:stageOrderOf(stages,stage.stage_code),
      priority:"high",weather_dependent:false,nutrient:null,quantity:null,estimated_cost:null,
      rule_ids:[],confidence:null,source_refs:[{table:"crop_stage_master",row_id:stage.id}],
      instructions:["Obtain a soil test and confirm the approved nutrient programme for this crop and cultivation method."],
      precautions:[],resources:{requirement_semantics:"NEEDS_DATA",missing_data:["soil_fertility_class","approved_fertilizer_plan"]}
    });
    gaps.push("NUTRIENT_PLAN_INCOMPLETE");
  }
  for(const stage of stages){
    if(stage.is_moisture_critical!==true)continue;
    if(tasks.some(t=>t.stage_uuid===stage.id && t.task_type==="irrigation"))continue;
    const day=das0(stage,stage.das_min);
    if(day==null)continue;
    tasks.push({
      task_name:"Check water stress at critical stage",task_type:"monitoring",
      task_description:"Monitor field water and crop water-stress signs during this sensitive biological stage. Irrigation requires valid field and rainfall evidence.",
      days_from_sowing:day,anchor_type:"STAGE",anchor_stage:stage.stage_code,
      gdd_target:stage.gdd_min??null,stage_key:stage.stage_code,stage_uuid:stage.id,
      stage_name:stage.growth_stage,stage_order:stageOrderOf(stages,stage.stage_code),
      priority:"critical",weather_dependent:true,nutrient:null,quantity:null,estimated_cost:null,
      rule_ids:[],confidence:null,source_refs:[{table:"crop_stage_master",row_id:stage.id}],
      instructions:["Check soil moisture and standing water. Record observations before deciding whether irrigation is needed."],
      precautions:[],resources:{requirement_semantics:"MONITOR",critical_stage:true}
    });
  }
  // 2026-12-30: seedlings to buy: one card to book them while the planting is still ahead.
  if (boughtSeedlings) {
    const homeStage = stages.find((s) => s.id === tasks.find((t) => t.task_type === "sowing")?.stage_uuid) ?? stages.find((s) => isTransplantClock(s));
    const today = inputs.waterEngine?.todayIso ?? new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
    const chosen = purchaseRules[0] ?? null;
    const card = homeStage && transplantOffset != null ? purchaseCard({
      home: homeStage, homeOrder: stageOrderOf(stages, homeStage.stage_code), plantingDay: transplantOffset,
      todayDay: inputs.sowingDate ? Math.round((Date.parse(today) - Date.parse(String(inputs.sowingDate).slice(0, 10))) / 86400000) : null,
      subject: [inputs.cropLabel ?? inputs.cropCode, inputs.varietyName ? `(${inputs.varietyName})` : null].filter(Boolean).join(" ") || "the crop",
      countLine: plantCountLine,
      rule: chosen ? { rule_id: chosen.rule_id, id: (chosen as { id?: string | null }).id ?? null, text: String(chosen.action_text ?? "").trim(), source: (chosen as { scientific_source?: string | null }).scientific_source ?? null } : null,
    }) : null;
    if (card) tasks.push(card);
  }
  // Total order — two identical runs must produce byte-identical task lists.
  tasks.sort(
    (a, b) =>
      a.days_from_sowing - b.days_from_sowing ||
      a.stage_order - b.stage_order ||
      a.task_type.localeCompare(b.task_type) ||
      a.task_name.localeCompare(b.task_name),
  );


  // A task labelled with a stage that could not be resolved to a crop_stage_master
  // row is reported as a gap — the stage link is left null, never invented.
  if (tasks.some((t) => t.stage_key && !t.stage_uuid)) gaps.push("task_stage_unmappable");

  const validation = validateBaseline(
    tasks,
    // das_max must be normalised onto the SOWING axis (same axis as task
    // days_from_sowing) — raw das_max on transplant-clocked stages is on the
    // transplanting axis and would falsely trip the bounds check.
    stages.map((s) => ({ id: s.id, das_max: das0(s, s.das_max), das_min: das0(s, s.das_min) })),
    varietyDuration?.maxDays ?? null,
  );

  if (farmingPolicy) {
    provenance.push({
      table: "decision_rules",
      source: `farming_policy:${farmingPolicy}`,
      row_id: null,
      detail: {
        organic_substituted_rule_ids: [...new Set(policyApplied)],
        suppressed_rule_ids: [...new Set(policySuppressed)],
      },
    } as unknown as Provenance);
  }

  return {
    tasks,
    validation,
    gaps: [...new Set(gaps)],
    coverage,
    totals: {
      seed_kg: seedKg,
      seed_rate_basis: seedBasis,
      seed_rate_variety_tuned: seed?.varietyTuned ?? false,
      n_kg: nKg,
      p_kg: pKg,
      k_kg: kKg,
      water_mm: waterMm > 0 ? waterMm : null,
      duration_days: durationDays,
      estimated_cost: estimatedCost,
    },
    provenance,
    generator_version: GENERATOR_VERSION,
    left_out_rule_ids: [...scheduled.leftOut, ...outOfCalendar],
    stage_timeline: stages
      .map((st) => ({ stage_key: st.stage_code || null, stage_name: st.growth_stage || null, das_from: das0(st, st.das_min), das_to: das0(st, st.das_max) }))
      .sort((a, b) => (a.das_from ?? Number.MAX_SAFE_INTEGER) - (b.das_from ?? Number.MAX_SAFE_INTEGER) || (a.das_to ?? Number.MAX_SAFE_INTEGER) - (b.das_to ?? Number.MAX_SAFE_INTEGER))
      .map((st, i) => ({ order: i + 1, ...st })),
  };
}
