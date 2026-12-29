// CHANGE LOG
// 2026-12-29 — a rule written for the ratoon is no candidate on a planted crop, nor the reverse (ruleFitsCropCycle).
// 2026-12-25 — THE DECISION BRAIN'S WAITING-PERIOD GATE ALSO HOLDS HERE (../../_shared/ruleServingGate.ts). A rule that
//   names a product passes only when decision_rules.phi_status says its waiting period is verified on the label or
//   does not apply. A dated rule that fails is no longer a candidate; a watch item that fails stays a watch item but
//   its product, dose and waiting-period lines are not printed. phi_status is added to the rule query for this.
// 2026-12-24 — THE BASELINE'S APPROVAL GATE ALSO HOLDS HERE. The baseline does not schedule a dated
//   plant-protection rule, or a rule carrying a chemical class or a dose, until an expert approved
//   it (gap rule_blocked_pending_expert_approval). The same rule came back here as a candidate and
//   was planned as a card: the plan said "blocked" and showed the text. Such a dated rule
//   (trigger_class CONTEXT_SCHEDULE) is no longer a candidate. Observation rules are unaffected:
//   they are watch items, never dated cards.
// 2026-12-24 — TWO BASELINE GATES NOW ALSO HOLD FOR RULE CANDIDATES (replay: wheat schedule 139b5ceb).
//   (1) ONE DOSE AUTHORITY. The baseline does not turn a nutrition rule into a card when an approved
//       fertilizer programme is on the calendar, but the same rule came back here as a candidate and
//       was planned as a second card: the programme's nitrogen top-dress on day 21 and the rule
//       "second urea dose" on day 18 were the same application shown twice. A rule that states the
//       crop's standard N-P-K soil dose (decision_rules.is_programme_dose) is no longer a candidate
//       when the baseline carries the programme. Rules that are not such a dose (manure, seed
//       inoculation, foliar feeding) are unaffected.
//   (2) RULE TIMING. A dated rule (trigger_class CONTEXT_SCHEDULE) is placed by resolveRuleTiming,
//       the same function the baseline uses, instead of always on the first day of its stage: a rule
//       worded "55 days after sowing" was dated on day 45 of a 45-59 day stage.
// 2026-09-08 — AGRONOMIC PLACEMENT: HARVEST / POST_HARVEST rules anchor to the LAST stage they name,
//   not the first (a harvest-readiness rule was dated at grain-filling start, 35 days early).
// 2026-09-08 — CALENDAR LEGIBILITY (rural farmer): a CONDITIONAL rule ("only if you see pest X")
//   is NOT a dated card. It used to be materialized at the stage-start day — so a single tillering
//   day carried 29 conditional cards a farmer could not act on. Conditional candidates now carry
//   materializable=false and default_status stays CONDITIONAL, and they expose stage_key +
//   a one-line watch brief so the generator folds them into that stage's ONE scouting card as a
//   "watch for / if seen" list. Only unconditional CONTEXT_SCHEDULE rule actions stay dated tasks.
//   No agronomy changes; placement and grouping only.
// 2026-09-07 — Calendar shape: every rule task carries resources.window {from_das,to_das,clock} (the stage
//   window, as a real crop calendar shows a timing range, not a point); LAND_PREPARATION, INTERCULTURAL
//   and POST_HARVEST join the audited domains so their absence is reported and enrichable.
// 2026-09-05 — Completeness fixes (verified on live schedule 6d95e1a4, 41 candidates → 0 materialized):
//   (1) A treatment rule is no longer dropped from the pack just because a baseline SCOUTING task
//       lists its rule_id as a threshold reference. 9/9 pest, 9/12 disease and 1/3 weed dosed
//       treatment rules for the audited schedule were excluded that way; the farmer saw the ETL text
//       and never the treatment. Only rules already materialized as a non-monitoring baseline task
//       are excluded now.
//   (2) Farmer-facing instructions for a rule candidate are composed from the rule's own DB fields
//       (condition, ETL, active ingredient, dose/acre, method, PHI) — the technical_details list is
//       unchanged; nothing is derived.
//   (3) Micronutrient guideline values of 0 are NOT_REQUIRED (no candidate, no gap); NULL is
//       INSUFFICIENT_DATA; a positive value stays evidence-only exactly as before.
//   (4) Every audited domain with no candidate for this crop/method/region is written to gaps as
//       NO_AUTHORITATIVE_RULE:<DOMAIN> so the schedule states what it could not evaluate.
import { buildWatchBrief, type WatchBrief } from "../generator/monitoring-safety.ts";
import { passesWaitingPeriodGate } from "../../_shared/ruleServingGate.ts";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.57.2";
import type { ResolvedInputs } from "../db/resolve-inputs.ts";
import { toDas, computeTransplantOffset, type BaselineTask } from "../generator/baseline-generator.ts";
import { getDiagnosticCodes, ruleFitsCropCycle, scopeRulesToUniversity, type StageRow, type Provenance } from "../db/agronomy-repo.ts";
import { isConditionalNutrientRule, isTransplantClockWording, stagesUseTransplantClock } from "../generator/agronomy-scientific-contract.ts";
import { resolveRuleTiming } from "../generator/rule-timing.ts";
import { fieldDose, perAcreAmountsForField, saysPerAcre } from "../generator/field-dose.ts";

