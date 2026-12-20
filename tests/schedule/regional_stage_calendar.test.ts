// Regional stage calendar (crop_stage_regional_window) applied to the crop-level stage graph (2026-12-20).
// crop_stage_master holds one calendar per crop with no region. These tests run the real production
// function on graphs shaped like live rows; the function has no crop-specific branch.
import { describe, expect, it } from "vitest";
import { applyRegionalStageWindows, applyVarietyStageWindows, regionalStageScope, regionalStagesNotPublished, type RegionalStageWindow, type StageRow } from "../../supabase/functions/ai-smart-schedule/db/agronomy-repo";
import { resolveInputs } from "../../supabase/functions/ai-smart-schedule/db/resolve-inputs";
import { fakeSupabase } from "./fixtures/fake-supabase";

const st = (id: string, growth: string, min: number, max: number): StageRow => ({ id, crop_code: "x", growth_stage: growth, stage_code: `X_${growth.toUpperCase()}`, das_min: min, das_max: max, das_reference: "sowing", clock_reference: "sowing", gdd_min: null, gdd_max: null, base_temperature_c: null, cultivation_method: "direct_seeded", crop_cycle: "universal", is_moisture_critical: null, kc_coefficient: null, boundary_grace_days: null });
const graph = [st("g", "germination", 0, 9), st("t", "tillering", 25, 49), st("j", "jointing", 50, 69), st("b", "booting", 70, 84), st("f", "flowering", 95, 104), st("h", "harvest", 145, 160)];
const rw = (stage: string, o: Partial<RegionalStageWindow> = {}): RegionalStageWindow => ({ id: `r-${stage}`, stage_uuid: stage, region_code: "IN-MH", cultivation_method: null, season: null, window_class: null, water_regime: "any", stage_present: true, das_min_override: null, das_max_override: null, das_reference: "sowing", source_code: "SRC", ...o });
const regional = [rw("t", { das_min_override: 25, das_max_override: 44 }), rw("j", { das_min_override: 45, das_max_override: 59 }), rw("b", { stage_present: false }), rw("f", { das_min_override: 60, das_max_override: 79 }), rw("h", { das_min_override: 102, das_max_override: 122 })];
const scope = { regionCode: "IN-MH", waterRegime: "irrigated", season: "rabi", sowingClass: "timely" };
const days = (rows: StageRow[]) => Object.fromEntries(rows.map((r) => [r.growth_stage, `${r.das_min}-${r.das_max}`]));

describe("regional stage calendar", () => {
  it("replaces the window of the same stage row and leaves unlisted stages as they are", () => {
    const out = applyRegionalStageWindows(graph, regional, "direct_seeded", scope);
    expect(days(out)).toEqual({ germination: "0-9", tillering: "25-44", jointing: "45-59", flowering: "60-79", harvest: "102-122" });
    expect(out.find((r) => r.id === "f")?.regional_window_source).toBe("SRC");
    expect(out.find((r) => r.id === "g")?.regional_window_source).toBeUndefined();
    expect(out.map((r) => r.id)).toEqual(["g", "t", "j", "f", "h"]);
  });
  it("a stage the region's source does not print is taken out of that calendar, and reported", () => {
    const out = applyRegionalStageWindows(graph, regional, "direct_seeded", scope);
    expect(out.some((r) => r.id === "b")).toBe(false);
    expect(regionalStagesNotPublished(graph, out)).toEqual(["X_BOOTING"]);
  });
  it("another state, no region, or no rows: the graph is returned unchanged", () => {
    expect(applyRegionalStageWindows(graph, regional, "direct_seeded", { ...scope, regionCode: "IN-KA" })).toBe(graph);
    expect(applyRegionalStageWindows(graph, regional, "direct_seeded", null)).toBe(graph);
    expect(applyRegionalStageWindows(graph, [], "direct_seeded", scope)).toBe(graph);
    expect(regionalStageScope({ regionCode: null, waterRegime: "irrigated" })).toBeNull();
  });
  it("a window written for another regime, season, sowing class or method never fits", () => {
    const only = (o: Partial<RegionalStageWindow>) => [rw("f", { das_min_override: 60, das_max_override: 79, ...o })];
    expect(applyRegionalStageWindows(graph, only({ water_regime: "rainfed" }), "direct_seeded", scope)).toBe(graph);
    expect(applyRegionalStageWindows(graph, only({ season: "kharif" }), "direct_seeded", scope)).toBe(graph);
    expect(applyRegionalStageWindows(graph, only({ window_class: "late" }), "direct_seeded", scope)).toBe(graph);
    expect(applyRegionalStageWindows(graph, only({ cultivation_method: "transplanted" }), "direct_seeded", scope)).toBe(graph);
    // The land's regime or season is not known: a window that names one does not fit; a general one does.
    expect(applyRegionalStageWindows(graph, only({ water_regime: "irrigated" }), "direct_seeded", { ...scope, waterRegime: null })).toBe(graph);
    expect(days(applyRegionalStageWindows(graph, only({}), "direct_seeded", { ...scope, waterRegime: null, season: null, sowingClass: null })).flowering).toBe("60-79");
  });
  it("the window that names more of the land's context wins", () => {
    const rows = [rw("f", { id: "general", das_min_override: 60, das_max_override: 79 }), rw("f", { id: "late", window_class: "late", season: "rabi", das_min_override: 55, das_max_override: 70 })];
    expect(days(applyRegionalStageWindows(graph, rows, "direct_seeded", { ...scope, sowingClass: "late" })).flowering).toBe("55-70");
    expect(days(applyRegionalStageWindows(graph, rows, "direct_seeded", scope)).flowering).toBe("60-79");
  });
  it("an incomplete or inverted window is ignored, never half-applied", () => {
    expect(applyRegionalStageWindows(graph, [rw("f", { das_min_override: 80, das_max_override: 60 })], "direct_seeded", scope)).toBe(graph);
    expect(applyRegionalStageWindows(graph, [rw("f", { das_min_override: 60 })], "direct_seeded", scope)).toBe(graph);
  });
  it("the variety's own window still replaces the regional one for its stage", () => {
    const regionalGraph = applyRegionalStageWindows(graph, regional, "direct_seeded", scope);
    const out = applyVarietyStageWindows(regionalGraph, [{ stage_uuid: "h", das_min_override: 105, das_max_override: 110, das_reference: "sowing", cultivation_method: null, source: "variety", calendar_reliability: null }], "direct_seeded");
    expect(days(out)).toMatchObject({ flowering: "60-79", harvest: "105-110" });
  });
});

