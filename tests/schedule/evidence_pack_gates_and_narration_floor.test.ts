// 2026-12-24 — replay of wheat schedule 139b5ceb (Maharashtra, late sown):
//   (a) the fertilizer programme's nitrogen top-dress and the rule "second urea dose" were two cards
//       for one application; (b) a rule worded "55 days after sowing" was dated on day 45;
//   (c) the card "Apply fertilizer: N + P + K" could never pass the language gate.
import { describe, expect, it } from "vitest";
import {
  baselineCarriesFertilizerProgramme, buildAgronomicEvidencePack, placeRuleCandidate,
} from "../../supabase/functions/ai-smart-schedule/harness/evidence-pack";
import { gateRejection, hasFarmerLanguageQuality, isFaithful, withoutFactTerms } from "../../supabase/functions/ai-smart-schedule/generator/narrate";
import { MAX_SWEEP_ATTEMPTS, productNamesOf } from "../../supabase/functions/ai-smart-schedule/generator/narrate-pending";
import { regionalIrrigationRules, stageHoldingDayZero } from "../../supabase/functions/ai-smart-schedule/generator/baseline-generator";

const stage = (code: string, min: number, max: number, extra: Record<string, unknown> = {}) =>
  ({ id: `id-${code}`, stage_code: `X_${code.toUpperCase()}`, growth_stage: code, das_min: min, das_max: max, das_reference: "sowing", ...extra }) as any;
const stages = [stage("sowing", 0, 7), stage("cri", 18, 24), stage("jointing", 45, 59), stage("flowering", 60, 79), stage("maturity", 102, 122)];
const rule = (id: string, extra: Record<string, unknown>) => ({
  rule_id: id, category: "nutrition", action_type: "recommend", trigger_class: "CONTEXT_SCHEDULE", stage_applicable: ["jointing"],
  action_text: "Do the stated work.", is_active: true, requires_field_action: true, ...extra,
});

describe("rule candidate placement follows the baseline's rule timing", () => {
  it("dates a CONTEXT_SCHEDULE rule on the day its verified text states, inside its stage", () => {
    const r = rule("R55", { action_text: "Spray the stated grade now, 55 days after sowing: 200 g in 10 litres of water." });
    expect(placeRuleCandidate(r, stages, null, "first")).toMatchObject({ das: 55, gap: null });
    expect(placeRuleCandidate(r, stages, null, "first")?.stage.growth_stage).toBe("jointing");
  });
  it("uses the typed crop age before the text", () => {
    const r = rule("RAGE", { crop_age_days_min: 50, crop_age_days_max: 52, action_text: "55 days after sowing" });
    expect(placeRuleCandidate(r, stages, null, "first")?.das).toBe(50);
  });
  it("keeps the stage start and names the gap when the stated day is outside the named stage", () => {
    const r = rule("ROUT", { action_text: "Do it 70 days after sowing." });
    expect(placeRuleCandidate(r, stages, null, "first")).toMatchObject({ das: 45, gap: "rule_relative_timing_outside_named_stage:ROUT" });
  });
  it("picks the stage that holds the stated day when the rule names several", () => {
    const r = rule("R70", { stage_applicable: ["jointing", "flowering"], action_text: "Spray again now, 70 days after sowing." });
    const hit = placeRuleCandidate(r, stages, null, "first");
    expect(hit?.das).toBe(70); expect(hit?.stage.growth_stage).toBe("flowering");
  });
  it("leaves an observation rule at the start of its stage", () => {
    const r = rule("ROBS", { trigger_class: "OBSERVATION", action_text: "If seen, act 55 days after sowing." });
    expect(placeRuleCandidate(r, stages, null, "first")).toMatchObject({ das: 45, gap: null });
  });
  it("keeps end-of-crop rules at the last named stage and returns null when no stage matches", () => {
    const r = rule("RLAST", { stage_applicable: ["flowering", "maturity"], action_text: "Harvest 100 days after sowing." });
    expect(placeRuleCandidate(r, stages, null, "last")?.das).toBe(102);
    expect(placeRuleCandidate(rule("RNONE", { stage_applicable: ["tasseling"] }), stages, null, "first")).toBeNull();
  });
});