export type CandidateDomain =
  | "LAND_PREPARATION" | "SEED_TREATMENT" | "PLANTING" | "NUTRIENT" | "MICRONUTRIENT"
  | "ORGANIC_INPUT" | "BIOLOGICAL_INPUT" | "IRRIGATION" | "WEED" | "PEST" | "DISEASE"
  | "PGR" | "INTERCULTURAL" | "MONITORING" | "HARVEST" | "POST_HARVEST" | "MANAGEMENT";

export type CandidateStatus = "SCHEDULED" | "CONDITIONAL" | "MONITOR" | "INSUFFICIENT_DATA";

export interface HarnessCandidate {
  id: string;
  task: BaselineTask;
  kind: "RULE_ACTION" | "GUIDELINE_EVIDENCE";
  domain: CandidateDomain;
  required: boolean;
  materializable: boolean;
  default_status: CandidateStatus;
  trigger_class: string | null;
  condition_code: string | null;
  evidence: Record<string, unknown>;
}

export interface AgronomicEvidencePack {
  candidates: HarnessCandidate[];
  domain_summary: Record<string, { candidates: number; actionable: number; evidence_only: number }>;
  gaps: string[];
}

const MAX_RULE_CANDIDATES = 160;
const MAX_RULES_PER_DOMAIN = 24;
const MAX_GUIDELINE_ROWS = 160;
const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();

function policyKind(policy: string | null | undefined): "organic_only" | "integrated" | "synthetic_allowed" | "unknown" {
  const p = norm(policy);
  if (p === "organic_only") return "organic_only";
  if (p === "integrated" || p === "organic_fertilizer") return "integrated";
  if (p === "fertilizer_pesticide" || p === "synthetic_allowed") return "synthetic_allowed";
  return "unknown";
}

export function classifyRuleDomain(category: unknown): CandidateDomain | null {
  switch (norm(category)) {
    case "nutrition": return "NUTRIENT";
    case "organic": return "ORGANIC_INPUT";
    case "weed": return "WEED";
    case "pest": case "proactive_pest": return "PEST";
    case "disease": return "DISEASE";
    case "irrigation": case "proactive_irrigation": return "IRRIGATION";
    case "monitoring": case "proactive_monitoring": return "MONITORING";
    case "physiology": return "PGR";
    case "management": return "MANAGEMENT";
    case "land_preparation": return "LAND_PREPARATION";
    case "seed_treatment": return "SEED_TREATMENT";
    case "harvest": return "HARVEST";
    case "post_harvest": return "POST_HARVEST";
    case "intercultural": return "INTERCULTURAL";
    default: return null;
  }
}

function statusForRule(triggerClass: unknown, actionType: unknown): CandidateStatus {
  const trigger = norm(triggerClass);
  const action = norm(actionType);
  if (trigger === "observation") return action === "monitor" ? "MONITOR" : "CONDITIONAL";
  return action === "monitor" ? "MONITOR" : "SCHEDULED";
}

function taskTypeForDomain(domain: CandidateDomain): string {
  switch (domain) {
    case "NUTRIENT": case "ORGANIC_INPUT": return "nutrition";
    case "MICRONUTRIENT": return "micronutrient";
    case "BIOLOGICAL_INPUT": case "PEST": return "pest_management";
    case "DISEASE": return "disease_management";
    case "WEED": return "weed_management";
    case "IRRIGATION": return "irrigation";
    case "PGR": return "growth_regulation";
    case "MONITORING": return "monitoring";
    case "HARVEST": return "harvest";
    case "POST_HARVEST": return "post_harvest";
    case "SEED_TREATMENT": return "seed_treatment";
    case "LAND_PREPARATION": return "land_preparation";
    case "INTERCULTURAL": return "intercultural";
    default: return "advisory";
  }
}