describe("the resolver hands the sowing class and season to every reader", () => {
  const tables = (sowing: string) => ({
    lands: [{ id: "L1", area_acres: 1, water_source: "well", planting_date: sowing }],
    water_sources: [{ value: "well", is_irrigated: true }],
    v_land_region: [{ land_id: "L1", region_code: "IN-MH", state_code: "MH" }],
    crops: [{ id: "c1", value: "x", label: "X", is_active: true }],
    cultivation_method_master: [{ method_code: "direct_seeded", is_active: true }],
    crop_cultivation_methods: [{ crop_id: "c1", crop_code: "x", method_code: "direct_seeded", cultivation_method: "direct_seeded", is_default: true, is_active: true }],
    crop_stage_master: [{ id: "s", crop_code: "x", cultivation_method: "direct_seeded", crop_cycle: "universal", is_active: true }],
    crop_sowing_window: [
      { id: "t", crop_code: "x", cultivation_method: "direct_seeded", region_code: "IN-MH", season: "rabi", window_class: "timely", water_regime: "irrigated", window_event: "sowing", start_month: 11, start_day: 1, end_month: 11, end_day: 15, review_status: "approved", is_active: true },
      { id: "l", crop_code: "x", cultivation_method: "direct_seeded", region_code: "IN-MH", season: "rabi", window_class: "late", water_regime: "irrigated", window_event: "sowing", start_month: 11, start_day: 16, end_month: 12, end_day: 15, review_status: "approved", is_active: true },
      { id: "p", crop_code: "x", cultivation_method: "direct_seeded", region_code: "IN-MH", season: "rabi", window_class: "early", water_regime: "irrigated", window_event: "sowing", start_month: 10, start_day: 1, end_month: 10, end_day: 31, review_status: "pending", is_active: true },
    ],
  });
  const resolve = async (sowing: string) => await resolveInputs(
    fakeSupabase({ tables: tables(sowing), rpc: { fn_effective_method: "direct_seeded" } } as never) as never,
    { landId: "L1", cropName: "x", language: "en", cultivationMethod: "direct_seeded", sowingDate: sowing } as never);
  it("inside a window, after the last window, and with only an unapproved window", async () => {
    expect(await resolve("2026-11-10")).toMatchObject({ sowingSeason: "rabi", sowingClass: "timely", sowingBeyondLastWindow: false });
    const late = await resolve("2026-12-17");
    expect(late).toMatchObject({ sowingSeason: "rabi", sowingClass: "late", sowingBeyondLastWindow: true });
    expect(late.gaps).toContain("sowing_after_last_published_window_managed_as_late:2_days_after_rabi_late");
    // 20 October lies only in the PENDING early window: it is not used.
    expect(await resolve("2026-10-20")).toMatchObject({ sowingClass: null, sowingBeyondLastWindow: false });
  });
});
