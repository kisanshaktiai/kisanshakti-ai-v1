// 2026-12-29 — the schedule faults found in the replay of 24 crops.
import { assertEquals } from "https://deno.land/std@0.208.0/assert/mod.ts";
import { fitHarvestToVariety, ruleFitsCropCycle, type StageRow } from "../../../supabase/functions/ai-smart-schedule/db/agronomy-repo.ts";
import { plainDigits } from "../../../supabase/functions/ai-smart-schedule/generator/compose-farmer-text.ts";
import { labelPlantingClock } from "../../../supabase/functions/ai-smart-schedule/generator/timeline-integrity.ts";

const stage = (growth_stage: string, das_min: number, das_max: number, extra: Record<string, unknown> = {}) =>
  ({ stage_uuid: growth_stage, stage_code: growth_stage, growth_stage, das_min, das_max, das_reference: "sowing", clock_reference: "sowing", ...extra }) as unknown as StageRow;
const GRAPH = [stage("vegetative", 25, 44), stage("pod_filling", 100, 124), stage("maturity", 125, 139), stage("harvest", 140, 150)];
const at = (rows: StageRow[], s: string) => rows.find((r) => r.growth_stage === s);

Deno.test("a variety ripe before the harvest stage of the crop keeps its harvest", () => {
  const out = fitHarvestToVariety(GRAPH, { min: 110, max: 115, reference: "sowing", tier: "official" });
  assertEquals([at(out, "harvest")?.das_min, at(out, "harvest")?.das_max], [110, 115]);
  assertEquals(at(out, "maturity"), undefined);
  assertEquals(at(out, "pod_filling")?.das_max, 109);
  assertEquals(at(out, "vegetative")?.das_max, 44);
});
Deno.test("the stage calendar is left alone when the duration is unverified, fits, or counts on another clock", () => {
  assertEquals(fitHarvestToVariety(GRAPH, { min: 140, max: 145, reference: "sowing", tier: "official" }), GRAPH);
  assertEquals(fitHarvestToVariety(GRAPH, { min: 110, max: 115, reference: "sowing", tier: "unverified" }), GRAPH);
  assertEquals(fitHarvestToVariety(GRAPH, { min: 110, max: 115, reference: "transplanting", tier: "official" }), GRAPH);
  assertEquals(fitHarvestToVariety(GRAPH, null), GRAPH);
});
Deno.test("a rule for the ratoon crop stays off a planted crop, and the other way round", () => {
  assertEquals([ruleFitsCropCycle("ratoon", "plant"), ruleFitsCropCycle("plant", "ratoon"), ruleFitsCropCycle("ratoon", "ratoon"), ruleFitsCropCycle("all", "ratoon"), ruleFitsCropCycle(null, "plant")], [false, false, true, true, true]);
});
Deno.test("digits of every Indian script are read as numbers by the fact check", () => {
  for (const zero of [0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66]) {
    assertEquals(plainDigits([9, 5, 1, 8].map((d) => String.fromCodePoint(zero + d)).join("")), "9518");
  }
  assertEquals(plainDigits("95.18 kg"), "95.18 kg");
});
Deno.test("a crop planted as cuttings is not told to use certified seed; a seed crop is left alone", () => {
  const line = "Start the crop using certified seed of this variety; the seed quantity is pending verification for this crop, variety and method.";
  const card = () => [{ task_description: line, instructions: [] }] as unknown as Parameters<typeof labelPlantingClock>[0];
  const cut = card(), seed = card();
  labelPlantingClock(cut, "cutting", false); labelPlantingClock(seed, "seed", false);
  assertEquals(cut[0].task_description, "Start the crop using healthy cuttings of this variety. The number you need follows from the distance between rows and plants.");
  assertEquals(seed[0].task_description, line);
});
