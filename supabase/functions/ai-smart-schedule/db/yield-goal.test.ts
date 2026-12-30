import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { applyYieldGoal, doseForGoal, equationsForField, sanitizeYieldGoal, type YieldEquationRow } from "./yield-goal.ts";
import type { FertilizerPlan } from "./agronomy-repo.ts";

// The printed pre-seasonal equation; the expected figures are the printed dose table for 20 t manure.
const row: YieldEquationRow = {
  id: "e1", crop_code: "a", region_code: "IN-MH", season: "s1", crop_cycle: "plant", irrigation_type: null, variety_id: null, targets_t_ha: [175, 200],
  n_target: 4.03, n_soil: 1.43, n_manure: 3.81, p_target: 1.23, p_soil: 2.44, p_manure: 1.83, k_target: 2.26, k_soil: 0.55, k_manure: 1.4,
  soil_n_min: 160, soil_p_min: 10, soil_k_min: 250, dose_fraction: 1, source: "book", authority: null,
};
const goal = (n: number, p: number, k: number) => ({ row, targetTHa: 200, soil: { n, p, k } });
const field = { cropCode: "A", regionCode: "IN-MH", season: "s1", cropCycle: "plant", irrigationType: "surface", varietyId: "v1" };

Deno.test("the printed dose table is met", () => {
  assertEquals(doseForGoal(goal(160, 10, 250), 20), { n: 501, p: 185, k: 286 });
  assertEquals(doseForGoal(goal(320, 20, 400), 20), { n: 272, p: 161, k: 204 });
});
Deno.test("a soil poorer than the poorest printed one does not raise the dose; a rich soil never gives a negative dose", () => {
  assertEquals(doseForGoal(goal(20, 1, 30), 20), doseForGoal(goal(160, 10, 250), 20));
  assertEquals(doseForGoal(goal(900, 190, 1900), 20), { n: 0, p: 0, k: 0 });
});
Deno.test("an equation is offered only where everything it names fits the field", () => {
  assertEquals(equationsForField([row], field).length, 1);
  assertEquals(equationsForField([row], { ...field, season: "s2" }).length, 0);
  assertEquals(equationsForField([{ ...row, irrigation_type: "drip" }], field).length, 0);
  assertEquals(equationsForField([{ ...row, variety_id: "v2" }], field).length, 0);
});
Deno.test("an answer without all three soil figures is not used", () => {
  assertEquals(sanitizeYieldGoal({ equationId: "e1", targetTHa: 200, soilN: 200, soilP: 15 }), null);
  assertEquals(sanitizeYieldGoal({ equationId: "e1", targetTHa: 200, soilN: 200, soilP: 15, soilK: 99999 }), null);
});
Deno.test("the drip periods add up to the goal's dose and keep their shares", () => {
  const p = (N: number, P2O5: number, K2O: number) => ({ week_from: 1, week_to: 4, doses: 4, N, P2O5, K2O, interval_days: 7, in_soil: false });
  const plan = { n_kg_ha: 340, p2o5_kg_ha: 170, k2o_kg_ha: 170, splits: [{ das: 0, nutrient: "N", percent: 100 }], gaps: [], cultivation_context: null, basis: {}, provenance: { table: "t", row_id: "1", source: "x" }, manure: { tPerHa: 20, note: null },
    fertigation: { source: "x", note: "half dose", periods: [p(10, 5, 0), p(30, 15, 20)] } } as unknown as FertilizerPlan;
  const out = applyYieldGoal(plan, goal(160, 10, 250)), periods = out.fertigation!.periods;
  assertEquals(Math.round((periods[0].N + periods[1].N) * 2.47105), 501);
  assertEquals(Math.round(periods[1].N / periods[0].N), 3);
  assertEquals(out.fertigation!.note, null);
  assertEquals(out.splits, plan.splits);
});
