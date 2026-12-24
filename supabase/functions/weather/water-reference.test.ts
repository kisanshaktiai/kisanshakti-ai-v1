// Run: deno test supabase/functions/weather/water-reference.test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { kcForSeasonDay, kcReferencesForSeason, rootZoneForCrop, type KcSourceRows, type SeasonWaterContext } from "./water-reference.ts";
import { REGISTRY_FALLBACK } from "./sci-methods.ts";

const p = REGISTRY_FALLBACK.KC_REFERENCE_POLICY.params;
const policy = { tiers: p.tiers, singleCycleValues: p.single_cycle_values };
const r3 = (v: number | undefined) => (v === undefined ? undefined : Math.round(v * 1000) / 1000);

// Rows as stored on 2026-12-23 (values as printed by the institutes and FAO-56).
const equations = [
  { equation_code: "mpkv_sugarcane_suru_ratoon_eq", crop_code: "sugarcane", region_code: "IN-MH", crop_cycle: "ratoon", season: "suru", cultivation_method: null, valid_from_day: null, coefficients: [23.38, -59.18, 52.65, -21.23, 4.784, 0.426], total_days_as_printed: null, review_status: "approved", is_active: true },
  { equation_code: "mpkv_sugarcane_suru_nursery_planted_eq", crop_code: "sugarcane", region_code: "IN-MH", crop_cycle: "plant", season: "suru", cultivation_method: "bud_chip_nursery", valid_from_day: 41, coefficients: [-4.695, 5.566, -0.360], total_days_as_printed: null, review_status: "approved", is_active: true },
  { equation_code: "mpkv_sugarcane_suru_plant_eq", crop_code: "sugarcane", region_code: "IN-MH", crop_cycle: "plant", season: "suru", cultivation_method: null, valid_from_day: null, coefficients: [0.484, -4.948, 3.988, 0.636, 0.372], total_days_as_printed: 365, review_status: "approved_secondary_source", is_active: true },
];
const tenDay = [0.31, 0.43, 0.53, 0.63, 0.73, 0.81, 0.89, 0.96, 1.03, 1.08, 1.13, 1.18, 1.21, 1.24, 1.26, 1.28, 1.29, 1.29, 1.28, 1.27, 1.25, 1.22, 1.19, 1.15, 1.10, 1.04, 0.98, 0.91, 0.83, 0.75, 0.66, 0.56];
const curves = [
  { curve_code: "mpkv_sugarcane_suru_nursery_planted_10day", crop_code: "sugarcane", region_code: "IN-MH", crop_cycle: "plant", season: "suru", cultivation_method: "bud_chip_nursery", period_unit: "day", period_start: 0, period_end: 40, kc: 0.40, review_status: "approved", is_active: true },
  ...tenDay.map((kc, i) => ({ curve_code: "mpkv_sugarcane_suru_nursery_planted_10day", crop_code: "sugarcane", region_code: "IN-MH", crop_cycle: "plant", season: "suru", cultivation_method: "bud_chip_nursery", period_unit: "day", period_start: 41 + i * 10, period_end: 50 + i * 10, kc, review_status: "approved", is_active: true })),
];
const stage = (code: string, crop: string, season: string, status: string, d: number[], kc: number[]) =>
  ["initial", "development", "mid", "end"].map((s, i) => ({ measurement_code: code, crop_code: crop, region_code: "IN-MH", season, cultivation_method: null, stage: s, stage_order: i + 1, duration_days: d[i], kc_lysimeter: kc[i], review_status: status, is_active: true }));
