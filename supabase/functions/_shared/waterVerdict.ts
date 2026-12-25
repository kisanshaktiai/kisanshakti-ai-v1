/**
 * waterVerdict.ts — ONE WATER VERDICT FOR A FIELD, one definition for every edge function.
 *
 * CHANGE LOG (newest first)
 * 2026-12-25 UTC — created. Before this each surface judged water its own way: the land screen read the
 *   soil water account alone, the alert added a satellite cross-check, and the weather card labelled
 *   "water stress" from one day's weather. They could contradict each other on the same field.
 *
 * WHAT IT ANSWERS
 *   "Is this crop short of water, and how sure are we?" The amount of water is a separate answer and is
 *   not decided here: it stays the soil water account's root-zone depletion (FAO-56).
 *
 * METHOD — cause first, then proof on the crop (the pattern of the Government of India Manual for
 * Drought Management 2016: a cause trigger, then impact indicators, then a field check; no single
 * indicator decides).
 *   Cause   : the soil water account says the readily available water is used up (depletion > RAW).
 *   Proof   : independent signs on the crop itself —
 *             (a) satellite canopy moisture fell (SAT_WATER_CORROBORATION verdict 1),
 *             (b) the canopy is below the range expected for the crop's stage (decision-grade pass only).
 *   Against : the satellite shows the canopy holding its moisture, or open water on the field (verdict -1).
 *
 * LEVELS
 *   NOT_KNOWN        no fresh soil water account for the field — never shown as "no shortage".
 *   NO_STRESS        the account says enough water and the crop does not say otherwise.
 *   WATCH            the account says dry; no sign on the crop yet.
 *   LIKELY_STRESS    the account says dry and one crop sign agrees.
 *   CONFIRMED_STRESS the account says dry and both crop signs agree.
 *   CHECK_FIELD      the account and the crop disagree — the farmer must feel the soil.
 *
 * INVARIANTS
 * - Pure. No database client, no clock, no threshold of its own: every test it combines was already
 *   decided by an approved method (the account's RAW test, SAT_WATER_CORROBORATION, the stage band,
 *   crop_stage_master.is_moisture_critical). A new number does not belong in this file.
 * - An evidence line that has no data says so (not_available / no_basis) and adds a gap; it is never
 *   counted for or against.
 */

export const WATER_VERDICT_METHOD = "WATER_VERDICT_EVIDENCE@1.0";

export type WaterLevel = "NOT_KNOWN" | "NO_STRESS" | "WATCH" | "LIKELY_STRESS" | "CONFIRMED_STRESS" | "CHECK_FIELD";
export type EvidenceState = "supports_stress" | "against_stress" | "no_basis" | "not_available";

export interface WaterVerdictInput {
  /** The FAO-56 soil water account for the field (land_weather_state). */
  soilModel: {
    asOf: string | null;
    ageDays: number | null;
    maxAgeDays: number;
    depletionMm: number | null;
    rawMm: number | null;
    tawMm: number | null;
    /** false = the account sat at its ceiling with no irrigation on record (isWaterStateVerified). */
    verified: boolean | null;
  };
  /** SAT_WATER_CORROBORATION: 1 canopy moisture fell, -1 held / rose / open water, 0 or null no basis. */
  satelliteMoisture: { verdict: number | null; basis: string | null };
  /** Canopy against the range expected for the stage; counted only on a decision-grade pass. */
  canopy: { vsExpected: string | null; decisionGrade: boolean };
  /** crop_stage_master.is_moisture_critical for the field's current stage; null = not recorded. */
  stage: { moistureCritical: boolean | null };
  /** Heat-stress degree-hours of the day (approved crop thresholds); supporting demand evidence only. */
  heat: { stressDegreeHours: number | null };
}

export interface EvidenceLine { line: string; state: EvidenceState; detail: Record<string, unknown> }

export interface WaterVerdict {
  level: WaterLevel;
  /** true when the account says the readily available water is used up; null when it is not known. */
  modelDry: boolean | null;
  /** How many independent crop signs support stress (0-2). */
  cropSigns: number;
  /** A stress level reached in a stage recorded as moisture-critical. */
  highPriority: boolean;
  evidence: EvidenceLine[];
  gaps: string[];
  method: string;
}