function stageMatches(stage: StageRow, token: string): boolean {
  const t = norm(token);
  if (!t || t === "all") return false;
  const code = norm(stage.stage_code);
  const growth = norm(stage.growth_stage);
  return code === t || growth === t || (!!code && code.endsWith(`_${t}`));
}

/** Every stage a rule names, on the schedule clock, earliest first. */
export function stageMatchesFor(stages: StageRow[], tokens: unknown, transplantOffset: number | null): Array<{ stage: StageRow; das: number }> {
  const list = Array.isArray(tokens) ? tokens.map(String) : tokens ? [String(tokens)] : [];
  return stages
    .filter((s) => list.some((token) => stageMatches(s, token)))
    .map((stage) => ({ stage, das: toDas(stage, stage.das_min, transplantOffset) }))
    .filter((x): x is { stage: StageRow; das: number } => x.das != null)
    .sort((a, b) => a.das - b.das || String(a.stage.stage_code ?? "").localeCompare(String(b.stage.stage_code ?? "")));
}

/** The stage and day of a rule candidate. A dated rule (CONTEXT_SCHEDULE) is placed exactly as the
 *  baseline places it (resolveRuleTiming: typed crop age, else one unambiguous relative day in the
 *  verified text, else the stage start); every other rule keeps the stage start. End-of-crop domains
 *  (harvest readiness, post-harvest) belong at the LAST named stage — a "harvest when 80% panicles
 *  are straw-coloured" rule listed for grain_filling|maturity was appearing 35 days before maturity. */
export function placeRuleCandidate(
  rule: Record<string, unknown>, stages: StageRow[], transplantOffset: number | null, pick: "first" | "last",
): { stage: StageRow; das: number; gap: string | null } | null {
  const all = stageMatchesFor(stages, rule.stage_applicable, transplantOffset);
  if (!all.length) return null;
  if (pick === "last") return { ...all[all.length - 1], gap: null };
  if (String(rule.trigger_class ?? "") !== "CONTEXT_SCHEDULE") return { ...all[0], gap: null };
  const timing = resolveRuleTiming({
    ruleId: String(rule.rule_id), ageMin: rule.crop_age_days_min as number | null | undefined, ageMax: rule.crop_age_days_max as number | null | undefined,
    actionText: rule.action_text as string | null | undefined, transplantOffset,
    stages: all.map((m) => ({ dasMin: m.das, dasMax: toDas(m.stage, m.stage.das_max, transplantOffset) })),
  });
  const hit = all[timing.stageIndex] ?? all[0];
  return { stage: hit.stage, das: timing.das ?? hit.das, gap: timing.gap };
}

const PROTECTION_CATEGORIES = new Set(["pest", "disease", "weed", "ipm", "proactive_pest", "proactive_monitoring"]);
/** A dated rule the baseline would block: plant protection, or a chemical class or dose, not yet expert-approved. */
export function datedRuleNeedsApproval(rule: Record<string, unknown>): boolean {
  if (String(rule.trigger_class ?? "") !== "CONTEXT_SCHEDULE") return false;
  const isProtection = PROTECTION_CATEGORIES.has(norm(rule.category));
  const isSynthetic = Boolean(String(rule.chemical_class ?? "").trim()) || Boolean(rule.dosage_per_acre);
  return (isProtection || isSynthetic) && rule.expert_approved !== true;
}

/** True when the baseline already carries the approved fertilizer programme (its split cards are
 *  the only ones that record a dose basis). */
export function baselineCarriesFertilizerProgramme(existingTasks: BaselineTask[]): boolean {
  return existingTasks.some((t) => t.task_type === "nutrition" && (t.resources as Record<string, unknown> | undefined)?.dose_basis != null);
}

function varietyApplies(value: unknown, varietyName: string | null): boolean {
  if (!Array.isArray(value) || value.length === 0) return true;
  if (value.some((v) => ["all", "*"].includes(norm(v)))) return true;
  if (!varietyName) return false;
  const wanted = norm(varietyName);
  return value.some((v) => {
    const candidate = norm(v);
    return candidate === wanted || candidate.includes(wanted) || wanted.includes(candidate);
  });
}

