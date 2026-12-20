// Sowing-date class against the published sowing windows, and its use in the dose selection (2026-12-20).
// Every test runs the real production modules. Window rows mirror the SHAPE of live crop_sowing_window
// rows for three crops (direct-seeded with two classes, transplanted with two events, two-season crop);
// the code under test has no crop-specific branch.
import { describe, expect, it } from "vitest";
import { classifySowingWindow, type SowingWindowRow } from "../../supabase/functions/ai-smart-schedule/generator/sowing-window";
import { namedSowingClasses, selectFertilizerRow } from "../../supabase/functions/ai-smart-schedule/generator/fertilizer-selection";

const w = (o: Partial<SowingWindowRow>): SowingWindowRow => ({ cultivation_method: "direct_seeded", region_code: "IN-MH", water_regime: "any", window_event: "sowing", window_class: "timely", ...o });
// Direct-seeded cereal, irrigated only: timely 1-15 Nov, late 16 Nov - 15 Dec.
const cereal = [
  w({ id: "t", season: "rabi", window_class: "timely", water_regime: "irrigated", start_month: 11, start_day: 1, end_month: 11, end_day: 15 }),
  w({ id: "l", season: "rabi", window_class: "late", water_regime: "irrigated", start_month: 11, start_day: 16, end_month: 12, end_day: 15 }),
];
// Transplanted vegetable: nursery and transplanting windows; the rabi transplanting window crosses the new year.
const veg = [
  w({ id: "kn", cultivation_method: "transplanted", season: "kharif", window_event: "nursery_sowing", start_month: 5, start_day: 1, end_month: 6, end_day: 30 }),
  w({ id: "kt", cultivation_method: "transplanted", season: "kharif", window_event: "transplanting", start_month: 7, start_day: 1, end_month: 8, end_day: 15 }),
  w({ id: "rn", cultivation_method: "transplanted", season: "rabi", window_event: "nursery_sowing", start_month: 10, start_day: 1, end_month: 11, end_day: 15 }),
  w({ id: "rt", cultivation_method: "transplanted", season: "rabi", window_event: "transplanting", start_month: 12, start_day: 1, end_month: 1, end_day: 7 }),
];
// Two-season millet: kharif windows differ by water regime, the rabi window fits any regime.
const millet = [
  w({ id: "ki", season: "kharif", water_regime: "irrigated", start_month: 6, start_day: 24, end_month: 6, end_day: 30 }),
  w({ id: "kr", season: "kharif", water_regime: "rainfed", start_month: 7, start_day: 1, end_month: 7, end_day: 7 }),
  w({ id: "ra", season: "rabi", water_regime: "any", start_month: 9, start_day: 15, end_month: 10, end_day: 15 }),
];
const ctx = (sowingDate: string | null, o: Record<string, unknown> = {}) =>
  ({ regionCode: "IN-MH", methodCodes: ["direct_seeded"], waterRegime: "irrigated", sowingDate, transplantDate: null, ...o });

describe("sowing date inside a published window", () => {
  it("returns the season and class of the window, edges included", () => {
    expect(classifySowingWindow(cereal, ctx("2026-11-01"))).toMatchObject({ status: "inside", season: "rabi", windowClass: "timely" });
    expect(classifySowingWindow(cereal, ctx("2026-11-15")).windowClass).toBe("timely");
    expect(classifySowingWindow(cereal, ctx("2026-11-16")).windowClass).toBe("late");
    expect(classifySowingWindow(cereal, ctx("2026-12-15"))).toMatchObject({ status: "inside", windowClass: "late", gaps: [] });
  });
  it("uses the window written for the land's water regime", () => {
    expect(classifySowingWindow(millet, ctx("2026-06-26", { waterRegime: "irrigated" }))).toMatchObject({ status: "inside", season: "kharif" });
    expect(classifySowingWindow(millet, ctx("2026-06-26", { waterRegime: "rainfed" })).status).toBe("outside");
    expect(classifySowingWindow(millet, ctx("2026-07-03", { waterRegime: "rainfed" }))).toMatchObject({ status: "inside", season: "kharif" });
    expect(classifySowingWindow(millet, ctx("2026-10-01", { waterRegime: "rainfed" }))).toMatchObject({ status: "inside", season: "rabi" });
    expect(classifySowingWindow(millet, ctx("2026-10-01", { waterRegime: null }))).toMatchObject({ status: "inside", season: "rabi" });
  });
  it("a transplanted crop is classed on its transplanting date when known, else on its nursery sowing date", () => {
    const tp = { methodCodes: ["transplanted"], waterRegime: "irrigated" };
    expect(classifySowingWindow(veg, ctx("2026-11-01", { ...tp, transplantDate: "2026-12-20" }))).toMatchObject({ status: "inside", season: "rabi", event: "transplanting" });
    expect(classifySowingWindow(veg, ctx("2026-11-01", { ...tp, transplantDate: "2027-01-05" }))).toMatchObject({ status: "inside", season: "rabi" });
    expect(classifySowingWindow(veg, ctx("2026-05-20", tp))).toMatchObject({ status: "inside", season: "kharif", event: "nursery_sowing" });
    expect(classifySowingWindow(veg, ctx("2026-11-01", { ...tp, transplantDate: "2027-01-20" })).status).toBe("outside");
  });
});