const stageMeasured = [
  ...stage("vnmkv_jowar_rabi", "jowar", "rabi", "approved", [20, 35, 45, 20], [0.50, 0.80, 1.20, 0.70]),
  ...stage("vnmkv_green_gram_kharif", "green_gram", "kharif", "pending_page_check", [15, 25, 25, 15], [0.53, 0.98, 0.88, 0.48]),
];
const fao = [
  { crop_code: "sugarcane", crop_cycle: "plant", kc_ini: 0.4, kc_mid: 1.25, kc_end: 0.75, l_ini_days: 35, l_dev_days: 60, l_mid_days: 190, l_late_days: 120, review_status: "approved" },
  { crop_code: "sugarcane", crop_cycle: "ratoon", kc_ini: 0.4, kc_mid: 1.25, kc_end: 0.75, l_ini_days: 25, l_dev_days: 70, l_mid_days: 135, l_late_days: 50, review_status: "approved" },
  { crop_code: "wheat", crop_cycle: "plant", kc_ini: 0.3, kc_mid: 1.15, kc_end: 0.33, l_ini_days: 15, l_dev_days: 25, l_mid_days: 50, l_late_days: 30, review_status: "approved_range_midpoint" },
  { crop_code: "jowar", crop_cycle: "plant", kc_ini: 0.3, kc_mid: 1.05, kc_end: 0.55, l_ini_days: 20, l_dev_days: 35, l_mid_days: 40, l_late_days: 30, review_status: "approved_range_midpoint" },
  { crop_code: "green_gram", crop_cycle: "plant", kc_ini: 0.4, kc_mid: 1.05, kc_end: 0.475, l_ini_days: 20, l_dev_days: 30, l_mid_days: 30, l_late_days: 20, review_status: "approved_range_midpoint" },
  { crop_code: "chickpea", crop_cycle: "plant", kc_ini: 0.4, kc_mid: 1.0, kc_end: 0.35, l_ini_days: null, l_dev_days: null, l_mid_days: null, l_late_days: null, review_status: "approved" },
];
const rows = { equations, curves, stageMeasured, fao };
const cane = (over: Partial<SeasonWaterContext> = {}): SeasonWaterContext =>
  ({ cropCode: "sugarcane", regionCode: "IN-MH", cropCycle: "plant", season: "suru", cultivationMethod: "sett_planted", totalDays: 365, ...over });
const codes = (ctx: SeasonWaterContext, r: KcSourceRows = rows) => kcReferencesForSeason(ctx, r, policy).map((x) => x.code);

Deno.test("sett-planted suru plant cane: the plant-cane equation, never the nursery or the ratoon data", () => {
  assertEquals(codes(cane()), ["mpkv_sugarcane_suru_plant_eq", "fao56:sugarcane:plant"]);
  const k = kcForSeasonDay(kcReferencesForSeason(cane(), rows, policy), 358);
  assertEquals(k?.reference.code, "mpkv_sugarcane_suru_plant_eq");
  assertEquals(r3(k?.kc), 0.611);
  assertEquals(k?.heldPastPeriod, false);
});

Deno.test("nursery-planted suru cane: table value before day 41, the institute equation from day 41", () => {
  const refs = kcReferencesForSeason(cane({ cultivationMethod: "bud_chip_nursery" }), rows, policy);
  assertEquals(refs.map((x) => x.code), ["mpkv_sugarcane_suru_nursery_planted_eq", "mpkv_sugarcane_suru_nursery_planted_10day", "mpkv_sugarcane_suru_plant_eq", "fao56:sugarcane:plant"]);
  const early = kcForSeasonDay(refs, 10);
  assertEquals([early?.reference.code, early?.kc], ["mpkv_sugarcane_suru_nursery_planted_10day", 0.40]);
  const later = kcForSeasonDay(refs, 180);
  assertEquals(later?.reference.code, "mpkv_sugarcane_suru_nursery_planted_eq");
  // -4.695 x^2 + 5.566 x - 0.360 at x = 180/365
  assertEquals(r3(later?.kc), r3(-4.695 * (180 / 365) ** 2 + 5.566 * (180 / 365) - 0.360));
});

Deno.test("ratoon cane gets the ratoon equation and the ratoon FAO row", () => {
  assertEquals(codes(cane({ cropCycle: "ratoon" })), ["mpkv_sugarcane_suru_ratoon_eq", "fao56:sugarcane:ratoon"]);
});

Deno.test("a crop that has outlasted the source's period keeps that source's last value; no lower source is consulted", () => {
  const refs = kcReferencesForSeason(cane({ totalDays: 340 }), rows, policy);
  const k = kcForSeasonDay(refs, 373);
  assertEquals(k?.reference.code, "mpkv_sugarcane_suru_plant_eq");
  assertEquals(k?.heldPastPeriod, true);
  assertEquals(r3(k?.kc), r3(0.484 - 4.948 + 3.988 + 0.636 + 0.372));
});

Deno.test("a row that names a season is not used when the crop's season is not known or is another one", () => {
  assertEquals(codes(cane({ season: null })), ["fao56:sugarcane:plant"]);
  assertEquals(codes(cane({ season: "adsali" })), ["fao56:sugarcane:plant"]);
});

Deno.test("an institute measurement is used only in its own state", () => {
  assertEquals(codes(cane({ regionCode: "IN-KA" })), ["fao56:sugarcane:plant"]);
  assertEquals(codes(cane({ regionCode: null })), ["fao56:sugarcane:plant"]);
});

