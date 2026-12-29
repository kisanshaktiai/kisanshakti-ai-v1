// Brinjal transplanted (live schedule 70d1d57d, 2026-12-01): the field stages are recorded as days
// after transplanting (das_reference) but their clock_reference said "sowing", so the generator placed
// them from nursery sowing — flowering 5 days after transplanting, first picking 30 days early.
import { describe, expect, it } from "vitest";
import { computeTransplantOffset, generateBaseline } from "../../supabase/functions/ai-smart-schedule/generator/baseline-generator";
import { fixture, INPUTS, stages } from "./fixtures/brinjal_tp_clock";
import { fakeSupabase } from "./fixtures/fake-supabase";

async function firstDay(migrated: boolean, transplantDate: string | null = INPUTS.transplantDate) {
  const db = fakeSupabase(fixture(migrated) as never) as never;
  const baseline = await generateBaseline(db, { ...INPUTS, transplantDate, gaps: [] } as never);
  const first = (key: string) => Math.min(...baseline.tasks.filter((t) => t.stage_key === key).map((t) => t.days_from_sowing));
  return {
    gaps: baseline.gaps,
    nursery: first("BRINJAL_NURSERY"), transplant: first("BRINJAL_TRANSPLANTING"), vegetative: first("BRINJAL_VEGETATIVE"),
    flowering: first("BRINJAL_FLOWERING"), fruiting: first("BRINJAL_FRUITING"), harvest: first("BRINJAL_HARVEST"),
  };
}

describe("brinjal transplanted — stage clock", () => {
  // 2026-12-29: the generator itself now reads das_reference when clock_reference holds the default "sowing",
  // so a crop whose rows were never migrated is dated right too.
  it("before the migration: field stages are still counted from the transplanting date", async () => {
    const d = await firstDay(false);
    expect(d.vegetative).toBe(28 + 7);
    expect(d.flowering).toBe(28 + 35);
    expect(d.harvest).toBe(28 + 60);
  });

  it("after the migration: field stages are counted from the farmer's transplanting date (28-day seedlings)", async () => {
    const d = await firstDay(true);
    expect(d.nursery).toBe(0);
    expect(d.transplant).toBe(28);     // 1 Dec
    expect(d.vegetative).toBe(28 + 7);
    expect(d.flowering).toBe(28 + 35);
    expect(d.fruiting).toBe(28 + 50);
    expect(d.harvest).toBe(28 + 60);
    expect(d.gaps).not.toContain("transplant_offset_unresolved");
  });

  it("after the migration, no transplanting date yet: the crop's own nursery period (30 days) is used", async () => {
    expect(computeTransplantOffset(stages(true) as never, INPUTS.sowingDate, null)).toBe(30);
    const d = await firstDay(true, null);
    expect(d.transplant).toBe(30);
    expect(d.flowering).toBe(30 + 35);
    expect(d.harvest).toBe(30 + 60);
  });
});