describe("sowing date outside every published window", () => {
  it("sown after the last window: no window class, managed as late, and flagged as beyond the recommendation", () => {
    const r = classifySowingWindow(cereal, ctx("2026-12-17"));
    expect(r).toMatchObject({ status: "outside", windowClass: null, effectiveClass: "late", beyondLastWindow: true, season: "rabi" });
    expect(r.after).toEqual({ season: "rabi", windowClass: "late", days: 2 });
    expect(r.before).toEqual({ season: "rabi", windowClass: "timely", days: 319 });
    expect(r.gaps).toEqual([
      "sowing_date_outside_published_window:2_days_after_rabi_late:319_days_before_rabi_timely",
      "sowing_after_last_published_window_managed_as_late:2_days_after_rabi_late",
    ]);
    // A crop with one window only (no late class printed) is also "after the last window".
    expect(classifySowingWindow(millet, ctx("2026-11-09"))).toMatchObject({ effectiveClass: "late", beyondLastWindow: true, season: "rabi" });
  });
  it("sown before a window opens: no class is inferred; the season is that of the nearer window", () => {
    const r = classifySowingWindow(cereal, ctx("2026-10-25"));
    expect(r).toMatchObject({ status: "outside", windowClass: null, effectiveClass: null, beyondLastWindow: false, season: "rabi" });
    expect(r.before).toEqual({ season: "rabi", windowClass: "timely", days: 7 });
  });
  it("a crop with several planting seasons: a date between two seasons belongs to the nearer one", () => {
    // Planting seasons shaped like a long-duration cash crop: 15 Jul-15 Aug, 15 Oct-30 Nov, 15 Dec-15 Feb.
    const cash = [
      w({ id: "a", cultivation_method: "sett_planted", season: "adsali", window_event: "planting", start_month: 7, start_day: 15, end_month: 8, end_day: 15 }),
      w({ id: "p", cultivation_method: "sett_planted", season: "pre_seasonal", window_event: "planting", start_month: 10, start_day: 15, end_month: 11, end_day: 30 }),
      w({ id: "s", cultivation_method: "sett_planted", season: "suru", window_event: "planting", start_month: 12, start_day: 15, end_month: 2, end_day: 15 }),
    ];
    const c = (d: string) => classifySowingWindow(cash, ctx(d, { methodCodes: ["sett_planted"] }));
    expect(c("2025-12-30")).toMatchObject({ status: "inside", season: "suru" });
    expect(c("2026-02-10")).toMatchObject({ status: "inside", season: "suru" });
    expect(c("2025-12-11")).toMatchObject({ status: "outside", season: "suru", effectiveClass: null, beyondLastWindow: false });
    expect(c("2025-12-03")).toMatchObject({ status: "outside", season: "pre_seasonal", effectiveClass: "late", beyondLastWindow: true });
    expect(c("2026-07-20")).toMatchObject({ status: "inside", season: "adsali" });
  });
  it("inside a window the managed class is the window's own class", () => {
    expect(classifySowingWindow(cereal, ctx("2026-11-20"))).toMatchObject({ windowClass: "late", effectiveClass: "late", beyondLastWindow: false });
  });
});