function methodApplies(value: unknown, inputs: ResolvedInputs): boolean {
  if (!Array.isArray(value) || value.length === 0 || value.some((v) => ["any", "all", "*"].includes(norm(v)))) return true;
  const wanted = new Set([inputs.cultivationMethod, inputs.stageClockMethod].filter(Boolean).map(norm));
  return value.some((v) => wanted.has(norm(v)));
}

function regionApplies(value: unknown, regionCode: string | null): boolean {
  const r = norm(value);
  if (!r) return true;
  return !!regionCode && r === norm(regionCode);
}

function policyAllows(rule: Record<string, unknown>, domain: CandidateDomain, inputs: ResolvedInputs): boolean {
  if (rule.is_safety_block === true || rule.is_farmer_servable === false) return false;
  const canonical = norm(rule.canonical_status);
  if (["invalid", "blocked", "deprecated"].includes(canonical)) return false;

  // Monitoring/observation evidence remains usable for planning even when an application
  // is not currently authorized; the validator prevents it becoming SCHEDULED.
  if (norm(rule.trigger_class) === "observation") return true;

  // 2026-12-25 — waiting-period gate of the decision brain: a product rule is planned only when its waiting period
  // is verified on the label or does not apply (no warning line exists on a schedule card).
  if (!passesWaitingPeriodGate(rule)) return false;

  const activeIngredient = norm(rule.active_ingredient);
  const synthetic = !!activeIngredient;
  const policy = policyKind(inputs.farmingPolicy);

  if (domain === "PEST" || domain === "DISEASE" || domain === "WEED" || domain === "PGR") {
    if (synthetic && norm(rule.regulatory_status) !== "approved") return false;
    if (policy === "organic_only" && synthetic) return false;
    if (policy === "integrated" && synthetic) {
      return norm(rule.verification_status) === "verified" || rule.expert_approved === true;
    }
  }
  if (domain === "NUTRIENT" || domain === "MICRONUTRIENT" || domain === "ORGANIC_INPUT") {
    if (policy === "organic_only" && synthetic) return false;
  }
  return true;
}

/** Farmer-readable steps composed ONLY from the rule row's own fields. Narration translates; nothing is derived. */
function farmerInstructions(rule: Record<string, unknown>, status: CandidateStatus, areaAcres: number | null = null): string[] {
  const out: string[] = [];
  const condition = String(rule.condition_code ?? "").trim();
  const etl = String(rule.etl_threshold ?? "").trim();
  if (status === "CONDITIONAL") out.push(`Only if: ${etl || condition || "the condition described by the rule is confirmed in the field"}.`);
  else if (status === "MONITOR") out.push(`Monitor for: ${etl || condition || "the condition described by the rule"}.`);
  // 2026-12-25 — a watch item whose product fails the waiting-period gate keeps its "monitor for" line only.
  if (!passesWaitingPeriodGate(rule)) return out;
  const what = [rule.active_ingredient, rule.treatment_type].map((v) => String(v ?? "").trim()).filter(Boolean).join(" — ");
  const dose = String(rule.dosage_per_acre ?? "").trim();
  const method = String(rule.application_method ?? "").trim();
  if (what || dose || method) out.push(`Apply: ${[what, dose ? (saysPerAcre(dose) ? dose : `${dose} per acre`) : "", method ? `by ${method}` : ""].filter(Boolean).join(", ")}.`);
  // 2026-12-24: the same dose worked out for the farmer's own field, when it is one plain quantity per acre.
  const forField = fieldDose(rule.dosage_per_acre, rule.water_volume_per_acre, areaAcres);
  if (forField.line) out.push(forField.line);
  else { const fromText = perAcreAmountsForField(rule.action_text, areaAcres); if (fromText) out.push(fromText); }
  if (rule.phi_days != null && String(rule.phi_days).trim() !== "") out.push(`Wait ${rule.phi_days} days after this application before harvest.`);
  return out;
}

/** One-line, farmer-facing "watch for / if seen do" brief for a conditional rule — DB fields only.
 *  Used by the generator to fold conditional rules into the stage's scouting card, not a dated task. */
const watchBrief = (rule: Record<string, unknown>): WatchBrief => buildWatchBrief(rule);

