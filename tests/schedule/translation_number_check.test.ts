// Cards that stayed "translation pending" on schedules 7b8dc92f and 06267626: the texts below are the saved source lines.
import { describe, expect, it } from "vitest";
import { gateRejection, isFaithful, numberDifference, sentencesOf } from "../../supabase/functions/ai-smart-schedule/generator/narrate.ts";
import { boundaryProblem, numberWordsOf, type TaskFacts } from "../../supabase/functions/ai-smart-schedule/generator/compose-farmer-text.ts";

const NPK = "Apply 40.47 kg of Nitrogen (N) to this field. Apply 21.5 kg of Phosphorus (P2O5 basis) to this field. Apply 21.5 kg of Potassium (K2O basis) to this field.";
const PSB = "Drench the soil 60 days after transplanting with liquid phosphate solubilising bacteria (PSB), 0.4 litre per acre, and liquid potash mobilising bacteria (KMB), 0.4 litre per acre, mixed in 40 litres per acre of water.";
const EPN = "Drench the soil with nematodes, 5 kg per acre in 200 litres per acre of water. A second drench follows two months later.";

describe("number check of a translated line", () => {
  it("accepts one shared amount when every named item stands in the line", () => {
    expect(isFaithful(NPK, "40.47 किलो नत्र द्या. स्फुरद (P2O5) आणि पालाश (K2O) प्रत्येकी 21.5 किलो द्या.")).toBe(true);
    expect(isFaithful(PSB, "60 दिवसांनी (PSB) आणि (KMB) प्रत्येकी 0.4 लिटर 40 लिटर पाण्यात द्या.")).toBe(true);
  });
  it("refuses a shared amount when one of the items is gone", () => {
    expect(numberDifference(NPK, "40.47 किलो नत्र आणि 21.5 किलो स्फुरद (P2O5) द्या.")).toEqual({ missing: ["21.5"], extra: [] });
    expect(isFaithful("Give 5 kg now and 5 kg later.", "आता 5 किलो द्या.")).toBe(false);
  });
  it("accepts digits for a number the source writes as a word", () => {
    expect(isFaithful(EPN, "एकरी 5 किलो 200 लिटर पाण्यात द्या. 2 महिन्यांनी 2 री आळवणी करा.")).toBe(true);
    expect(numberWordsOf("one month, a second time")).toEqual(["1", "2"]);
  });
  it("still refuses a changed, dropped or invented number", () => {
    expect(isFaithful(EPN, "एकरी 6 किलो 200 लिटर पाण्यात द्या.")).toBe(false);
    expect(isFaithful(EPN, "एकरी 5 किलो पाण्यात द्या.")).toBe(false);
    expect(isFaithful(EPN, "एकरी 5 किलो 200 लिटर पाण्यात द्या. 3 महिन्यांनी पुन्हा द्या.")).toBe(false);
  });
  it("names the numbers in the reason", () => {
    const r = gateRejection({ task_name: "A", task_description: EPN }, { name: "अ", desc: "5 किलो, 3 महिने" }, [], [], "mr", true, true);
    expect(r).toBe("gate:desc:numbers(missing 200; extra 3)");
  });
  it("splits a description into sentences without cutting a decimal number", () => {
    expect(sentencesOf(NPK)).toHaveLength(3);
    expect(sentencesOf("Give 2.5 kg. Then water.")).toEqual(["Give 2.5 kg.", "Then water."]);
  });
});

describe("the reason a written card is refused", () => {
  const f = { index: 0, task_type: "pest_management", stage_name: "s", phase: null, days_from_sowing: 42, window: null, fallback_name: "x", fallback_description: EPN, fallback_instructions: [], quantity: null, water_volume: null, inputs: [], product_equivalents: [], phi_days: null, condition: null, recurrence: null, source_text: [EPN] } as TaskFacts;
  const card = (d: string) => ({ task_name: "हुमणी नियंत्रण", task_description: d, instructions: [] });
  it("names the invented number", () => expect(boundaryProblem(card("एकरी 7 किलो द्या आणि पाणी द्या."), f, "mr")).toContain("7"));
  it("passes a number word written in digits", () => expect(boundaryProblem(card("एकरी 5 किलो 200 लिटर पाण्यात द्या. 2 महिन्यांनी पुन्हा द्या."), f, "mr")).toBeNull());
});