describe("nothing is guessed", () => {
  it("no window for this crop, method, state or regime: no class, recorded", () => {
    expect(classifySowingWindow([], ctx("2026-11-10"))).toMatchObject({ status: "no_window_data", windowClass: null, gaps: ["sowing_window_no_published_window"] });
    expect(classifySowingWindow(cereal, ctx("2026-11-10", { methodCodes: ["transplanted"] })).status).toBe("no_window_data");
    expect(classifySowingWindow(cereal, ctx("2026-11-10", { regionCode: "IN-KA" })).status).toBe("no_window_data");
    expect(classifySowingWindow(cereal, ctx("2026-11-10", { waterRegime: "rainfed" })).status).toBe("no_window_data");
  });
  it("a national window is used only when the state has none", () => {
    const national = w({ id: "n", region_code: null, season: "rabi", window_class: "timely", start_month: 10, start_day: 25, end_month: 11, end_day: 30 });
    expect(classifySowingWindow([...cereal, national], ctx("2026-11-20")).windowClass).toBe("late");
    expect(classifySowingWindow([...cereal, national], ctx("2026-11-20", { regionCode: "IN-KA" })).windowClass).toBe("timely");
  });
  it("no sowing date: no class", () => {
    expect(classifySowingWindow(cereal, ctx(null))).toMatchObject({ status: "no_date", windowClass: null });
  });
  it("windows that contain the date but disagree: no class", () => {
    const clash = [...cereal, w({ id: "x", season: "rabi", window_class: "early", water_regime: "irrigated", start_month: 11, start_day: 10, end_month: 11, end_day: 20 })];
    expect(classifySowingWindow(clash, ctx("2026-11-12"))).toMatchObject({ status: "ambiguous", windowClass: null });
  });
  it("regime unknown and the regime-specific windows disagree on nothing: still classed", () => {
    expect(classifySowingWindow(cereal, ctx("2026-11-10", { waterRegime: null })).windowClass).toBe("timely");
  });
});

describe("fertilizer dose selection by sowing class", () => {
  const vocab = { methodVocabulary: ["transplanted", "direct_seeded", "any"], cycleVocabulary: ["universal"] };
  const base = { regionCode: "IN-MH", soilFertilityClass: null, methodCodes: ["direct_seeded"], cropCycle: "universal", ...vocab };
  const row = (id: string, context: string | null, n: number) => ({ id, region_code: "IN-MH", soil_fertility_class: "medium", cultivation_context: context, n_kg_ha: n, p2o5_kg_ha: 60, k2o_kg_ha: 40 });
  // Ids ordered so that the id tie-break alone would pick the late-sown row for every irrigated field.
  const rows = [row("1-rainfed", "rainfed", 40), row("2-late", "irrigated late sown", 90), row("9-timely", "irrigated", 120)];
  it("reads the class a context names", () => {
    expect(namedSowingClasses(rows[1])).toEqual(["late"]);
    expect(namedSowingClasses(rows[2])).toEqual([]);
    expect(namedSowingClasses(row("a", "Timely-sown irrigated", 0))).toEqual(["timely"]);
  });
  it("timely-sown irrigated crop gets the general irrigated dose, late-sown gets the late dose", () => {
    expect(selectFertilizerRow(rows, { ...base, waterRegime: "irrigated", sowingClass: "timely" })?.row.id).toBe("9-timely");
    const late = selectFertilizerRow(rows, { ...base, waterRegime: "irrigated", sowingClass: "late" });
    expect(late?.row.id).toBe("2-late");
    expect(late?.gaps.some((g) => g.startsWith("fertilizer_rows_tied") || g.includes("other_sowing_class"))).toBe(false);
  });
  it("class not known (outside every window, or no window data): the row that names no class is used", () => {
    expect(selectFertilizerRow(rows, { ...base, waterRegime: "irrigated", sowingClass: null })?.row.id).toBe("9-timely");
    expect(selectFertilizerRow(rows, { ...base, waterRegime: "irrigated" })?.row.id).toBe("9-timely");
  });
  it("the water regime outranks the sowing class", () => {
    expect(selectFertilizerRow(rows, { ...base, waterRegime: "rainfed", sowingClass: "late" })?.row.id).toBe("1-rainfed");
  });
  it("a crop with a dose for another sowing class only: still used, and reported", () => {
    const r = selectFertilizerRow([rows[1]], { ...base, waterRegime: "irrigated", sowingClass: "timely" });
    expect(r?.row.id).toBe("2-late");
    expect(r?.gaps).toContain("fertilizer_dose_written_for_other_sowing_class:late->timely");
  });
});
