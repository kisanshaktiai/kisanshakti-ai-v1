// Live schedule d21b7989 (transplanted brinjal, 2026-12-02): nursery watering and nursery inspection
// kept the stage graph's default window (day 0 to 30) although the farmer recorded transplanting on
// day 25, so nursery work was asked for after the seedlings were in the field. The rule is read from
// the stage data (clock_reference / das_reference = nursery_sowing), so it is checked here on the stage
// shapes of every transplanted crop in crop_stage_master as of 2026-12-02, and on crops it must not touch.
import { describe, expect, it } from "vitest";
import { computeTransplantOffset, generateBaseline } from "../../supabase/functions/ai-smart-schedule/generator/baseline-generator";
import { closeNurseryWorkAtTransplant } from "../../supabase/functions/ai-smart-schedule/generator/timeline-integrity";
import type { StageRow } from "../../supabase/functions/ai-smart-schedule/db/agronomy-repo";
import type { BaselineTask } from "../../supabase/functions/ai-smart-schedule/generator/baseline-generator";
import { fixture, INPUTS, stages } from "./fixtures/brinjal_tp_clock";
import { fakeSupabase } from "./fixtures/fake-supabase";

const st = (id: string, crop: string, growth: string, min: number, max: number, clock: string | null, ref: string | null): StageRow =>
  ({ id, crop_code: crop, growth_stage: growth, stage_code: `${crop}_${growth}`.toUpperCase(), das_min: min, das_max: max, clock_reference: clock, das_reference: ref, gdd_min: null, gdd_max: null, boundary_grace_days: 0 } as unknown as StageRow);
const card = (stage: StageRow, type: string, day: number, every: number, from: number, to: number, text?: string): BaselineTask => ({
  task_name: `${stage.growth_stage} ${type}`, task_type: type, task_description: text ?? "", days_from_sowing: day, anchor_type: "STAGE", anchor_stage: stage.stage_code,
  gdd_target: null, stage_key: stage.stage_code, stage_uuid: stage.id, stage_name: stage.growth_stage, stage_order: 0, priority: "low", weather_dependent: false,
  nutrient: null, quantity: null, estimated_cost: null, rule_ids: [], confidence: null, source_refs: [], instructions: text ? [text] : [], precautions: [],
  recurrence: { interval_days: every, window_start: from, window_end: to, expected_events: Math.floor((to - from) / every) + 1 },
} as unknown as BaselineTask);