/** Offset that mapped this stage's das_min onto the schedule clock (0 for sowing-clock stages). */
const transplantOffsetOf = (stage: StageRow, das: number) => (stage.das_min != null ? das - Number(stage.das_min) : 0);
function ruleTask(rule: Record<string, unknown>, stage: StageRow, das: number, domain: CandidateDomain, status: CandidateStatus, areaAcres: number | null = null): BaselineTask {
  const ruleId = String(rule.rule_id);
  const condition = String(rule.condition_code ?? "").trim();
  const trigger = String(rule.trigger_class ?? "").trim();
  // 2026-12-25 — a rule whose product fails the waiting-period gate is carried as a watch item only: its own text and
  // product lines are not printed (the text of such a rule can name the product and its dose).
  const productWithheld = !passesWaitingPeriodGate(rule);
  const actionText = productWithheld ? "" : String(rule.action_text ?? "").trim();
  const technical: string[] = [];
  if (condition) technical.push(`Condition: ${condition}`);
  if (trigger) technical.push(`Trigger: ${trigger}`);
  if (rule.etl_threshold) technical.push(`ETL: ${String(rule.etl_threshold)}`);
  if (rule.etl_value_min != null || rule.etl_value_max != null) technical.push(`ETL range: ${rule.etl_value_min ?? ""}–${rule.etl_value_max ?? ""} ${rule.etl_unit_type ?? ""}`.trim());
  if (!productWithheld) {
    if (rule.active_ingredient) technical.push(`Active ingredient: ${rule.active_ingredient}`);
    if (rule.dosage_per_acre) technical.push(`Dose/acre: ${rule.dosage_per_acre}`);
    if (rule.application_method) technical.push(`Application method: ${rule.application_method}`);
    if (rule.phi_days != null) technical.push(`PHI: ${rule.phi_days} days`);
  }
  if (rule.regulatory_status) technical.push(`Regulatory status: ${rule.regulatory_status}`);

  return {
    task_name: `${String(rule.category ?? domain).replace(/_/g, " ")} — ${String(stage.growth_stage || stage.stage_code || "stage").replace(/_/g, " ")}`.slice(0, 60),
    task_type: taskTypeForDomain(domain),
    task_description: actionText || (condition ? `Follow the validated rule when ${condition} is confirmed.` : "Follow the validated agronomic rule."),
    days_from_sowing: das,
    anchor_type: "STAGE",
    anchor_stage: stage.stage_code || stage.growth_stage,
    gdd_target: stage.gdd_min ?? null,
    stage_key: stage.stage_code,
    stage_uuid: stage.id,
    stage_name: stage.growth_stage,
    stage_order: Number(stage.das_min ?? 0),
    priority: Number(rule.priority ?? 50) >= 90 ? "critical" : Number(rule.priority ?? 50) >= 70 ? "high" : Number(rule.priority ?? 50) >= 40 ? "medium" : "low",
    weather_dependent: !!rule.weather_dependency || ["PEST", "DISEASE", "WEED", "PGR"].includes(domain),
    nutrient: domain === "NUTRIENT" ? condition || null : null,
    quantity: null,
    estimated_cost: rule.total_cost_estimated != null ? Number(rule.total_cost_estimated) : null,
    rule_ids: [ruleId],
    confidence: rule.confidence_score != null ? Number(rule.confidence_score) : null,
    source_refs: [{ table: "decision_rules", row_id: ruleId, source: rule.scientific_source != null ? String(rule.scientific_source) : null, authority: rule.icar_package != null ? String(rule.icar_package) : rule.university_source != null ? String(rule.university_source) : null, confidence: rule.confidence_score != null ? Number(rule.confidence_score) : null }],
    instructions: farmerInstructions(rule, status, areaAcres),
    precautions: Array.isArray(rule.contraindications) ? rule.contraindications.map(String).filter(Boolean) : [],
    technical_details: technical,
    resources: {
      requirement_semantics: status === "CONDITIONAL" ? "CONDITIONAL_RULE" : "RULE_ACTION",
      window: { from_das: das, to_das: toDas(stage, stage.das_max, transplantOffsetOf(stage, das)) ?? das, clock: String(stage.das_reference ?? "sowing") },
      watch_brief: status === "CONDITIONAL" ? watchBrief(rule) : null,
      planning_status: status,
      trigger_class: trigger || null,
      condition_code: condition || null,
      evidence_tier: rule.expert_approved ? "EXPERT_APPROVED" : rule.data_authority_rank != null ? `AUTHORITY_RANK_${rule.data_authority_rank}` : "DB_RULE",
      regulatory_status: rule.regulatory_status ?? null,
      verification_status: rule.verification_status ?? null,
      mutually_exclusive_with: rule.mutually_exclusive_with ?? [],
      sequence_after: rule.sequence_after ?? [],
      prerequisite_rule_ids: rule.prerequisite_rule_ids ?? [],
      enables_rule_ids: rule.enables_rule_ids ?? [],
      blocks_rule_ids: rule.blocks_rule_ids ?? [],
    },
  };
}

