// 2026-12-29 — faults found in the audit of a sugarcane schedule: advice of another planting season on the card, one water
// card for eight months, work of an insect's season without a date, and sentences lost when the farmer's text was written.
import { assert, assertEquals } from "https://deno.land/std@0.208.0/assert/mod.ts";
import { ruleScheduleSetting, rulesForSchedule } from "../../../supabase/functions/ai-smart-schedule/db/rule-schedule-settings.ts";
import { runsInMonths, seasonRuns } from "../../../supabase/functions/ai-smart-schedule/generator/calendar-runs.ts";
import { perAcreAmountsForField } from "../../../supabase/functions/ai-smart-schedule/generator/field-dose.ts";
import { composeFarmerText, leftoverEnglish, missingLines, readComposed, type TaskFacts } from "../../../supabase/functions/ai-smart-schedule/generator/compose-farmer-text.ts";

const setting = (rule_id: string, season_applicable: unknown) => [rule_id, ruleScheduleSetting({ rule_id, season_applicable })] as const;
const left = (season: string | null, seasonNames: string[], season_applicable: unknown) =>
  rulesForSchedule([{ rule_id: "R" }], new Map([setting("R", season_applicable)]), null, { season, seasonNames }).rules.length;

Deno.test("a rule of another planting season is not placed; an unknown season or name never hides a rule", () => {
  const names = ["early", "mid", "late"];
  assertEquals(left("early", names, ["early"]), 1);
  assertEquals(left("early", names, ["mid", "late"]), 0);
  assertEquals(left(null, names, ["mid"]), 1);
  assertEquals(left("early", names, ["kharif"]), 1);
  assertEquals(left("early", names, null), 1);
});

const YEAR = [
  { season: "summer", months: [3, 4, 5], minDays: 8, maxDays: 10, note: null },
  { season: "monsoon", months: [6, 7, 8, 9], minDays: 14, maxDays: 15, note: null },
  { season: "winter", months: [10, 11, 12, 1, 2], minDays: 18, maxDays: 20, note: null },
];
Deno.test("a long stage is cut by the season of the year, without a gap or an overlap", () => {
  const runs = seasonRuns("2026-07-10", 180, 419, YEAR);
  assertEquals(runs.map((r) => r.season.season), ["winter", "summer", "monsoon"]);
  assertEquals([runs[0].from, runs.at(-1)!.to], [180, 419]);
  for (let i = 1; i < runs.length; i++) assertEquals(runs[i].from, runs[i - 1].to + 1);
  assertEquals(seasonRuns("2026-07-10", 180, 419, YEAR.slice(0, 2)), []); // a month without a season: the card stays whole
  assertEquals(seasonRuns(null, 0, 10, YEAR), []);
});
Deno.test("work of given months is dated in those months only", () => {
  assertEquals(runsInMonths("2026-07-10", 0, 100, [8]), [{ from: 22, to: 52 }]);
  assertEquals(runsInMonths("2026-07-10", 0, 24, [8], 10), []);
});
Deno.test("things counted per acre are worked out for the field as whole numbers", () => {
  assert(String(perAcreAmountsForField("Put up 2 pheromone traps per acre.", 1.96)).includes("4 pheromone traps"));
  assert(String(perAcreAmountsForField("Tie 2 to 3 egg cards per acre.", 0.5)).includes("1 to 2 egg cards"));
  assert(!/12000|plants/.test(String(perAcreAmountsForField("Keep 6000 plants per acre.", 2) ?? "")));
});

const facts = (over: Partial<TaskFacts> = {}): TaskFacts => ({
  index: 0, task_type: "advisory", stage_name: "S1", phase: null, days_from_sowing: 10, window: null,
  fallback_name: "Dip", fallback_description: "Dip the material for 30 minutes.", fallback_instructions: ["Only where the soil is dry, water it first."],
  quantity: null, water_volume: null, inputs: [], product_equivalents: [], phi_days: null, condition: null, recurrence: null,
  source_text: ["Dip the material for 30 minutes.", "Only where the soil is dry, water it first."], precautions: ["Wear gloves."], ...over,
});
const GOOD = { i: 0, task_name: "बुडवा", task_description: { text: "बेणे 30 मिनिटे बुडवा.", from: [1] }, instructions: [{ text: "जमीन कोरडी असेल तरच आधी पाणी द्या.", from: [2] }], precautions: ["हातमोजे घाला."] };

Deno.test("a sentence left out of the farmer's text is found", () => {
  const f = facts();
  assertEquals(missingLines(readComposed(GOOD, f), f), []);
  assertEquals(missingLines(readComposed({ ...GOOD, instructions: [] }, f), f), [2]);
  // it says that it carries the line, but the amount is gone
  assertEquals(missingLines(readComposed({ ...GOOD, task_description: { text: "बेणे बुडवा.", from: [1] } }, f), f), [1]);
  // the per-acre line may be carried by the next line, which gives the farmer's own field
  const dose = facts({ source_text: ["Give 10 kg in 200 litres per acre.", "For this field of 2 acres: 10 kg per acre is 20 kg."] });
  assertEquals(missingLines({ task_name: "खत", task_description: "2 एकरासाठी 20 kg द्या.", instructions: [], covers: [1, 2] }, dose), []);
});
Deno.test("English words left in the farmer's text are found; names in brackets and symbols are not", () => {
  const say = (text: string) => leftoverEnglish({ task_name: "नाव", task_description: text, instructions: [] }, facts(), "mr");
  assertEquals(say("4 feet अंतर, 8 to 10 दिवस"), ["feet", "to"]);
  assertEquals(say("ट्रायकोडर्मा (Trichoderma viride) 5 kg, 200 ml, 54 °C"), []);
  assertEquals(leftoverEnglish({ task_name: "Dip", task_description: "Dip it", instructions: [] }, facts(), "en"), []);
});

Deno.test("a card that loses a line is written again; one that never keeps it stays for the follow-up", async () => {
  const realFetch = globalThis.fetch; Deno.env.set("OPENAI_API_KEY", "test-key");
  const run = async (answers: unknown[]) => {
    const asked: string[] = [];
    globalThis.fetch = ((_u: unknown, init: RequestInit) => {
      asked.push(String(init.body));
      return Promise.resolve(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ tasks: [answers[Math.min(asked.length, answers.length) - 1]] }) } }] }), { status: 200 }));
    }) as typeof fetch;
    // deno-lint-ignore no-explicit-any
    const out = await composeFarmerText([facts()], "mr", 40_000, { db: null as any });
    return { out, asked };
  };
  try {
    const second = await run([{ ...GOOD, instructions: [] }, GOOD]);
    assertEquals([second.asked.length, second.out.composedCount], [2, 1]);
    assert(second.asked[1].includes("source lines 2 were left out"));
    assertEquals(second.out.tasks[0].precautions, ["हातमोजे घाला."]);
    const never = await run([{ ...GOOD, instructions: [] }]);
    assertEquals([never.asked.length, never.out.composedCount], [2, 0]);
    assertEquals(never.out.tasks[0].task_description, facts().fallback_description);
    const english = await run([{ ...GOOD, precautions: ["Wear gloves."] }]);
    assertEquals(english.out.composedCount, 0);
  } finally { globalThis.fetch = realFetch; }
});