describe("nursery repeats end the day before the recorded transplanting", () => {
  it("brinjal end to end: the generator's nursery cards (day 0-30) close at day 27 for 28-day seedlings", async () => {
    const db = fakeSupabase(fixture(true) as never) as never;
    const baseline = await generateBaseline(db, { ...INPUTS, gaps: [] } as never);
    const offset = computeTransplantOffset(stages(true) as never, INPUTS.sowingDate, INPUTS.transplantDate);
    expect(offset).toBe(28);
    const nursery = () => baseline.tasks.filter((t) => t.stage_key === "BRINJAL_NURSERY" && t.recurrence);
    expect(nursery().length).toBeGreaterThan(0);
    expect(nursery().every((t) => t.recurrence!.window_end === 30)).toBe(true);   // the live bug
    const field = baseline.tasks.filter((t) => t.stage_key !== "BRINJAL_NURSERY" && t.recurrence).map((t) => JSON.stringify(t.recurrence));
    const closed = closeNurseryWorkAtTransplant(baseline.tasks, stages(true) as never, offset);
    expect(closed).toBe(nursery().length);
    for (const t of nursery()) {
      expect(t.recurrence!.window_end).toBe(27);
      expect(t.recurrence!.expected_events).toBe(Math.floor((27 - t.recurrence!.window_start) / t.recurrence!.interval_days) + 1);
      expect([t.task_description, ...t.instructions].join(" ")).not.toMatch(/DAS \d+ to 30\b/);
      expect((t.resources as { nursery_window: unknown }).nursery_window).toEqual({ stage_graph_to_das: 30, closed_at_das: 27, basis: "recorded_transplanting" });
    }
    // Field-stage repeats (counted from transplanting) are untouched.
    expect(baseline.tasks.filter((t) => t.stage_key !== "BRINJAL_NURSERY" && t.recurrence).map((t) => JSON.stringify(t.recurrence))).toEqual(field);
  });

  // Stage shapes copied from live crop_stage_master (clock_reference, das_reference), 2026-12-02.
  const shapes: Array<[string, StageRow, number]> = [
    ["brinjal nursery (both fields nursery_sowing)", st("b", "brinjal", "nursery", 0, 30, "nursery_sowing", "nursery_sowing"), 25],
    ["chilli nursery (only das_reference)", st("c", "chilli", "nursery", 0, 30, "sowing", "nursery_sowing"), 28],
    ["onion nursery 0-55 (only das_reference)", st("o", "onion", "nursery", 0, 55, "sowing", "nursery_sowing"), 45],
    ["tomato nursery (only das_reference)", st("t", "tomato", "nursery", 0, 30, "sowing", "nursery_sowing"), 26],
    ["rice nursery 0-24", st("r", "rice", "nursery", 0, 24, "nursery_sowing", "nursery_sowing"), 21],
    ["rice main-field land preparation 15-30", st("rl", "rice", "land_preparation", 15, 30, "sowing", "nursery_sowing"), 25],
    ["sugarcane bud-chip settling nursery 0-35", st("s", "sugarcane", "settling_nursery", 0, 35, "nursery_sowing", "nursery_sowing"), 32],
  ];
  for (const [name, stage, tp] of shapes) {
    it(`${name}: transplanted on day ${tp}, the repeat ends on day ${tp - 1}`, () => {
      const t = card(stage, "irrigation", stage.das_min as number, 2, stage.das_min as number, stage.das_max as number, `Irrigate about every 2 days from DAS ${stage.das_min} to ${stage.das_max}.`);
      expect(closeNurseryWorkAtTransplant([t], [stage], tp)).toBe(1);
      expect(t.recurrence!.window_end).toBe(tp - 1);
      expect(t.task_description).toBe(`Irrigate about every 2 days from DAS ${stage.das_min} to ${tp - 1}.`);
    });
  }

  it("a repeat that would start after the seedlings left becomes one event on its own day", () => {
    const stage = st("rl", "rice", "land_preparation", 15, 30, "sowing", "nursery_sowing");
    const t = card(stage, "land_preparation", 20, 3, 20, 30);
    closeNurseryWorkAtTransplant([t], [stage], 18);
    expect(t.recurrence).toBeNull();
    expect(t.days_from_sowing).toBe(20);
  });

  it("stages counted from transplanting or from sowing are never cut", () => {
    const veg = st("v", "brinjal", "vegetative", 7, 34, "transplanting", "transplanting");
    const wheat = st("w", "wheat", "tillering", 20, 45, null, "sowing");
    const a = card(veg, "irrigation", 32, 4, 32, 59), b = card(wheat, "monitoring", 20, 7, 20, 45);
    expect(closeNurseryWorkAtTransplant([a, b], [veg, wheat], 25)).toBe(0);
    expect(a.recurrence!.window_end).toBe(59);
    expect(b.recurrence!.window_end).toBe(45);
  });

  it("nothing changes without a recorded transplanting, or when the window already ends before it", () => {
    const stage = st("b", "brinjal", "nursery", 0, 30, "nursery_sowing", "nursery_sowing");
    const a = card(stage, "irrigation", 0, 2, 0, 30);
    expect(closeNurseryWorkAtTransplant([a], [stage], null)).toBe(0);
    expect(a.recurrence!.window_end).toBe(30);
    expect(closeNurseryWorkAtTransplant([a], [stage], 35)).toBe(0);
    expect(a.recurrence!.window_end).toBe(30);
  });
});
