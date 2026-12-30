// ai-smart-schedule/generator/seedling-source.ts — where the seedlings of a nursery-raised crop come from.
//
// 2026-12-30 — Many farmers buy ready seedlings. Their schedule held the nursery work of someone else: seed treatment, bed,
// nursery water, nursery scouting, sprays on the seedlings, and a seed quantity they never buy. The form now asks where the
// seedlings come from:
//   own     the farmer raises them: every nursery card stays, as before;
//   bought  no nursery work is placed. The field work, its days and its doses are the same as for own seedlings of that age.
//           While the planting is still ahead there is one card to book the seedlings.
// The nursery is recognised from the crop's own stage graph; no crop is named. A decision rule may be written for one of the
// two answers only: conditions_json.seedling_source = 'bought' | 'own'.
import type { StageRow } from "../db/agronomy-repo.ts";
import type { BaselineTask } from "./baseline-generator.ts";

export type SeedlingSource = "bought" | "own";

/** The farmer's answer; null when it was not asked (a crop without a nursery, an older app) or is not one of the two. */
export function seedlingSourceOf(value: unknown): SeedlingSource | null {
  return value === "bought" || value === "own" ? value : null;
}

/** A stage the seedlings spend in the nursery. */
export const isNurseryStage = (s: { growth_stage?: unknown; stage_code?: unknown }): boolean => /nursery/i.test(String(s.growth_stage ?? s.stage_code ?? ""));

/** The stages this farmer works in: without the nursery when he buys the seedlings. */
export const stagesOfOwnWork = <T extends { growth_stage?: unknown; stage_code?: unknown }>(stages: T[], source: SeedlingSource | null | undefined): T[] =>
  source === "bought" ? stages.filter((s) => !isNurseryStage(s)) : stages;

/** The last check before the schedule is put in order: whatever a later step added for the nursery is taken out again. */
export function withoutNurseryWork(tasks: BaselineTask[], stages: ReadonlyArray<{ id: string; growth_stage?: unknown; stage_code?: unknown }>, source: SeedlingSource | null | undefined): BaselineTask[] {
  if (source !== "bought") return tasks;
  const ids = new Set(stages.filter(isNurseryStage).map((s) => s.id));
  return tasks.filter((t) => t.resources?.seedling_source === "bought" || !((t.stage_uuid && ids.has(t.stage_uuid)) || isNurseryStage({ growth_stage: t.stage_name, stage_code: t.stage_key ?? t.anchor_stage })));
}

/** True when a rule written for one answer is not for this farmer. Without an answer he raises them himself, as before. */
export const ruleIsForOtherSource = (ruleSource: SeedlingSource | null | undefined, source: SeedlingSource | null | undefined): boolean =>
  !!ruleSource && ruleSource !== (source ?? "own");

/**
 * The day of transplanting when the farmer gave the nursery sowing day and the age he plans to plant at. Without it the
 * schedule used the crop's default nursery days, and a crop whose season is read from the planting day got no season and so
 * no fertilizer at all.
 */
export function plannedTransplantDate(sowingDate: unknown, nurseryDays: unknown, nurseryRaised: boolean): string | null {
  const days = Number(nurseryDays), start = typeof sowingDate === "string" && /^\d{4}-\d{2}-\d{2}/.test(sowingDate) ? Date.parse(`${sowingDate.slice(0, 10)}T00:00:00Z`) : NaN;
  if (!nurseryRaised || !Number.isInteger(days) || days < 1 || !Number.isFinite(start)) return null;
  return new Date(start + days * 86400000).toISOString().slice(0, 10);
}

export interface PurchaseFacts {
  /** The stage that receives the seedlings. */
  home: StageRow; homeOrder: number;
  /** Day of planting and today, both on the schedule's own day count. */
  plantingDay: number; todayDay: number | null;
  subject: string; countLine: string | null;
  /** The rule on choosing seedlings, when the database has one. */
  rule: { rule_id: string; id?: string | null; text: string; source: string | null } | null;
}

/**
 * The card to book the seedlings: today, or on the day the nursery has to sow them when that is still ahead. Null when they are
 * already in the field.
 */
export function purchaseCard(f: PurchaseFacts): BaselineTask | null {
  if (f.plantingDay < 1 || (f.todayDay != null && f.todayDay >= f.plantingDay)) return null;
  const day = Math.max(0, f.todayDay ?? 0);
  const age = f.plantingDay;
  return {
    task_name: "Book the seedlings",
    task_type: "nursery",
    task_description: `Book ${f.subject} seedlings from a nursery now, so that they reach you for the planting day. On that day they should be about ${age} days old.`,
    days_from_sowing: day,
    anchor_type: "DAS",
    anchor_stage: f.home.stage_code || f.home.growth_stage,
    gdd_target: null,
    stage_key: f.home.stage_code, stage_uuid: f.home.id || null, stage_name: f.home.growth_stage, stage_order: f.homeOrder,
    priority: "high", weather_dependent: false,
    nutrient: null, quantity: null, estimated_cost: null,
    rule_ids: f.rule ? [f.rule.rule_id] : [], confidence: null,
    source_refs: [f.rule ? { table: "decision_rules", row_id: f.rule.id ?? null, source: f.rule.source } : { table: "crop_stage_master", row_id: f.home.id }] as BaselineTask["source_refs"],
    instructions: [...(f.countLine ? [f.countLine] : []), ...(f.rule ? [f.rule.text] : [])],
    precautions: [],
    resources: { seedling_source: "bought", window: { from_das: day, to_das: f.plantingDay, clock: "sowing" } },
  };
}