export async function buildAgronomicEvidencePack(supabase: SupabaseClient, inputs: ResolvedInputs, stages: StageRow[], existingTasks: BaselineTask[], leftOutRuleIds: readonly string[] = []): Promise<AgronomicEvidencePack> {
  const gaps: string[] = [];
  const candidates: HarnessCandidate[] = [];
  // Exclude only rules that already became a baseline ACTION task. Scouting tasks reference
  // OBSERVATION rule_ids as threshold text; that must not hide the treatment those rules carry.
  // 2026-12-28: a rule the baseline left out by its typed schedule settings is not added back here.
  const existingRuleIds = new Set([...leftOutRuleIds, ...existingTasks.filter((t) => t.task_type !== "monitoring").flatMap((t) => t.rule_ids)]);
  const transplantOffset = computeTransplantOffset(stages, inputs.sowingDate, inputs.transplantDate);
  const programmePresent = baselineCarriesFertilizerProgramme(existingTasks);

  const ruleQuery = await supabase.from("decision_rules")
    .select("rule_id,category,action_type,treatment_type,trigger_class,stage_applicable,condition_code,etl_threshold,etl_value_min,etl_value_max,etl_unit_type,active_ingredient,chemical_class,dosage_per_acre,water_volume_per_acre,application_method,phi_days,action_text,scientific_source,icar_package,university_source,confidence_score,priority,expert_approved,data_authority_rank,regulatory_status,verification_status,variety_applicable,cultivation_method_applicable,region_code,soil_type_applicable,climate_zone_applicable,weather_dependency,total_cost_estimated,organic_alternative,sequence_after,prerequisite_rule_ids,enables_rule_ids,blocks_rule_ids,mutually_exclusive_with,requires_field_action,canonical_status,is_safety_block,is_farmer_servable,schedule_role,is_programme_dose,crop_age_days_min,crop_age_days_max,expert_approved,chemical_class,phi_status,crop_cycle")
    .eq("is_active", true)
    .in("trigger_class", ["CONTEXT_SCHEDULE", "OBSERVATION"])
    .in("category", ["nutrition", "organic", "weed", "pest", "disease", "irrigation", "management", "physiology", "proactive_pest", "proactive_irrigation", "proactive_monitoring"])
    .or(`crop_code.ilike.${inputs.cropCode},crop_code.ilike.ALL`)
    .limit(2000);
  if (ruleQuery.error) gaps.push(`evidence_rule_query_failed:${ruleQuery.error.message}`);

  const rows = (ruleQuery.data || []) as Array<Record<string, unknown>>;
  const transplantClock = stagesUseTransplantClock(stages);
  // 2026-11-13: a nutrient input that waits on a diagnosis is CONDITIONAL (scouting), never a dated
  // dose — the same predicate the baseline uses, with the observation catalog's diagnostic flag.
  const diagnosticCodes = await getDiagnosticCodes(supabase, rows.map((r) => String(r.condition_code ?? "")));
  const isDiagnosticCode = (code: string) => diagnosticCodes?.has(code) === true;
  const applicable = rows
    .filter((r) => !r.is_safety_block && r.is_farmer_servable !== false)
    .filter((r) => !["invalid", "blocked", "deprecated"].includes(norm(r.canonical_status)))
    .filter((r) => varietyApplies(r.variety_applicable, inputs.varietyName))
    .filter((r) => methodApplies(r.cultivation_method_applicable, inputs))
    .filter((r) => regionApplies(r.region_code, inputs.regionCode))
    .filter((r) => ruleFitsCropCycle(r.crop_cycle, inputs.cropCycle ?? null));
  // 2026-12-24: the land's own university first (same rule as the baseline's field-action rules).
  const universityScope = await scopeRulesToUniversity(supabase, inputs.cropCode ?? "", inputs.universityCode, applicable);
  for (const s of universityScope.superseded) gaps.push(`evidence_rules_of_own_university_used:${inputs.universityCode}:${s.practice}:${s.count}`);
  const filtered = (universityScope.rows as Array<Record<string, unknown>>)
    .filter((r) => policyAllows(r, classifyRuleDomain(r.category) ?? "MANAGEMENT", inputs))
    .filter((r) => {
      const type = norm(r.action_type);
      return ["recommend", "apply_treatment", "release_biocontrol", "monitor", "urgent_action", "immediate_action"].includes(type);
    })
    .filter((r) => !existingRuleIds.has(String(r.rule_id)))
    // 2026-12-24: one dose authority — with the fertilizer programme on the calendar, a rule that
    // states the same standard N-P-K soil dose is not a second card (the baseline records the gap).
    .filter((r) => !(programmePresent && r.is_programme_dose === true))
    // 2026-12-24: same approval gate as the baseline for a rule that would become a dated card.
    .filter((r) => !datedRuleNeedsApproval(r))
    // 2026-11-13: a rule worded on the transplanting clock is not dated in a method without one.
    .filter((r) => {
      if (transplantClock || !isTransplantClockWording(r.action_text)) return true;
      gaps.push(`rule_wording_on_transplant_clock_not_applicable:${String(r.rule_id)}`);
      return false;
    })
    .sort((a, b) => Number(b.data_authority_rank ?? 0) - Number(a.data_authority_rank ?? 0) || Number(b.priority ?? 0) - Number(a.priority ?? 0) || String(a.rule_id).localeCompare(String(b.rule_id)));

  const byDomain = new Map<CandidateDomain, number>();
  let capped = false;
  for (const rule of filtered) {
    if (candidates.length >= MAX_RULE_CANDIDATES) { capped = true; break; }
    const domain = classifyRuleDomain(rule.category);
    if (!domain) continue;
    const count = byDomain.get(domain) ?? 0;
    if (count >= MAX_RULES_PER_DOMAIN) { capped = true; continue; }
    const matched = placeRuleCandidate(rule, stages, transplantOffset, domain === "HARVEST" || domain === "POST_HARVEST" ? "last" : "first");
    if (!matched) continue;
    if (matched.gap) gaps.push(matched.gap);
    const conditionalNutrient = isConditionalNutrientRule(rule, isDiagnosticCode);
    if (conditionalNutrient) gaps.push(`conditional_nutrient_requires_observation:${String(rule.rule_id)}`);
    const status = conditionalNutrient ? "CONDITIONAL" : statusForRule(rule.trigger_class, rule.action_type);
    const materializable = status !== "MONITOR" && status !== "CONDITIONAL" && rule.requires_field_action !== false;
    const task = ruleTask(rule, matched.stage, matched.das, domain, status, inputs.landAreaAcres ?? null);
    const id = `rule_${String(rule.rule_id).replace(/[^a-zA-Z0-9_]+/g, "_")}`;
    candidates.push({
      id, task, kind: "RULE_ACTION", domain, required: false,
      materializable, default_status: status,
      trigger_class: String(rule.trigger_class ?? "") || null,
      condition_code: String(rule.condition_code ?? "") || null,
      evidence: {
        rule_id: rule.rule_id, action_type: rule.action_type, treatment_type: rule.treatment_type,
        active_ingredient: rule.active_ingredient, dosage_per_acre: rule.dosage_per_acre,
        application_method: rule.application_method, phi_days: rule.phi_days,
        verification_status: rule.verification_status, expert_approved: rule.expert_approved,
        regulatory_status: rule.regulatory_status, data_authority_rank: rule.data_authority_rank,
        requires_field_action: rule.requires_field_action, farmer_servable: rule.is_farmer_servable,
        sequence_after: rule.sequence_after ?? [], prerequisite_rule_ids: rule.prerequisite_rule_ids ?? [],
        enables_rule_ids: rule.enables_rule_ids ?? [], blocks_rule_ids: rule.blocks_rule_ids ?? [],
        mutually_exclusive_with: rule.mutually_exclusive_with ?? [],
      },
    });
    byDomain.set(domain, count + 1);
  }

  const guidelineQuery = await supabase.from("crop_baseline_guidelines_v2")
    .select("id,crop_code,growth_stage,das_start,das_end,nitrogen_optimal,phosphorus_optimal,potassium_optimal,sulphur_optimal,zinc_optimal,iron_optimal,source_reference,variety_id,stage_master_id,das_authoritative")
    .ilike("crop_code", inputs.cropCode ?? "").eq("is_active", true).limit(MAX_GUIDELINE_ROWS);
  if (guidelineQuery.error) gaps.push(`guideline_evidence_query_failed:${guidelineQuery.error.message}`);

  const stageIds = new Set(stages.map((s) => s.id));
  for (const row of ((guidelineQuery.data || []) as Array<Record<string, unknown>>)) {
    if (row.stage_master_id && !stageIds.has(String(row.stage_master_id))) continue;
    if (row.variety_id && inputs.varietyId && String(row.variety_id) !== String(inputs.varietyId)) continue;
    const microAll = [["S", row.sulphur_optimal], ["Zn", row.zinc_optimal], ["Fe", row.iron_optimal]] as Array<[string, unknown]>;
    for (const [element, v] of microAll) if (v == null) gaps.push(`micronutrient_guideline_missing:${element}:${String(row.growth_stage ?? row.id)}`);
    // 0 = the guideline records no requirement at this stage (NOT_REQUIRED); only positive values are evidence.
    const micro = microAll.filter(([,v]) => v != null && Number.isFinite(Number(v)) && Number(v) > 0);
    if (!micro.length) continue;
    const stage = row.stage_master_id ? stages.find((s) => s.id === String(row.stage_master_id)) : null;
    if (!stage) continue;
    for (const [element,value] of micro) {
      candidates.push({
        id: `guideline_micro_${String(row.id).replace(/[^a-zA-Z0-9]+/g, "_")}_${element}`,
        kind: "GUIDELINE_EVIDENCE", domain: "MICRONUTRIENT", required: false, materializable: false,
        default_status: "INSUFFICIENT_DATA", trigger_class: null, condition_code: null,
        evidence: { source_table: "crop_baseline_guidelines_v2", row_id: row.id, stage_uuid: stage.id, stage_name: stage.growth_stage, element, guideline_value: Number(value), value_semantics: "STAGE_GUIDELINE_INDICATOR", source_reference: row.source_reference ?? null, das_authoritative: row.das_authoritative ?? null, warning: "Requirement indicator is not an application dose/form; no task is materialized from this evidence-only candidate." },
        task: {
          task_name: `${element} nutrient review — ${String(stage.growth_stage || "stage")}`.slice(0, 60), task_type: "micronutrient",
          task_description: `Review the ${element} requirement recorded for this crop stage using field/soil evidence before deciding on an application.`,
          days_from_sowing: toDas(stage, stage.das_min, transplantOffset) ?? 0, anchor_type: "STAGE",
          anchor_stage: stage.stage_code || stage.growth_stage, gdd_target: stage.gdd_min ?? null,
          stage_key: stage.stage_code, stage_uuid: stage.id, stage_name: stage.growth_stage,
          stage_order: Number(stage.das_min ?? 0), priority: "medium", weather_dependent: false,
          nutrient: element, quantity: null, estimated_cost: null, rule_ids: [], confidence: null,
          source_refs: [{table:"crop_baseline_guidelines_v2",row_id:String(row.id),source:String(row.source_reference ?? "") || null} as Provenance],
          instructions: [], precautions: [],
          technical_details: [`Guideline indicator: ${element}=${Number(value)}`, "Application dose/form not supplied by the guideline row."],
          resources: {requirement_semantics:"EVIDENCE_ONLY",planning_status:"INSUFFICIENT_DATA"},
        },
      });
    }
  }

  const domainSummary: AgronomicEvidencePack["domain_summary"] = {};
  for (const c of candidates) {
    const s = domainSummary[c.domain] ?? {candidates:0,actionable:0,evidence_only:0};
    s.candidates++; if (c.materializable) s.actionable++; else s.evidence_only++; domainSummary[c.domain]=s;
  }
  if (capped) gaps.push("evidence_pack_candidate_cap_reached");
  // Domain completeness: state explicitly which audited domains had no authoritative candidate.
  const audited: CandidateDomain[] = ["LAND_PREPARATION", "SEED_TREATMENT", "NUTRIENT", "MICRONUTRIENT", "ORGANIC_INPUT", "WEED", "PEST", "DISEASE", "PGR", "INTERCULTURAL", "POST_HARVEST"];
  const baselineTypes = new Set(existingTasks.map((t) => t.task_type));
  for (const d of audited) {
    const s = domainSummary[d];
    if (!s && !baselineTypes.has(taskTypeForDomain(d))) gaps.push(`NO_AUTHORITATIVE_RULE:${d}`);
    else if (s && s.actionable === 0 && d === "MICRONUTRIENT") gaps.push("micronutrient_dose_not_authoritative");
  }
  return {candidates,domain_summary:domainSummary,gaps};
}