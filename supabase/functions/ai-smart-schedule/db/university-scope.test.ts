// Run: deno test supabase/functions/ai-smart-schedule/db/university-scope.test.ts
// The land's own agricultural university first, for any crop and any practice table.
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { preferOwnUniversity, universityTier, withRuleUniversity } from "./university-scope.ts";
import { applyRegionalStageWindows, type RegionalStageWindow, type StageRow } from "./agronomy-repo.ts";
import { selectFertilizerRow } from "../generator/fertilizer-selection.ts";
import { classifySowingWindow } from "../generator/sowing-window.ts";

const rules = [
  { rule_id: "A_IRR_1", category: "irrigation", university_code: "UNI_A" },
  { rule_id: "A_IRR_2", category: "irrigation", university_code: "UNI_A" },
  { rule_id: "B_IRR_1", category: "irrigation", university_code: "UNI_B" },
  { rule_id: "B_WEED_1", category: "weed", university_code: "UNI_B" },
  { rule_id: "STATE_WEED_1", category: "weed", university_code: null },
  { rule_id: "NATIONAL_PEST_1", category: "pest" },
];
const practice = (r: { category: string }) => r.category;

Deno.test("tier: own, shared, other; unknown land university makes every named row 'other'", () => {
  assertEquals(universityTier({ university_code: "uni_a " }, "UNI_A"), "own");
  assertEquals(universityTier({ university_code: null }, "UNI_A"), "shared");
  assertEquals(universityTier({}, "UNI_A"), "shared");
  assertEquals(universityTier({ university_code: "UNI_B" }, "UNI_A"), "other");
  assertEquals(universityTier({ university_code: "UNI_B" }, null), "other");
});

Deno.test("rules: own university's practice sets aside the other university's rows of that practice only", () => {
  const forB = preferOwnUniversity(rules, "UNI_B", practice);
  assertEquals(forB.rows.map((r) => r.rule_id), ["B_IRR_1", "B_WEED_1", "STATE_WEED_1", "NATIONAL_PEST_1"]);
  assertEquals(forB.superseded, [{ practice: "irrigation", count: 2 }]);
});

Deno.test("rules: a university with no rows of its own keeps every rule it has today (no gap)", () => {
  const forC = preferOwnUniversity(rules, "UNI_C", practice);
  assertEquals(forC.rows.length, rules.length);
  assertEquals(forC.superseded, []);
  // UNI_A has irrigation only: the other university's weed rule still serves its lands.
  const forA = preferOwnUniversity(rules, "UNI_A", practice);
  assertEquals(forA.rows.map((r) => r.rule_id), ["A_IRR_1", "A_IRR_2", "B_WEED_1", "STATE_WEED_1", "NATIONAL_PEST_1"]);
});

Deno.test("rules: land university not known changes nothing", () => {
  assertEquals(preferOwnUniversity(rules, null, practice).rows, rules);
  assertEquals(preferOwnUniversity(rules, "", practice).rows, rules);
});

Deno.test("rules: university copied onto rows fetched without the column; empty map leaves rows untouched", () => {
  const bare = [{ rule_id: "X" }, { rule_id: "Y" }];
  assertEquals(withRuleUniversity(bare, new Map()), bare);
  assertEquals(withRuleUniversity(bare, new Map([["Y", "UNI_A"]])), [{ rule_id: "X", university_code: null }, { rule_id: "Y", university_code: "UNI_A" }]);
});

const fertCtx = (regime: string, uni: string | null) => ({ regionCode: "IN-XX", universityCode: uni, soilFertilityClass: null, methodCodes: ["line_sowing"], cropCycle: null, waterRegime: regime, sowingClass: null, season: null, varietyId: null, seasonVocabulary: [], methodVocabulary: ["line_sowing"], cycleVocabulary: [] });
const fertRows = [
  { id: "1-a-irrigated", region_code: "IN-XX", university_code: "UNI_A", cultivation_context: "irrigated" },
  { id: "2-b-irrigated", region_code: "IN-XX", university_code: "UNI_B", cultivation_context: "irrigated" },
  { id: "3-a-rainfed", region_code: "IN-XX", university_code: "UNI_A", cultivation_context: "rainfed" },
  { id: "4-state-irrigated", region_code: "IN-XX", university_code: null, cultivation_context: "irrigated" },
];
const pickFert = (uni: string | null, regime: string) => selectFertilizerRow(fertRows, fertCtx(regime, uni))?.row.id;