// Minimal read-only stand-in for the tables the evidence pack reads.
function fakeDb(tables: Record<string, any[]>) {
  const chain = (rows: any[]): any => new Proxy({}, {
    get(_t, prop) {
      if (prop === "then") return (resolve: (v: unknown) => void) => resolve({ data: rows, error: null });
      return () => chain(rows);
    },
  });
  return { from: (table: string) => chain(tables[table] ?? []) } as any;
}
const inputs = { cropCode: "anycrop", regionCode: "IN-XX", varietyName: null, varietyId: null, sowingDate: "2026-12-17", transplantDate: null, cultivationMethod: "direct_seeded", stageClockMethod: "direct_seeded", farmingPolicy: null } as any;
const programmeCard = { task_type: "nutrition", rule_ids: [], source_refs: [], resources: { requirement_semantics: "BASELINE", dose_basis: "state_recommended_dose" } } as any;
const otherCard = { task_type: "irrigation", rule_ids: [], source_refs: [], resources: { requirement_semantics: "BASELINE" } } as any;
const rules = [
  rule("TOPDRESS_DOSE", { stage_applicable: ["cri"], is_programme_dose: true, action_text: "Give the second urea dose now, 21 days after sowing." }),
  rule("FOLIAR_FEED", { is_programme_dose: false, action_text: "Spray the stated grade now, 55 days after sowing." }),
];
const ids = (pack: any) => pack.candidates.filter((c: any) => c.kind === "RULE_ACTION").map((c: any) => c.evidence.rule_id).sort();

describe("one dose authority also holds for rule candidates", () => {
  it("recognises the baseline's programme cards", () => {
    expect(baselineCarriesFertilizerProgramme([otherCard, programmeCard])).toBe(true);
    expect(baselineCarriesFertilizerProgramme([otherCard])).toBe(false);
  });
  it("does not offer a programme-dose rule when the programme is on the calendar; other nutrition rules stay", async () => {
    const pack = await buildAgronomicEvidencePack(fakeDb({ decision_rules: rules }), inputs, stages, [programmeCard]);
    expect(ids(pack)).toEqual(["FOLIAR_FEED"]);
    expect(pack.candidates.find((c: any) => c.evidence?.rule_id === "FOLIAR_FEED").task.days_from_sowing).toBe(55);
  });
  it("offers the programme-dose rule when there is no programme (it is then the only dose guidance)", async () => {
    const pack = await buildAgronomicEvidencePack(fakeDb({ decision_rules: rules }), inputs, stages, [otherCard]);
    expect(ids(pack)).toEqual(["FOLIAR_FEED", "TOPDRESS_DOSE"]);
    expect(pack.candidates.find((c: any) => c.evidence?.rule_id === "TOPDRESS_DOSE").task.days_from_sowing).toBe(21);
  });
});

describe("language gate: a product label is a fact, not untranslated text", () => {
  const ssp = "Single Super Phosphate (SSP) 16% P2O5";
  const src = `Equivalent product quantity: 31.87 kg ${ssp} (16% P2O5)`;
  const mr = `यासाठी 31.87 kg ${ssp} (16% P2O5) वापरा.`;
  it("rejected the correct line before, accepts it with the task's product names", () => {
    expect(hasFarmerLanguageQuality(mr, "mr", src)).toBe(false);
    expect(hasFarmerLanguageQuality(mr, "mr", src, [ssp])).toBe(true);
  });
  it("accepts the same line in other scripts", () => {
    expect(hasFarmerLanguageQuality(`இதற்கு 31.87 kg ${ssp} (16% P2O5) பயன்படுத்துங்கள்.`, "ta", src, [ssp])).toBe(true);
  });
  it("still rejects English left untranslated around the product name", () => {
    expect(hasFarmerLanguageQuality(`Equivalent product quantity: 31.87 kg ${ssp} (16% P2O5)`, "mr", src, [ssp])).toBe(false);
    expect(hasFarmerLanguageQuality(`Equivalent product quantity: 31.87 kg ${ssp} (16% P2O5) द्या`, "mr", src, [ssp])).toBe(false);
    expect(hasFarmerLanguageQuality("Apply Potassium fertilizer द्या", "mr", "Apply Potassium fertilizer", [ssp])).toBe(false);
  });
  it("removes only the supplied names and reads them from the task", () => {
    expect(withoutFactTerms(src, [ssp])).toBe("Equivalent product quantity: 31.87 kg   (16% P2O5)");
    expect(withoutFactTerms(src, undefined)).toBe(src);
    expect(productNamesOf({ product_equivalents: [{ product_name: ssp }, { product_name: ssp }, { product_name: "" }] })).toEqual([ssp]);
    expect(productNamesOf(null)).toEqual([]);
  });
  it("treats a chemical formula as one fact and still catches a changed quantity", () => {
    expect(isFaithful("Apply 5.1 kg of Phosphorus (P2O5 basis) to this field.", "या शेतात 5.1 kg स्फुरद द्या.")).toBe(true);
    expect(isFaithful("Apply 5.1 kg of Phosphorus (P2O5 basis) to this field.", "या शेतात 5.7 kg स्फुरद (P2O5) द्या.")).toBe(false);
    expect(isFaithful("Give 8.33 kg Urea 46% N", "8.33 kg Urea द्या")).toBe(false);
  });
});

