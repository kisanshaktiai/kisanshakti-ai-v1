// getFertilizerPlan must hand each DB vocabulary to the selection under its own name (2026-12-20).
// The three vocabularies (cultivation methods, crop cycles, seasons) are fetched together; a swapped
// order silently disables the cycle and season gates. This test runs the real repository function on
// a fake database and fails if a ratoon crop is given a plant-crop dose, or a season its neighbour's.
import { describe, expect, it } from "vitest";
import { getFertilizerPlan } from "../../supabase/functions/ai-smart-schedule/db/agronomy-repo";
import { fakeSupabase } from "./fixtures/fake-supabase";

const row = (id: string, context: string, n: number, variety: string | null = null) =>
  ({ id, crop_code: "x", region_code: "IN-MH", soil_fertility_class: "medium", cultivation_context: context, n_kg_ha: n, p2o5_kg_ha: 10, k2o_kg_ha: 10,
     split_schedule: '[{"nutrient":"N","percent":100,"das":0}]', review_status: "approved", variety_id: variety });
const db = () => fakeSupabase({ rpc: {}, tables: {
  fertilizer_recommendation_master: [row("1-a", "adsali plant crop", 400), row("2-r", "ratoon", 250), row("3-sv", "suru plant crop, variety V", 312, "V"), row("9-s", "suru plant crop", 251),
    { ...row("0-p", "adsali plant crop pending", 999), review_status: "pending" }],
  cultivation_method_master: [{ method_code: "sett_planted" }, { method_code: "ratoon" }],
  crop_stage_master: [{ crop_code: "x", crop_cycle: "plant", is_active: true }, { crop_code: "x", crop_cycle: "ratoon", is_active: true }],
  scope_vocabulary: [{ domain: "season", code: "all" }, { domain: "season", code: "adsali" }, { domain: "season", code: "suru" }, { domain: "soil", code: "black" }],
} } as never) as never;

describe("getFertilizerPlan vocabulary wiring", () => {
  it("crop cycle gate: a ratoon crop gets the ratoon dose, a plant crop never does", async () => {
    expect((await getFertilizerPlan(db(), "x", "IN-MH", null, ["ratoon"], "ratoon", "irrigated", null, null, null))?.n_kg_ha).toBe(250);
    expect((await getFertilizerPlan(db(), "x", "IN-MH", null, ["sett_planted"], "plant", "irrigated", null, "suru", null))?.n_kg_ha).toBe(251);
  });
  it("season and variety reach the selection", async () => {
    expect((await getFertilizerPlan(db(), "x", "IN-MH", null, ["sett_planted"], "plant", "irrigated", null, "adsali", null))?.n_kg_ha).toBe(400);
    expect((await getFertilizerPlan(db(), "x", "IN-MH", null, ["sett_planted"], "plant", "irrigated", null, "suru", "V"))?.n_kg_ha).toBe(312);
    expect((await getFertilizerPlan(db(), "x", "IN-MH", null, ["sett_planted"], "plant", "irrigated", null, "adsali", "V"))?.n_kg_ha).toBe(400);
  });
  it("only approved rows are read", async () => {
    expect((await getFertilizerPlan(db(), "x", "IN-MH", null, ["sett_planted"], "plant", "irrigated", null, "adsali", null))?.n_kg_ha).not.toBe(999);
  });
});
