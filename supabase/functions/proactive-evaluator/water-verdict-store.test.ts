/**
 * 2026-12-25 — the stored water verdict, from run contexts that mirror live rows of 24 Dec 2026:
 * Kodoli Mala (wheat, depletion 85.69 of RAW 56.18 mm, 0.5 acre flood) and Khari (jowar, 30.07 of 53.78 mm).
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { emptyDerived } from "./env-derived.ts";
import { recordWaterVerdicts, verdictForLand, type WaterVerdictContext } from "./water-verdict-store.ts";

const TODAY = "2026-12-24";
const sat = (verdict: number, basis: string) => ({ verdict, basis, ndmi: null, ndmi_previous: null, ndmi_drop: null, pass_gap_days: null, surface_water_p90: null, surface_water_date: null, ndmi_recent: null, ndmi_baseline_max: null, ndmi_baseline_passes: null, ndmi_shortfall: null });
const kodoli: WaterVerdictContext = {
  land_id: "L1", farmer_id: "F", tenant_id: "T", crop_code: "wheat", weather: { temp: 27 }, ndvi: 0.46,
  ndvi_evidence: { is_fresh: 1, evidence_rank: 2 }, irrigation_type: "flood", area_acres: 0.5,
  derived: { ...emptyDerived(), as_of: TODAY, root_depletion: 85.69, raw_mm: 56.18, taw_mm: 102.1, swsi: 0.62, water_state_verified: false, heat_stress_dh: 0 },
  satellite_water: sat(1, "ndmi_fell"),
};
const khari: WaterVerdictContext = { ...kodoli, land_id: "L2", crop_code: "jowar", derived: { ...kodoli.derived, root_depletion: 30.07, raw_mm: 53.78, water_state_verified: true }, satellite_water: sat(0, "no_change") };
const methods = {
  irrigation: { efficiency: { FLOOD: 0.45, default: 0.55 }, flow_rate_lph: { FLOOD: 30000, default: 20000 }, cycle_days: { default: 7 } },
  urgency: null, infiltration: { min_actionable_depth_mm: 8 }, satWater: { min_evidence_rank: 1 },
  depthGuide: { depth_mm: { wheat: [40, 70] }, max_single_irrigation_mm: 80, surface_methods: ['flood', 'surface'] },
// deno-lint-ignore no-explicit-any
} as any;

function fakeDb(tables: Record<string, unknown[]>, failUpsert = false) {
  const written: Record<string, unknown>[] = [];
  const chain = (rows: unknown[]) => {
    // deno-lint-ignore no-explicit-any
    const q: any = { select: () => q, in: () => q, gte: () => q, order: () => q, then: (ok: (v: unknown) => unknown) => ok({ data: rows, error: null }) };
    return q;
  };
  return {
    written,
    db: { from: (t: string) => ({ ...chain(tables[t] ?? []), upsert: (rows: Record<string, unknown>[]) => { if (failUpsert) return Promise.resolve({ error: { message: "relation does not exist" } }); written.push(...rows); return Promise.resolve({ error: null }); } }) },
  };
}

Deno.test("one verdict per land with a crop: level, evidence and the amount of water", async () => {
  const { db, written } = fakeDb({
    land_farm_state: [
      { land_id: "L1", state_date: TODAY, stage_uuid: "S1", canopy: { vs_expected: "below" } },
      { land_id: "L2", state_date: TODAY, stage_uuid: "S2", canopy: { vs_expected: "within" } },
    ],
    crop_stage_master: [{ id: "S1", is_moisture_critical: true }, { id: "S2", is_moisture_critical: null }],
  });
  const n = await recordWaterVerdicts(db, TODAY, [kodoli, khari, { ...khari, land_id: "L3", crop_code: null }], methods, 2);
  assertEquals([n, written.length], [2, 2]);
  const a = written.find((r) => r.land_id === "L1")!;
  assertEquals([a.level, a.crop_signs, a.model_dry, a.high_priority, a.verdict_date, a.engine_as_of], ["CONFIRMED_STRESS", 2, true, true, TODAY, TODAY]);
  // The need is 85.69 / 0.45 = 190 mm; one irrigation of wheat is at most 70 mm: 70 x 4046.86 x 0.5 acre.
  const q = a.quantity as Record<string, unknown>;
  assertEquals([q.water_liters_per_acre, q.water_liters_total, q.method, q.per_application_mm, q.duration_hours], [283300, 141600, "FLOOD", 70, null]);
  const b = written.find((r) => r.land_id === "L2")!;
  assertEquals([b.level, b.model_dry, b.quantity, b.high_priority], ["NO_STRESS", false, null, false]);
});

Deno.test("no farm state for the land: the canopy and stage lines have no data, the level rests on the rest", () => {
  const v = verdictForLand(kodoli, null, TODAY, 2, 1);
  assertEquals([v.level, v.cropSigns, v.highPriority], ["LIKELY_STRESS", 1, false]);
  assertEquals(v.gaps.includes("canopy_not_decision_grade") && v.gaps.includes("stage_moisture_sensitivity_not_recorded"), true);
});

Deno.test("a pass below the accepted quality, or no approved quality limit, never counts the canopy", () => {
  const below = { canopyVsExpected: "below", moistureCritical: null };
  assertEquals(verdictForLand({ ...kodoli, ndvi_evidence: { is_fresh: 1, evidence_rank: 0 } }, below, TODAY, 2, 1).cropSigns, 1);
  assertEquals(verdictForLand({ ...kodoli, ndvi_evidence: { is_fresh: 0, evidence_rank: 3 } }, below, TODAY, 2, 1).cropSigns, 1);
  assertEquals(verdictForLand(kodoli, below, TODAY, 2, null).cropSigns, 1);
  assertEquals(verdictForLand(kodoli, below, TODAY, 2, 1).cropSigns, 2);
});

Deno.test("an old soil water account is not today's state", () => {
  assertEquals(verdictForLand({ ...kodoli, derived: { ...kodoli.derived, as_of: "2026-12-20" } }, null, TODAY, 2, 1).level, "NOT_KNOWN");
});

Deno.test("the table is not there yet: nothing is stored and the run goes on", async () => {
  const { db, written } = fakeDb({}, true);
  assertEquals([await recordWaterVerdicts(db, TODAY, [kodoli], methods, 2), written.length], [0, 0]);
});