// 2026-12-24 (2)
describe("regional irrigation authority", () => {
  const rules = [
    { rule_id: "IRR_STATE_1", category: "irrigation", region_code: "IN-XX" },
    { rule_id: "IRR_STATE_2", category: "Irrigation", region_code: "IN-XX" },
    { rule_id: "IRR_NATIONAL", category: "irrigation", region_code: null },
    { rule_id: "IRR_OTHER_STATE", category: "irrigation", region_code: "IN-YY" },
    { rule_id: "WEED_STATE", category: "weed", region_code: "IN-XX" },
  ];
  it("counts only irrigation rules written for the land's own region", () => {
    expect(regionalIrrigationRules(rules, "IN-XX")).toEqual(["IRR_STATE_1", "IRR_STATE_2"]);
  });
  it("finds none for a region without its own rules, or when the region is unknown", () => {
    expect(regionalIrrigationRules(rules, "IN-ZZ")).toEqual([]);
    expect(regionalIrrigationRules(rules, null)).toEqual([]);
  });
});

describe("a rejected card names its gate", () => {
  const task = { task_name: "Apply fertilizer", task_description: "Apply 5.1 kg of Phosphorus to this field.", instructions: ["Give 8.33 kg Urea.", "Irrigate after it."] };
  it("reports the field and the reason", () => {
    expect(gateRejection(task, { name: "" }, task.instructions, null, "mr", false, false)).toBe("gate:name:missing");
    expect(gateRejection(task, { name: "खत द्या", desc: "या शेतात 5.7 kg स्फुरद द्या." }, task.instructions, null, "mr", true, true)).toBe("gate:desc:numbers(missing 5.1; extra 5.7)");
    expect(gateRejection(task, { name: "खत द्या", desc: "x", instructions: ["a"] }, task.instructions, null, "mr", true, false)).toBe("gate:steps:count_1_of_2");
    expect(gateRejection(task, { name: "खत द्या" }, task.instructions, ["8.33 kg Urea द्या.", "Irrigate after it."], "mr", true, false)).toBe("gate:steps[2]:script");
    expect(gateRejection(task, { name: "खत द्या" }, task.instructions, ["8 kg Urea द्या.", "नंतर पाणी द्या."], "mr", true, false)).toBe("gate:steps[1]:numbers(missing 8.33; extra 8)");
  });
  it("the sweep has an attempt limit", () => { expect(MAX_SWEEP_ATTEMPTS).toBeGreaterThan(0); expect(MAX_SWEEP_ATTEMPTS).toBeLessThanOrEqual(24); });
});

describe("the sowing card's stage", () => {
  const rows = [
    { stage: "land_preparation", from: -180, to: -15 }, { stage: "pre_sowing", from: -30, to: 0 },
    { stage: "sowing", from: 0, to: 7 }, { stage: "germination", from: 0, to: 9 }, { stage: "seedling", from: 10, to: 17 },
  ];
  it("is the stage that holds day 0 and starts latest, not land preparation", () => { expect(stageHoldingDayZero(rows)).toBe("sowing"); });
  it("works without pre-sowing stages and with an open-ended or unknown stage", () => {
    expect(stageHoldingDayZero([{ stage: "nursery", from: 0, to: 25 }, { stage: "main", from: 26, to: 90 }])).toBe("nursery");
    expect(stageHoldingDayZero([{ stage: "open", from: -5, to: null }, { stage: "unknown", from: null, to: null }])).toBe("open");
    expect(stageHoldingDayZero([{ stage: "late", from: 3, to: 9 }])).toBeNull();
  });
});
