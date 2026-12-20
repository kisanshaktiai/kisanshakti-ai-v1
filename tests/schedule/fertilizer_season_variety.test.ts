// Season and variety in the state fertilizer dose selection (2026-12-20).
// Some crops have a dose per planting season and a separate dose for one variety. Every test runs
// the real production module on rows shaped like live rows; the module has no crop-specific code,
// and the season words come from the DB vocabulary passed in, never from the code.
import { describe, expect, it } from "vitest";
import { namedSeasons, selectFertilizerRow } from "../../supabase/functions/ai-smart-schedule/generator/fertilizer-selection";

const seasons = ["all", "kharif", "late_kharif", "rabi", "summer", "adsali", "pre_seasonal", "suru"];
const base = { regionCode: "IN-MH", soilFertilityClass: null, methodCodes: ["sett_planted"], cropCycle: "plant",
  methodVocabulary: ["sett_planted", "ratoon", "transplanted", "direct_seeded", "any"], cycleVocabulary: ["plant", "ratoon"], seasonVocabulary: seasons, waterRegime: "irrigated" };
const row = (id: string, context: string, n: number, variety: string | null = null) =>
  ({ id, region_code: "IN-MH", soil_fertility_class: "medium", cultivation_context: context, n_kg_ha: n, p2o5_kg_ha: 100, k2o_kg_ha: 100, variety_id: variety });
// Ids ordered so the id tie-break alone would pick the wrong row.
const rows = [
  row("1-adsali-v", "adsali plant crop, variety V", 500, "V"),
  row("2-adsali", "adsali plant crop", 400),
  row("3-pre", "pre seasonal plant crop", 340),
  row("4-ratoon", "ratoon", 250),
  row("5-suru-v", "suru plant crop, variety V", 312.5, "V"),
  row("9-suru", "suru plant crop", 250),
];
const pick = (o: Record<string, unknown>) => selectFertilizerRow(rows, { ...base, ...o });

describe("season vocabulary in a context", () => {
  it("reads the DB season codes a context names, longest first, and never the wildcard", () => {
    expect(namedSeasons(row("a", "pre-seasonal plant crop", 0), seasons)).toEqual(["pre_seasonal"]);
    expect(namedSeasons(row("a", "late kharif", 0), seasons)).toEqual(["late_kharif"]);
    expect(namedSeasons(row("a", "rabi irrigated", 0), seasons)).toEqual(["rabi"]);
    expect(namedSeasons(row("a", "all soils", 0), seasons)).toEqual([]);
    expect(namedSeasons(row("a", "suru plant crop", 0), undefined)).toEqual([]);
  });
});

describe("dose by planting season", () => {
  it("each season gets its own dose", () => {
    expect(pick({ season: "adsali" })?.row.id).toBe("2-adsali");
    expect(pick({ season: "pre_seasonal" })?.row.id).toBe("3-pre");
    expect(pick({ season: "suru" })?.row.id).toBe("9-suru");
  });
  it("the ratoon crop gets the ratoon dose whatever the season value", () => {
    expect(pick({ cropCycle: "ratoon", methodCodes: ["ratoon"], season: null })?.row.id).toBe("4-ratoon");
  });
  it("season not known and the rows are for different seasons: no dose is guessed", () => {
    expect(pick({ season: null })).toBeNull();
  });
  it("a crop with a dose for another season only: still used, as before, and reported", () => {
    const r = selectFertilizerRow([row("x", "rabi", 80)], { ...base, cropCycle: "universal", cycleVocabulary: ["universal"], methodCodes: ["direct_seeded"], season: "kharif" });
    expect(r?.row.id).toBe("x");
    expect(r?.gaps).toContain("fertilizer_dose_written_for_other_season:rabi->kharif");
    const same = selectFertilizerRow([row("x", "rabi", 80)], { ...base, cropCycle: "universal", cycleVocabulary: ["universal"], methodCodes: ["direct_seeded"], season: "rabi" });
    expect(same?.gaps.some((g) => g.includes("other_season"))).toBe(false);
  });
});

describe("dose by variety", () => {
  it("the variety's own dose is used for that variety, in the right season", () => {
    expect(pick({ season: "suru", varietyId: "V" })?.row.id).toBe("5-suru-v");
    expect(pick({ season: "adsali", varietyId: "V" })?.row.id).toBe("1-adsali-v");
  });
  it("another variety, or no variety, never gets the variety-specific dose", () => {
    expect(pick({ season: "suru", varietyId: "W" })?.row.id).toBe("9-suru");
    expect(pick({ season: "adsali", varietyId: null })?.row.id).toBe("2-adsali");
  });
  it("the season outranks the variety: no variety dose for this season means the season's general dose", () => {
    const r = pick({ season: "pre_seasonal", varietyId: "V" });
    expect(r?.row.id).toBe("3-pre");
    expect(r?.gaps.some((g) => g.includes("other_season") || g.includes("other_variety"))).toBe(false);
  });
  it("only a dose for another variety exists: still used, and reported", () => {
    const r = selectFertilizerRow([rows[4]], { ...base, season: "suru", varietyId: "W" });
    expect(r?.row.id).toBe("5-suru-v");
    expect(r?.gaps).toContain("fertilizer_dose_written_for_other_variety:v");
  });
});