const finite = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);

export function waterVerdict(i: WaterVerdictInput): WaterVerdict {
  const gaps: string[] = [];
  const evidence: EvidenceLine[] = [];
  const m = i.soilModel;

  const fresh = !!m.asOf && finite(m.ageDays) && m.ageDays <= m.maxAgeDays;
  const modelKnown = fresh && finite(m.depletionMm) && finite(m.rawMm);
  // Same test as the account's own decision (weather/water-events.ts rootZoneIrrigationDecision).
  const modelDry: boolean | null = modelKnown ? (m.depletionMm as number) > (m.rawMm as number) : null;
  if (!m.asOf) gaps.push("soil_water_account_missing");
  else if (!fresh) gaps.push("soil_water_account_stale");
  else if (!modelKnown) gaps.push("soil_water_account_incomplete");
  if (modelKnown && m.verified === false) gaps.push("soil_water_account_unverified_no_irrigation_on_record");
  evidence.push({
    line: "soil_water_account",
    state: modelDry === null ? "not_available" : modelDry ? "supports_stress" : "against_stress",
    detail: { as_of: m.asOf, depletion_mm: m.depletionMm, raw_mm: m.rawMm, taw_mm: m.tawMm, verified: m.verified },
  });

  const sat = i.satelliteMoisture.verdict;
  const satFell = sat === 1;
  const satAgainst = sat === -1;
  if (!satFell && !satAgainst) gaps.push("satellite_moisture_no_basis");
  evidence.push({
    line: "satellite_canopy_moisture",
    state: satFell ? "supports_stress" : satAgainst ? "against_stress" : "no_basis",
    detail: { verdict: sat, basis: i.satelliteMoisture.basis },
  });

  const position = String(i.canopy.vsExpected ?? "").toLowerCase();
  const canopyUsable = i.canopy.decisionGrade && position !== "";
  const canopyBelow = canopyUsable && position === "below";
  if (!canopyUsable) gaps.push("canopy_not_decision_grade");
  evidence.push({
    line: "canopy_against_stage_range",
    state: !canopyUsable ? "no_basis" : canopyBelow ? "supports_stress" : "against_stress",
    detail: { vs_expected: i.canopy.vsExpected, decision_grade: i.canopy.decisionGrade },
  });

  if (i.stage.moistureCritical === null) gaps.push("stage_moisture_sensitivity_not_recorded");
  evidence.push({
    line: "stage_moisture_sensitivity",
    state: i.stage.moistureCritical === null ? "not_available" : i.stage.moistureCritical ? "supports_stress" : "no_basis",
    detail: { moisture_critical: i.stage.moistureCritical },
  });

  evidence.push({
    line: "heat_demand",
    state: !finite(i.heat.stressDegreeHours) ? "not_available" : i.heat.stressDegreeHours > 0 ? "supports_stress" : "no_basis",
    detail: { heat_stress_degree_hours: i.heat.stressDegreeHours },
  });

  // No soil moisture reading and no farmer field check is stored anywhere yet.
  evidence.push({ line: "ground_truth", state: "not_available", detail: {} });
  gaps.push("ground_truth_not_available");

  const cropSigns = (satFell ? 1 : 0) + (canopyBelow ? 1 : 0);
  let level: WaterLevel;
  if (modelDry === null) level = "NOT_KNOWN";
  else if (modelDry) {
    level = satAgainst ? "CHECK_FIELD" : cropSigns === 0 ? "WATCH" : cropSigns === 1 ? "LIKELY_STRESS" : "CONFIRMED_STRESS";
  } else {
    // The account says enough water. Two crop signs of drying against it is a disagreement, not "no stress".
    level = cropSigns === 2 ? "CHECK_FIELD" : "NO_STRESS";
  }

  const stressed = level === "WATCH" || level === "LIKELY_STRESS" || level === "CONFIRMED_STRESS";
  return {
    level, modelDry, cropSigns,
    highPriority: stressed && i.stage.moistureCritical === true,
    evidence, gaps, method: WATER_VERDICT_METHOD,
  };
}
