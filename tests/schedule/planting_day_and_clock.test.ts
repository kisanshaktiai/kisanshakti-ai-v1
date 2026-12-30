import { describe, expect, it } from "vitest";
import { clockEventOf, closeNurseryWorkAtTransplant, gatherPlantingOperation } from "../../supabase/functions/ai-smart-schedule/generator/timeline-integrity.ts";
const st = (id: string, g: string, clock: string, a: number, b: number) => ({ id, crop_code: "any", growth_stage: g, stage_code: g.toUpperCase(), das_min: a, das_max: b, clock_reference: clock, das_reference: clock } as any);
const nursery = st("n", "nursery", "nursery_sowing", 0, 35), tp = st("t", "transplanting", "nursery_sowing", 30, 35), est = st("e", "establishment", "transplanting", 0, 44);
const order = [nursery, tp, est].map((stage, i) => ({ rank: i + 1, from: stage.das_min, to: stage.das_max, stage }));
const card = (stage: any, type: string, day: number, extra = {}) => ({ task_name: "x", task_type: type, task_description: "", instructions: [], days_from_sowing: day, stage_uuid: stage.id, stage_key: stage.stage_code, stage_name: stage.growth_stage, stage_order: 1, resources: {}, ...extra } as any);

describe("planting day of a transplanted crop", () => {
  it("puts one-time nursery work before the seedlings leave the nursery", () => {
    const t = card(nursery, "nutrition", 30), planting = card(tp, "sowing", 25);
    expect(closeNurseryWorkAtTransplant([t, planting], [nursery, tp, est], 25)).toBe(1);
    expect(t.days_from_sowing).toBe(24); expect(planting.days_from_sowing).toBe(25);
  });
  it("leaves nursery work alone when the seedlings stay long enough", () => {
    const t = card(nursery, "nutrition", 30);
    expect(closeNurseryWorkAtTransplant([t], [nursery, tp, est], 35)).toBe(0); expect(t.days_from_sowing).toBe(30);
  });
  it("files both planting cards under one stage, and nothing else", () => {
    const own = card(tp, "sowing", 25), rule = card(est, "sowing", 25), water = card(est, "irrigation", 25), late = card(est, "sowing", 35);
    expect(gatherPlantingOperation([own, rule, water, late], order, 25)).toBe(1);
    expect(rule.stage_uuid).toBe("t"); expect(water.stage_uuid).toBe("e"); expect(late.stage_uuid).toBe("e");
    expect(gatherPlantingOperation([card(est, "sowing", 0)], order, null)).toBe(0);
  });
  it("names the event the days are counted from", () => {
    expect(clockEventOf(card(est, "irrigation", 161, { resources: { stage_clock: { reference: "transplanting", days_after_transplanting: 136, transplanted_on_day: 25 } } }), "settling")).toEqual({ name: "the day the seedlings were planted in the field", offset: 25 });
    expect(clockEventOf(card(est, "irrigation", 40), "seed")).toEqual({ name: "the day of sowing", offset: 0 });
    expect(clockEventOf(card(nursery, "nutrition", 24), "settling", true).name).toBe("the day the nursery was sown");
    expect(clockEventOf(card(est, "irrigation", 40), "sett").name).toBe("the day of planting");
  });
});