Deno.test("fertilizer: among programmes that fit equally, own university, then whole state, then another university", () => {
  assertEquals(pickFert("UNI_B", "irrigated"), "2-b-irrigated");
  assertEquals(pickFert("UNI_A", "irrigated"), "1-a-irrigated");
  assertEquals(pickFert("UNI_C", "irrigated"), "4-state-irrigated");
  assertEquals(pickFert(null, "irrigated"), "4-state-irrigated");
});

Deno.test("fertilizer: the land's water regime decides before the university does", () => {
  // UNI_B publishes only an irrigated programme: its rainfed land takes the state's rainfed one.
  assertEquals(pickFert("UNI_B", "rainfed"), "3-a-rainfed");
});

Deno.test("fertilizer: water regime not known and programmes differ by regime -> not guessed, whoever published them", () => {
  const rows = [
    { id: "1", region_code: "IN-XX", university_code: "UNI_A", cultivation_context: "irrigated" },
    { id: "2", region_code: "IN-XX", university_code: "UNI_B", cultivation_context: "rainfed" },
  ];
  assertEquals(selectFertilizerRow(rows, { ...fertCtx("", "UNI_A"), waterRegime: null }), null);
});

const win = (id: string, uni: string | null, sm: number, sd: number, em: number, ed: number, regime: string | null = null) =>
  ({ id, university_code: uni, cultivation_method: "line_sowing", region_code: "IN-XX", season: "rabi", window_class: "timely", water_regime: regime, window_event: "sowing", start_month: sm, start_day: sd, end_month: em, end_day: ed });
const winCtx = (uni: string | null, regime: string | null = null) => ({ regionCode: "IN-XX", universityCode: uni, methodCodes: ["line_sowing"], waterRegime: regime, sowingDate: "2026-10-20", transplantDate: null });

Deno.test("sowing window: own university's windows are used whole; without any, the state's windows", () => {
  const rows = [win("a", "UNI_A", 11, 1, 11, 15), win("b", "UNI_B", 10, 15, 10, 31)];
  const forB = classifySowingWindow(rows, winCtx("UNI_B"));
  assertEquals([forB.status, forB.row?.id], ["inside", "b"]);
  // 20 October is outside UNI_A's window (1-15 November); UNI_B's window is not borrowed.
  assertEquals(classifySowingWindow(rows, winCtx("UNI_A")).status, "outside");
  // A university with no window of its own sees what a land with no university sees.
  assertEquals(classifySowingWindow(rows, winCtx("UNI_C")).status, classifySowingWindow(rows, winCtx(null)).status);
});

Deno.test("sowing window: own university has no window for this water regime -> the state's window serves", () => {
  const rows = [win("a-irrigated", "UNI_A", 11, 1, 11, 15, "irrigated"), win("b-rainfed", "UNI_B", 10, 15, 10, 31, "rainfed")];
  const forA = classifySowingWindow(rows, winCtx("UNI_A", "rainfed"));
  assertEquals([forA.status, forA.row?.id], ["inside", "b-rainfed"]);
});

Deno.test("stage windows: own university > whole state > other university, then the most specific", () => {
  const stage = { id: "s1", stage_code: "TILLERING", das_min: 20, das_max: 40 } as unknown as StageRow;
  const w = (id: string, uni: string | null, min: number, max: number, season: string | null = null): RegionalStageWindow =>
    ({ id, stage_uuid: "s1", region_code: "IN-XX", university_code: uni, cultivation_method: null, season, window_class: null, water_regime: null, stage_present: true, das_min_override: min, das_max_override: max, das_reference: null } as unknown as RegionalStageWindow);
  const windows = [w("1", "UNI_A", 18, 30, "rabi"), w("2", null, 21, 35), w("3", "UNI_B", 25, 45)];
  const run = (uni: string | null) => applyRegionalStageWindows([stage], windows, null, { regionCode: "IN-XX", waterRegime: null, season: "rabi", sowingClass: null, universityCode: uni })[0];
  assertEquals([run("UNI_B").das_min, run("UNI_B").das_max], [25, 45]);
  assertEquals([run("UNI_A").das_min, run("UNI_A").das_max], [18, 30]);
  // A university with no window of its own: the state-wide window, not a sister university's more specific one.
  assertEquals([run("UNI_C").das_min, run("UNI_C").das_max], [21, 35]);
});
