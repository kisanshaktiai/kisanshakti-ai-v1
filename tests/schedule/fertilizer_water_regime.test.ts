// Water regime in the state fertilizer dose selection (2026-12-20).
// A state recommendation prints separate doses for irrigated and rainfed crops. Before this change two
// approved rows for one crop and state were told apart by row id only, so a rainfed dose could be
// served to an irrigated field. Every test runs the real production module. Rows mirror the SHAPE of
// live rows for two crops; the selection itself has no crop-specific code.
import { describe, expect, it } from "vitest";
import { namedWaterRegimes, normalizeWaterRegime, selectFertilizerRow } from "../../supabase/functions/ai-smart-schedule/generator/fertilizer-selection";
import { resolveInputs } from "../../supabase/functions/ai-smart-schedule/db/resolve-inputs";
import { fakeSupabase } from "./fixtures/fake-supabase";

const vocab = { methodVocabulary: ["transplanted", "direct_seeded", "sett_planted", "any"], cycleVocabulary: ["universal"] };
const base = { regionCode: "IN-MH", soilFertilityClass: null, methodCodes: ["direct_seeded"], cropCycle: "universal", ...vocab };
const row = (id: string, context: string | null, n: number, p: number, k: number) =>
  ({ id, region_code: "IN-MH", soil_fertility_class: "medium", cultivation_context: context, n_kg_ha: n, p2o5_kg_ha: p, k2o_kg_ha: k });

// Row ids are ordered so that the id tie-break alone would pick the WRONG row for an irrigated field.
const cerealA = [row("1-rainfed", "rainfed", 40, 20, 0), row("9-irrigated", "irrigated", 120, 60, 40)];
const cerealB = [row("1-rainfed-heavy", "rabi rainfed heavy soil", 60, 30, 0), row("5-general", "rabi", 80, 40, 50)];

describe("water regime vocabulary", () => {
  it("reads the regime a context names, in any spelling, and nothing else", () => {
    expect(namedWaterRegimes(row("a", "Rabi rain-fed heavy soil", 0, 0, 0))).toEqual(["rainfed"]);
    expect(namedWaterRegimes(row("a", "irrigated late sown", 0, 0, 0))).toEqual(["irrigated"]);
    expect(namedWaterRegimes(row("a", "unirrigated", 0, 0, 0))).toEqual([]);
    expect(namedWaterRegimes(row("a", "kharif", 0, 0, 0))).toEqual([]);
    expect(namedWaterRegimes(row("a", null, 0, 0, 0))).toEqual([]);
    expect(normalizeWaterRegime("Irrigated")).toBe("irrigated");
    expect(normalizeWaterRegime("well")).toBeNull();
  });
});

describe("fertilizer dose selection by water regime", () => {
  it("an irrigated land gets the irrigated dose, not the rainfed one", () => {
    const r = selectFertilizerRow(cerealA, { ...base, waterRegime: "irrigated" });
    expect(r?.row.id).toBe("9-irrigated");
    expect(r?.gaps.some((g) => g.startsWith("fertilizer_dose_written_for_other_water_regime"))).toBe(false);
  });
  it("a rainfed land gets the rainfed dose, not the irrigated one", () => {
    expect(selectFertilizerRow(cerealA, { ...base, waterRegime: "rainfed" })?.row.id).toBe("1-rainfed");
  });
  it("a crop with a dose for the other regime only: that dose is still used, as before, and the mismatch is reported", () => {
    const r = selectFertilizerRow([cerealA[1]], { ...base, waterRegime: "rainfed" });
    expect(r?.row.id).toBe("9-irrigated");
    expect(r?.gaps).toContain("fertilizer_dose_written_for_other_water_regime:irrigated->rainfed");
    const both = selectFertilizerRow([row("a", "rainfed/irrigated", 40, 40, 20)], { ...base, waterRegime: "irrigated" });
    expect(both?.gaps.some((g) => g.startsWith("fertilizer_dose_written_for_other_water_regime"))).toBe(false);
  });
  it("a row written for the land's regime outranks the general row, which outranks the other regime's row", () => {
    expect(selectFertilizerRow(cerealB, { ...base, waterRegime: "rainfed" })?.row.id).toBe("1-rainfed-heavy");
    expect(selectFertilizerRow(cerealB, { ...base, waterRegime: "irrigated" })?.row.id).toBe("5-general");
  });
  it("regime unknown: the general row is used, not a regime-specific one", () => {
    expect(selectFertilizerRow(cerealB, { ...base, waterRegime: null })?.row.id).toBe("5-general");
    expect(selectFertilizerRow(cerealB, base)?.row.id).toBe("5-general");
  });
  it("regime unknown and only rows for different regimes exist: no dose is guessed", () => {
    expect(selectFertilizerRow(cerealA, { ...base, waterRegime: null })).toBeNull();
  });
  it("regime unknown and every row names the same regime: behaviour is unchanged (that row is used)", () => {
    expect(selectFertilizerRow([cerealA[1]], { ...base, waterRegime: null })?.row.id).toBe("9-irrigated");
  });
  it("rows that still tie with different doses are reported, not hidden", () => {
    const tie = [row("1-light", "rabi rainfed light soil", 25, 0, 0), row("2-heavy", "rabi rainfed heavy soil", 60, 30, 0)];
    const r = selectFertilizerRow(tie, { ...base, waterRegime: "rainfed" });
    expect(r?.gaps).toContain("fertilizer_rows_tied_selected_by_row_id:2");
    expect(selectFertilizerRow(cerealA, { ...base, waterRegime: "irrigated" })?.gaps.some((g) => g.startsWith("fertilizer_rows_tied"))).toBe(false);
  });
  it("the soil-test class still outranks the water regime match", () => {
    const rows = [row("1-irrigated", "irrigated", 120, 60, 40), { ...row("2-low", null, 150, 75, 50), soil_fertility_class: "low" }];
    expect(selectFertilizerRow(rows, { ...base, soilFertilityClass: "low", waterRegime: "irrigated" })?.row.id).toBe("2-low");
  });
});

describe("the land's water regime is read from the water source master", () => {
  const sources = [{ value: "well", is_irrigated: true }, { value: "rainfed", is_irrigated: false }, { value: "rainwater_harvesting", is_irrigated: true }];
  const resolve = async (waterSource: string | null) => {
    const db = fakeSupabase({ tables: { lands: [{ id: "L1", area_acres: 1, water_source: waterSource }], water_sources: sources }, rpc: {} } as never) as never;
    return await resolveInputs(db, { landId: "L1", cropName: "x", language: "en" } as never);
  };
  it("classes the land by the master flag, whatever the letter case", async () => {
    expect((await resolve("Well")).waterRegime).toBe("irrigated");
    expect((await resolve("rainfed")).waterRegime).toBe("rainfed");
    expect((await resolve("rainwater_harvesting")).waterRegime).toBe("irrigated");
  });
  it("never guesses: no water source, or a value outside the master, is unknown and recorded", async () => {
    for (const v of [null, "Rainwater"]) {
      const r = await resolve(v);
      expect(r.waterRegime).toBeNull();
      expect(r.gaps).toContain("water_regime_unknown");
    }
    expect((await resolve("well")).gaps).not.toContain("water_regime_unknown");
  });
});
