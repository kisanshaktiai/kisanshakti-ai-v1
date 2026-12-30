import { describe, expect, it } from "vitest";
import { plannedTransplantDate, purchaseCard, seedlingSourceOf, stagesOfOwnWork, withoutNurseryWork } from "../../supabase/functions/ai-smart-schedule/generator/seedling-source.ts";
import { ruleScheduleSetting, rulesForSchedule } from "../../supabase/functions/ai-smart-schedule/db/rule-schedule-settings.ts";

const stage = (id: string, growth_stage: string) => ({ id, growth_stage, stage_code: growth_stage.toUpperCase() }) as any;
const nursery = stage("n", "nursery"), other = stage("s", "settling_nursery"), field = stage("t", "transplanting");
const card = (st: any, extra = {}) => ({ task_name: "x", stage_uuid: st.id, stage_name: st.growth_stage, stage_key: st.stage_code, resources: {}, ...extra }) as any;

describe("seedlings bought or raised", () => {
  it("only the two answers count", () => {
    expect([seedlingSourceOf("bought"), seedlingSourceOf("own"), seedlingSourceOf("x"), seedlingSourceOf(undefined)]).toEqual(["bought", "own", null, null]);
  });
  it("a farmer who buys has no nursery stage and no nursery card; the others keep them", () => {
    const all = [nursery, other, field], cards = all.map((s) => card(s));
    expect(stagesOfOwnWork(all, "bought")).toEqual([field]);
    expect(stagesOfOwnWork(all, "own")).toEqual(all); expect(stagesOfOwnWork(all, null)).toEqual(all);
    expect(withoutNurseryWork(cards, all, "bought")).toEqual([cards[2]]);
    expect(withoutNurseryWork(cards, all, null)).toEqual(cards);
  });
  it("the planned transplanting day comes from the sowing day and the age", () => {
    expect(plannedTransplantDate("2026-06-15", 25, true)).toBe("2026-07-10");
    expect(plannedTransplantDate("2026-06-15", 25, false)).toBeNull();
    expect(plannedTransplantDate("2026-06-15", 0, true)).toBeNull();
    expect(plannedTransplantDate(null, 25, true)).toBeNull();
  });
  it("the booking card stands today, or on the sowing day of the nursery, and only while planting is ahead", () => {
    const f = { home: field, homeOrder: 2, plantingDay: 30, subject: "Crop", countLine: "About 100 seedlings are needed for 1 acre.", rule: null };
    expect(purchaseCard({ ...f, todayDay: 12 })!.days_from_sowing).toBe(12);
    expect(purchaseCard({ ...f, todayDay: -20 })!.days_from_sowing).toBe(0);
    expect(purchaseCard({ ...f, todayDay: 12 })!.task_description).toContain("about 30 days old");
    expect(purchaseCard({ ...f, todayDay: 30 })).toBeNull(); expect(purchaseCard({ ...f, todayDay: 90 })).toBeNull();
  });
  it("a rule written for one answer is placed for that answer only", () => {
    const rules = [{ rule_id: "A" }, { rule_id: "B" }, { rule_id: "C" }];
    const settings = new Map([["A", ruleScheduleSetting({ rule_id: "A", conditions_json: { seedling_source: "bought" } })], ["B", ruleScheduleSetting({ rule_id: "B", conditions_json: { seedling_source: "own" } })], ["C", ruleScheduleSetting({ rule_id: "C" })]]);
    const ids = (seedlingSource: "bought" | "own" | null) => rulesForSchedule(rules, settings, null, { season: null, seasonNames: [], seedlingSource }).rules.map((r) => r.rule_id);
    expect(ids("bought")).toEqual(["A", "C"]); expect(ids("own")).toEqual(["B", "C"]); expect(ids(null)).toEqual(["B", "C"]);
  });
});
