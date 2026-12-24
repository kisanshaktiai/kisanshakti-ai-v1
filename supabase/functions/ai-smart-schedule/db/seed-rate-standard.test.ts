// Run: deno test supabase/functions/ai-smart-schedule/db/seed-rate-standard.test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { selectSeedRateStandard } from "./seed-rate-standard.ts";

const familyOf = (v: unknown) => (String(v ?? "").toLowerCase().includes("hybrid") && !String(v).toLowerCase().includes("non") ? "hybrid" : "non_hybrid");
const rows = [
  { id: "1-any", region_code: "IN-XX", sowing_class: null, water_regime: null, seed_rate_variety_type: null },
  { id: "2-timely", region_code: "IN-XX", sowing_class: "timely", water_regime: "irrigated", seed_rate_variety_type: null },
  { id: "3-late", region_code: "IN-XX", sowing_class: "late", water_regime: "irrigated", seed_rate_variety_type: null },
  { id: "4-rainfed", region_code: "IN-XX", sowing_class: null, water_regime: "rainfed", seed_rate_variety_type: null },
  { id: "5-other-state", region_code: "IN-YY", sowing_class: "late", water_regime: "irrigated", seed_rate_variety_type: null },
];
const pick = (ctx: Record<string, unknown>) => selectSeedRateStandard(rows, { family: "non_hybrid", familyOf, regionCode: "IN-XX", ...ctx })?.id ?? null;

Deno.test("the rate written for the land's own sowing class and water regime is used", () => {
  assertEquals(pick({ sowingClass: "late", waterRegime: "irrigated" }), "3-late");
  assertEquals(pick({ sowingClass: "timely", waterRegime: "irrigated" }), "2-timely");
  assertEquals(pick({ sowingClass: "timely", waterRegime: "rainfed" }), "4-rainfed");
});

Deno.test("sowing class not known: a rate written for one class is not guessed; the general rate serves", () => {
  assertEquals(pick({ sowingClass: null, waterRegime: "irrigated" }), "1-any");
  assertEquals(pick({}), "1-any");
});

Deno.test("another state's rate is never used; a land with no state behaves as before", () => {
  assertEquals(selectSeedRateStandard([rows[4]], { family: "non_hybrid", familyOf, regionCode: "IN-XX", sowingClass: "late", waterRegime: "irrigated" }), null);
  assertEquals(selectSeedRateStandard([rows[4]], { family: "non_hybrid", familyOf, regionCode: null, sowingClass: "late", waterRegime: "irrigated" })?.id, "5-other-state");
});

Deno.test("rows written before these columns existed are picked exactly as before (family, then catch-all)", () => {
  const old = [{ id: "a", seed_rate_variety_type: "hybrid" }, { id: "b", seed_rate_variety_type: null }];
  assertEquals(selectSeedRateStandard(old, { family: "hybrid", familyOf, regionCode: "IN-XX", sowingClass: "late" })?.id, "a");
  assertEquals(selectSeedRateStandard(old, { family: "non_hybrid", familyOf, regionCode: "IN-XX", sowingClass: "late" })?.id, "b");
  assertEquals(selectSeedRateStandard([], { family: "hybrid", familyOf }), null);
});

Deno.test("own university's rate before the state-wide one, among rows that fit equally", () => {
  const two = [{ id: "1-state", region_code: "IN-XX", sowing_class: "late" }, { id: "2-own", region_code: "IN-XX", sowing_class: "late", university_code: "UNI_A" }, { id: "3-other", region_code: "IN-XX", sowing_class: "late", university_code: "UNI_B" }];
  assertEquals(selectSeedRateStandard(two, { family: "non_hybrid", familyOf, regionCode: "IN-XX", sowingClass: "late", universityCode: "UNI_A" })?.id, "2-own");
  assertEquals(selectSeedRateStandard(two, { family: "non_hybrid", familyOf, regionCode: "IN-XX", sowingClass: "late", universityCode: "UNI_C" })?.id, "1-state");
});