Deno.test("a single-cycle crop is served by plant rows; lysimeter stage averages come before FAO-56", () => {
  const ctx: SeasonWaterContext = { cropCode: "jowar", regionCode: "IN-MH", cropCycle: "universal", season: "rabi", cultivationMethod: "direct_seeded", totalDays: null };
  const refs = kcReferencesForSeason(ctx, rows, policy);
  assertEquals(refs.map((x) => x.code), ["vnmkv_jowar_rabi", "fao56:jowar:plant"]);
  assertEquals(kcForSeasonDay(refs, 0)?.kc, 0.50);
  assertEquals(kcForSeasonDay(refs, 20)?.kc, 0.50);
  assertEquals(kcForSeasonDay(refs, 21)?.kc, 0.80);
  assertEquals(kcForSeasonDay(refs, 44)?.kc, 0.80);
  assertEquals(kcForSeasonDay(refs, 56)?.kc, 1.20);
  assertEquals(kcForSeasonDay(refs, 120)?.kc, 0.70);
  assertEquals([kcForSeasonDay(refs, 130)?.kc, kcForSeasonDay(refs, 130)?.heldPastPeriod], [0.70, true]);
  // kharif jowar: the rabi measurement does not apply
  assertEquals(codes({ ...ctx, season: "kharif" }), ["fao56:jowar:plant"]);
});

Deno.test("wheat with no Indian curve: the FAO-56 stage curve by days after sowing", () => {
  const ctx: SeasonWaterContext = { cropCode: "wheat", regionCode: "IN-MH", cropCycle: "universal", season: "rabi", cultivationMethod: "direct_seeded", totalDays: null };
  const refs = kcReferencesForSeason(ctx, rows, policy);
  assertEquals(refs.map((x) => x.code), ["fao56:wheat:plant"]);
  assertEquals(kcForSeasonDay(refs, 6)?.kc, 0.30);
  assertEquals(r3(kcForSeasonDay(refs, 23)?.kc), 0.572);
  assertEquals(kcForSeasonDay(refs, 60)?.kc, 1.15);
});

Deno.test("a row whose review status is not in the policy is not used", () => {
  const ctx: SeasonWaterContext = { cropCode: "green_gram", regionCode: "IN-MH", cropCycle: "universal", season: "kharif", cultivationMethod: "direct_seeded", totalDays: null };
  assertEquals(codes(ctx), ["fao56:green_gram:plant"]);
});

Deno.test("no usable source: nothing is returned (the caller keeps its registry value)", () => {
  const ctx: SeasonWaterContext = { cropCode: "chickpea", regionCode: "IN-MH", cropCycle: "universal", season: "rabi", cultivationMethod: "direct_seeded", totalDays: null };
  assertEquals(codes(ctx), []); // FAO row has no stage lengths
  assertEquals(kcForSeasonDay([], 10), null);
  assertEquals(codes({ ...ctx, cropCode: "banana" }), []);
});

Deno.test("institute rows are not used while their table has no cultivation_method column", () => {
  const strip = (r: Record<string, unknown>) => { const { cultivation_method: _c, ...rest } = r; return rest; };
  const old = { equations: equations.map(strip), curves: curves.map(strip), stageMeasured: stageMeasured.map(strip), fao };
  assertEquals(codes(cane(), old), ["fao56:sugarcane:plant"]);
});

Deno.test("root zone: lower bound of the printed depth range and the crop's own depletion fraction", () => {
  const rz = [
    { crop_code: "sugarcane", region_code: null, max_root_depth_min_m: 1.2, max_root_depth_max_m: 2.0, depletion_fraction_p: 0.65, review_status: "approved", is_active: true },
    { crop_code: "rice", region_code: null, max_root_depth_min_m: 0.5, max_root_depth_max_m: 1.0, depletion_fraction_p: 0.20, review_status: "approved", is_active: true },
    { crop_code: "onion", region_code: null, max_root_depth_min_m: 0.3, max_root_depth_max_m: 0.6, depletion_fraction_p: 0.30, review_status: "pending_agronomist", is_active: true },
  ];
  assertEquals(rootZoneForCrop("sugarcane", "IN-MH", rz, p.root_zone_statuses), { rootDepthM: 1.2, depletionFractionP: 0.65, code: "root_zone:sugarcane" });
  assertEquals(rootZoneForCrop("rice", null, rz, p.root_zone_statuses)?.depletionFractionP, 0.20);
  assertEquals(rootZoneForCrop("onion", "IN-MH", rz, p.root_zone_statuses), null);
  assertEquals(rootZoneForCrop("banana", "IN-MH", rz, p.root_zone_statuses), null);
});
