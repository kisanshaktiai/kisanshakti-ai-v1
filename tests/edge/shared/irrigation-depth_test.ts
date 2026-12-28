/** 2026-12-29 — depth of one irrigation: stage depth, crop guide, field need, refill point, and the alert's litres and hours. */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { cropGuideDepth, oneIrrigation, refillPointMm, stageDepth } from "../../../supabase/functions/_shared/irrigation-depth.ts";
import { calculateIrrigationForLand } from "../../../supabase/functions/proactive-evaluator/irrigation.ts";
import { emptyDerived } from "../../../supabase/functions/proactive-evaluator/env-derived.ts";
import { BASIS_NET_REFILL, summarizeIrrigationEvents } from "../../../supabase/functions/weather/water-events.ts";

const surface = ["surface", "furrow", "manual"];
const rules = [
  { rule_id: "ANY", crop_code: "cropa", stage_applicable: ["tillering"], region_code: "IN-MH", crop_cycle: "plant", cultivation_method_applicable: ["any"], irrigation_method_applicable: surface, irrigation_depth_mm_min: 80, irrigation_depth_mm_max: 100, is_active: true },
  { rule_id: "NURSERY", crop_code: "cropa", stage_applicable: ["tillering"], region_code: "IN-MH", crop_cycle: "plant", cultivation_method_applicable: ["nursery"], irrigation_method_applicable: surface, irrigation_depth_mm_min: 60, irrigation_depth_mm_max: 60, is_active: true },
];
const land = { cropCode: "CropA", regionCode: "IN-MH", growthStage: "Tillering", cropCycle: "plant", cultivationMethod: "sett", irrigationType: "surface" };
const guide = { depth_mm: { cropa: [60, 100], cropb: [40, 70] }, states: { "IN-MH": { soils: ["black"], other_crops_mm: [60, 60], other_crops_except: ["cropa"], depth_mm: { cropc: [70, 80] } } }, max_single_irrigation_mm: 80, surface_methods: surface };

Deno.test("the stage depth is used only for the situation it was printed for", () => {
  assertEquals(stageDepth(rules, land)?.ruleId, "ANY");
  assertEquals(stageDepth(rules, { ...land, cultivationMethod: "nursery" })?.ruleId, "NURSERY");
  for (const other of [{ regionCode: "IN-KA" }, { cropCycle: "ratoon" }, { growthStage: "harvest" }, { irrigationType: "drip" }, { cropCode: null }]) assertEquals(stageDepth(rules, { ...land, ...other }), null);
  assertEquals(stageDepth(rules, { ...land, irrigationType: null })?.ruleId, "ANY"); // unknown method never hides it
});

Deno.test("own state for its soil first, then the national guide", () => {
  const g = (cropCode: string, regionCode = "IN-MH", soilType = "black") => cropGuideDepth(guide, { cropCode, regionCode, soilType });
  assertEquals([g("cropb"), g("cropc"), g("cropa")], [{ min: 60, max: 60 }, { min: 70, max: 80 }, { min: 60, max: 100 }]);
  assertEquals([g("cropb", "IN-MH", "red"), g("cropb", "IN-KA"), g("unknown", "IN-KA"), cropGuideDepth(null, { cropCode: "cropb", regionCode: null, soilType: null })], [{ min: 40, max: 70 }, { min: 40, max: 70 }, null, null]);
});

Deno.test("the field's need decides inside the printed range, and one run is never above it", () => {
  const f = (needNetMm: number, over = {}) => oneIrrigation({ needNetMm, efficiency: 0.5, surface: true, stage: { min: 80, max: 100 }, crop: null, maxSingleMm: 80, ...over });
  assertEquals([f(10)?.grossMm, f(45)?.grossMm, f(150)?.grossMm, f(0)], [80, 90, 100, null]);
  assertEquals([f(150, { stage: null })?.grossMm, f(20, { stage: null })?.grossMm, f(150, { stage: null, maxSingleMm: null })?.grossMm], [80, 40, 300]);
  assertEquals(f(20, { surface: false })?.basis, "field_need");
});

Deno.test("the refill point moves only where a stage depth is printed, and never above RAW", () => {
  assertEquals([refillPointMm(105, { min: 100, max: 120 }, 0.5, true), refillPointMm(30, { min: 100, max: 120 }, 0.5, true), refillPointMm(105, null, 0.5, true), refillPointMm(105, { min: 100, max: 120 }, 0.9, false)], [60, 30, 105, 105]);
});

// deno-lint-ignore no-explicit-any
const methods = { irrigation: { efficiency: { SURFACE: 0.5, DRIP: 0.9, default: 0.55 }, flow_rate_lph: { default: 20000 }, cycle_days: { DRIP: 1, default: 7 } }, urgency: null, infiltration: { min_actionable_depth_mm: 8 }, satWater: null, depthGuide: guide } as any;
// deno-lint-ignore no-explicit-any
const ctx = (over: any = {}, d: any = {}) => ({ derived: { ...emptyDerived(), root_depletion: 158, etc: 4.5, ...d }, weather: { temp: null }, ndvi: null, irrigation_type: "surface", area_acres: 0.875, crop_code: "cropa", region_code: "IN-MH", soil_type: "black", stage_depth_mm: { min: 100, max: 120 }, irrigation_setup: null, ...over });

Deno.test("the alert asks for one irrigation, the litres of the schedule card, and no hours without the farmer's pump", () => {
  const p = calculateIrrigationForLand(ctx(), methods)!;
  assertEquals([p.per_application_mm, p.water_liters_total, p.duration_hours, p.depth_basis], [120, 424900, null, "university_stage_depth"]);
  assertEquals(calculateIrrigationForLand(ctx({ irrigation_setup: { measured_discharge_lph: 42490 } }), methods)!.duration_hours, 10);
  assertEquals(calculateIrrigationForLand(ctx({ area_acres: null }), methods), null);
});

Deno.test("drip gives back the crop use since the last run, not the whole deficit", () => {
  assertEquals(calculateIrrigationForLand(ctx({ irrigation_type: "drip" }), methods)!.per_application_mm, 5);
  assertEquals(calculateIrrigationForLand(ctx({ irrigation_type: "drip" }, { etc: null }), methods), null);
});

Deno.test("water measured on the field counts at the method's efficiency; the refill answer is already net", () => {
  const s = (p: unknown, e: number | null) => summarizeIrrigationEvents([p], 1, e).irrigationMm;
  assertEquals([s({ applied_depth_mm: 60 }, 0.5), s({ applied_depth_mm: 60, basis: BASIS_NET_REFILL }, 0.5), s({ applied_depth_mm: 60 }, null)], [30, 60, 60]);
  assertEquals(Math.round(s({ volume_litres: 404685.64 }, 0.5)), 50);
});
