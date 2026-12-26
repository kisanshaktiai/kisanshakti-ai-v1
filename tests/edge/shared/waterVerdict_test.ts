import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { waterVerdict, type WaterVerdictInput } from "../../../supabase/functions/_shared/waterVerdict.ts";

// Kodoli Mala, 24 Dec 2026 (wheat): depletion 85.69 of RAW 56.18 mm, account unverified.
const dry: WaterVerdictInput = {
  soilModel: { asOf: "2026-12-24", ageDays: 0, maxAgeDays: 2, depletionMm: 85.69, rawMm: 56.18, tawMm: 102.1, verified: false },
  satelliteMoisture: { verdict: 0, basis: "no_change" },
  canopy: { vsExpected: "above", decisionGrade: true },
  stage: { moistureCritical: null },
  heat: { stressDegreeHours: 0 },
};
// Khari, 24 Dec 2026 (jowar): depletion 30.07 of RAW 53.78 mm.
const wet: WaterVerdictInput = { ...dry, soilModel: { ...dry.soilModel, depletionMm: 30.07, rawMm: 53.78, verified: true } };
const state = (v: ReturnType<typeof waterVerdict>, line: string) => v.evidence.find((e) => e.line === line)?.state;

Deno.test("no fresh soil water account: not known, never 'no stress'", () => {
  for (const soilModel of [
    { ...dry.soilModel, asOf: null, ageDays: null },
    { ...dry.soilModel, ageDays: 3 },
    { ...dry.soilModel, depletionMm: null },
    { ...dry.soilModel, rawMm: null },
  ]) {
    const v = waterVerdict({ ...dry, soilModel, satelliteMoisture: { verdict: 1, basis: "ndmi_fell" } });
    assertEquals([v.level, v.modelDry], ["NOT_KNOWN", null]);
  }
  assertEquals(waterVerdict({ ...dry, soilModel: { ...dry.soilModel, asOf: null, ageDays: null } }).gaps.includes("soil_water_account_missing"), true);
  assertEquals(waterVerdict({ ...dry, soilModel: { ...dry.soilModel, ageDays: 3 } }).gaps.includes("soil_water_account_stale"), true);
});

Deno.test("account says dry: the level follows the number of crop signs", () => {
  assertEquals(waterVerdict(dry).level, "WATCH");
  assertEquals(waterVerdict({ ...dry, satelliteMoisture: { verdict: 1, basis: "ndmi_fell" } }).level, "LIKELY_STRESS");
  assertEquals(waterVerdict({ ...dry, canopy: { vsExpected: "below", decisionGrade: true } }).level, "LIKELY_STRESS");
  const both = waterVerdict({ ...dry, satelliteMoisture: { verdict: 1, basis: "ndmi_fell" }, canopy: { vsExpected: "below", decisionGrade: true } });
  assertEquals([both.level, both.cropSigns, both.modelDry], ["CONFIRMED_STRESS", 2, true]);
});

Deno.test("account says dry but the satellite shows the canopy holding moisture or open water: check the field", () => {
  const v = waterVerdict({ ...dry, satelliteMoisture: { verdict: -1, basis: "canopy_moisture_held" }, canopy: { vsExpected: "below", decisionGrade: true } });
  assertEquals([v.level, state(v, "satellite_canopy_moisture")], ["CHECK_FIELD", "against_stress"]);
});

Deno.test("account says enough water: no stress, unless both crop signs show drying", () => {
  assertEquals(waterVerdict(wet).level, "NO_STRESS");
  assertEquals(waterVerdict({ ...wet, satelliteMoisture: { verdict: 1, basis: "ndmi_fell" } }).level, "NO_STRESS");
  assertEquals(waterVerdict({ ...wet, satelliteMoisture: { verdict: 1, basis: "ndmi_fell" }, canopy: { vsExpected: "below", decisionGrade: true } }).level, "CHECK_FIELD");
});

Deno.test("a canopy reading that is not decision grade is never counted", () => {
  const v = waterVerdict({ ...dry, canopy: { vsExpected: "below", decisionGrade: false } });
  assertEquals([v.level, v.cropSigns, state(v, "canopy_against_stage_range")], ["WATCH", 0, "no_basis"]);
  assertEquals(v.gaps.includes("canopy_not_decision_grade"), true);
});

Deno.test("a stage recorded as moisture-critical raises the priority of a stress level only", () => {
  assertEquals(waterVerdict({ ...dry, stage: { moistureCritical: true } }).highPriority, true);
  assertEquals(waterVerdict({ ...wet, stage: { moistureCritical: true } }).highPriority, false);
  assertEquals(waterVerdict({ ...dry, satelliteMoisture: { verdict: -1, basis: "open_water" }, stage: { moistureCritical: true } }).highPriority, false);
  const unknown = waterVerdict(dry);
  assertEquals([unknown.highPriority, unknown.gaps.includes("stage_moisture_sensitivity_not_recorded")], [false, true]);
});

Deno.test("what is missing is stated: unverified account, no satellite basis, no ground truth", () => {
  const v = waterVerdict(dry);
  for (const gap of ["soil_water_account_unverified_no_irrigation_on_record", "satellite_moisture_no_basis", "ground_truth_not_available"]) {
    assertEquals(v.gaps.includes(gap), true, gap);
  }
  assertEquals([state(v, "ground_truth"), state(v, "heat_demand")], ["not_available", "no_basis"]);
  assertEquals(state(waterVerdict({ ...dry, heat: { stressDegreeHours: 4.5 } }), "heat_demand"), "supports_stress");
});
