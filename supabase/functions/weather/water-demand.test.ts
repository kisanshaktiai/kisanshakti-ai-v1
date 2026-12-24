import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  depletionFractionForDay, kcClimateAdjusted, kcForGroundCover, kcFromEquation, kcFromPeriods, kcFromStages, rootDepthForDay, waterStressKs,
} from "./water-demand.ts";

const r2 = (n: number | null) => (n === null ? null : Math.round(n * 100) / 100);

Deno.test("FAO-56 Example 37: stress coefficient and the 10-day depletion run (tomato, TAW 160, p 0.40)", () => {
  // Printed columns: Dr start -> Ks -> ETc adj -> Dr end
  const printed = [[55.0, 1.00, 61.0], [61.0, 1.00, 67.0], [67.0, 0.97, 72.8], [72.8, 0.91, 78.3], [78.3, 0.85, 83.4],
    [83.4, 0.80, 88.2], [88.2, 0.75, 92.6], [92.6, 0.70, 96.9], [96.9, 0.66, 100.8], [100.8, 0.62, 104.5]];
  let dr = 55.0;
  for (const [start, ks, end] of printed) {
    assertEquals(Math.round(dr * 10) / 10, start);
    const k = waterStressKs(dr, 160, 0.40);
    assertEquals(r2(k), ks);
    dr = dr + k * 6.0; // ETc = 1.2 x 5.0
    assertEquals(Math.abs(dr - end) <= 0.11, true);
  }
});

Deno.test("FAO-56 Example 41 arithmetic: Eq. 98 gives 0.75 for fc 0.3, fc eff 0.4, h 2 m, full 1.15, min 0.15", () => {
  assertEquals(r2(kcForGroundCover(1.15, 0.15, 0.3, 2, 0.4)), 0.75);
});

Deno.test("ground cover never raises Kc above the curve; a full canopy leaves it unchanged; bare ground gives Kc min; 80% cover lowers it a little", () => {
  assertEquals(kcForGroundCover(1.2, 0.4, 1, 3), 1.2);
  assertEquals(r2(kcForGroundCover(1.2, 0.4, 0.8, 3)), 1.16); // 0.4 + 0.8 x 0.8^(1/4)
  assertEquals(r2(kcForGroundCover(1.2, 0.4, 0, 3)), 0.4);
  assertEquals(kcForGroundCover(0.4, 0.4, 0.2, 0.3), 0.4);
});

Deno.test("depletion fraction: table value at 5 mm/day, lower on a hot day, higher on a cool day, held to 0.1-0.8", () => {
  assertEquals(depletionFractionForDay(0.65, 5), 0.65);
  assertEquals(r2(depletionFractionForDay(0.65, 8)), 0.53);
  assertEquals(r2(depletionFractionForDay(0.65, 2)), 0.77);
  assertEquals(depletionFractionForDay(0.65, 0.5), 0.8);
  assertEquals(depletionFractionForDay(0.20, 9), 0.1);
});

Deno.test("Eq. 62: no change at the standard climate; higher in a dry windy climate, lower in a humid calm one", () => {
  assertEquals(kcClimateAdjusted(1.25, 2, 45, 3), 1.25);
  assertEquals(r2(kcClimateAdjusted(1.25, 4, 25, 3)), 1.41);
  assertEquals(r2(kcClimateAdjusted(1.25, 1, 70, 3)), 1.11);
});

Deno.test("FAO stage curve: wheat, India (15/25/50/30 days; 0.3, 1.15, 0.33)", () => {
  const wheat = { kcIni: 0.3, kcMid: 1.15, kcEnd: 0.33, lIni: 15, lDev: 25, lMid: 50, lLate: 30 };
  assertEquals(kcFromStages(wheat, 6), 0.3);
  assertEquals(r2(kcFromStages(wheat, 23)), 0.57);
  assertEquals(kcFromStages(wheat, 60), 1.15);
  assertEquals(r2(kcFromStages(wheat, 105)), 0.74);
  assertEquals(kcFromStages(wheat, 121), null);
});

Deno.test("MPKV suru ratoon: the equation reproduces the printed weekly table", () => {
  const eq = [23.38, -59.18, 52.65, -21.23, 4.784, 0.426];
  assertEquals(r2(kcFromEquation(eq, 182, 364)), 1.12); // table week 26 = 1.12
  assertEquals(kcFromEquation(eq, 400, 364), null);
  assertEquals(kcFromPeriods([{ unit: "week", start: 26, end: 26, kc: 1.12 }], 180), 1.12);
  assertEquals(kcFromPeriods([{ unit: "day", start: 0, end: 40, kc: 0.4 }, { unit: "day", start: 41, end: 50, kc: 0.31 }], 45), 0.31);
});

Deno.test("an equation that dips below zero near planting returns no Kc", () => {
  assertEquals(kcFromEquation([-4.695, 5.566, -0.360], 5, 360), null);
});

Deno.test("FAO-56 Annex 8, Eq. 8-3: root depth grows from Zr min at planting to Zr max at the start of mid-season", () => {
  // wheat: Zr max 1.0 m (Table 22 lower bound), mid-season starts day 40 (15 + 25)
  assertEquals(rootDepthForDay(0.15, 1.0, 0, 40), 0.15);
  assertEquals(r2(rootDepthForDay(0.15, 1.0, 10, 40)), 0.36); // 0.15 + 0.85 x 10/40 = 0.3625
  assertEquals(rootDepthForDay(0.15, 1.0, 40, 40), 1.0);
  assertEquals(rootDepthForDay(0.15, 1.0, 90, 40), 1.0);
  assertEquals(rootDepthForDay(0.15, 0.1, 5, 40), 0.1); // a crop shallower than Zr min keeps its own depth
  assertEquals(rootDepthForDay(0.15, 1.0, -1, 40), null);
  assertEquals(rootDepthForDay(0.15, 1.0, 5, 0), null);
});
