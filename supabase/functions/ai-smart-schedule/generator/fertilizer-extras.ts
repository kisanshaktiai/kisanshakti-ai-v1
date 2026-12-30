// ai-smart-schedule/generator/fertilizer-extras.ts — bulk manure and drip fertigation cards (pure).
//
// 2026-12-28 — A state recommendation prints more than the N-P-K splits: the farmyard manure for the
// same season, and for some crops a weekly schedule of water-soluble fertilizer through the drip. Both
// are typed on the SAME fertilizer_recommendation_master row, so season, variety and region are already
// selected. Every figure is the printed one times the field's area; nothing is spread or estimated.
import type { FertilizerPlan, StageRow } from "../db/agronomy-repo.ts";
import type { BaselineTask } from "./baseline-generator.ts";

const r2 = (v: number) => Number(v.toFixed(2));
const label = (s: StageRow | null) => String(s?.growth_stage ?? "").replace(/_/g, " ");
const acres = (a: number) => `${r2(a)} acre${r2(a) === 1 ? "" : "s"}`;

/**
 * 2026-12-29 — for a crop raised in a nursery the manure goes into the FIELD before transplanting. It was put on the
 * first stage of the graph, which is the nursery, so the nursery card asked for 16 tonnes of manure. With no land
 * preparation stage it now stands the printed number of days before planting, or on the planting day itself when the
 * source prints none. `plantingDay` is the day the crop goes into the field (0 for a crop sown in the field).
 */
export function manureTask(fert: FertilizerPlan, stages: StageRow[], dasOf: (s: StageRow, d: number | null) => number | null, areaHa: number | null, areaAcres: number | null, plantingDay = 0): BaselineTask | null {
  if (!fert.manure || areaHa == null || areaAcres == null || !stages.length) return null;
  const placed = stages.map((s) => ({ s, d: dasOf(s, s.das_min) })).filter((x): x is { s: StageRow; d: number } => x.d != null).sort((a, b) => a.d - b.d);
  if (!placed.length) return null;
  const landPrep = placed.find((x) => /land[_ ]?prep/i.test(String(x.s.growth_stage ?? "")));
  const lead = fert.manure.daysBeforePlanting ?? null;
  const atPlanting = placed.find((x) => x.d === plantingDay) ?? placed[0];
  const d = lead != null ? plantingDay - lead : (landPrep ?? atPlanting).d;
  // Filed under land preparation when that stage holds the day, else under another stage that holds it before planting,
  // else under the stage that starts on the planting day.
  const holds = (x: { s: StageRow; d: number }) => d >= x.d && d <= (dasOf(x.s, x.s.das_max) ?? x.d);
  const s = (landPrep && holds(landPrep) ? landPrep : placed.find((x) => x.d < plantingDay && !/nursery/i.test(String(x.s.growth_stage ?? "")) && holds(x)) ?? (lead == null ? landPrep : null) ?? atPlanting).s;
  const total = Number((fert.manure.tPerHa * areaHa).toFixed(1));
  if (!(total > 0)) return null;
  return {
    task_name: "Farmyard manure", task_type: "land_preparation",
    task_description: `Give ${total} tonnes of well-rotted farmyard manure to your field of ${acres(areaAcres)}.${fert.manure.note ? ` ${fert.manure.note}` : ""}`,
    days_from_sowing: d, anchor_type: "STAGE", anchor_stage: s.stage_code || s.growth_stage, gdd_target: s.gdd_min ?? null,
    stage_key: s.stage_code, stage_uuid: s.id, stage_name: s.growth_stage, stage_order: 1, priority: "high", weather_dependent: false,
    nutrient: null, quantity: null, estimated_cost: null, rule_ids: [], confidence: fert.provenance.confidence ?? null, source_refs: [fert.provenance],
    instructions: [], precautions: [], resources: { requirement_semantics: "BASELINE", ...(d < 0 ? { phase: "PRE_SEASON" } : {}), window: { from_das: d, to_das: Math.max(d, plantingDay), clock: "sowing", anchor_event: "field_planting" }, manure: { tonnes: total, t_per_ha: fert.manure.tPerHa } },
  };
}

export interface FertigationResult { tasks: BaselineTask[]; totals: { n: number; p: number; k: number }; doses: number }

export function fertigationTasks(
  fert: FertilizerPlan, stages: StageRow[],
  stageOn: (stages: StageRow[], das: number, transplantOffset: number | null) => StageRow | null,
  /** Day of planting in the field on the sowing axis; the printed weeks count from it. */
  plantingDay: number, transplantOffset: number | null, areaAcres: number | null,
): FertigationResult | null {
  if (!fert.fertigation || areaAcres == null || !(areaAcres > 0)) return null;
  const NUTRIENTS = [["N", "N", "Nitrogen (N)", "N"], ["P2O5", "P", "Phosphorus (P2O5 basis)", "P2O5"], ["K2O", "K", "Potassium (K2O basis)", "K2O"]] as const;
  const tasks: BaselineTask[] = [];
  const totals = { n: 0, p: 0, k: 0 };
  let doses = 0;
  for (const period of fert.fertigation.periods) {
    doses += period.doses;
    const from = plantingDay + (period.week_from - 1) * 7, to = plantingDay + period.week_to * 7 - 1;
    const stage = stageOn(stages, from, transplantOffset);
    for (const [key, nutrient, name, basis] of NUTRIENTS) {
      const inPeriod = r2(period[key] * areaAcres);
      if (!(inPeriod > 0)) continue;
      totals[nutrient === "N" ? "n" : nutrient === "P" ? "p" : "k"] += inPeriod;
      const each = r2(inPeriod / period.doses), every = period.interval_days ?? 7;
      const how = every === 7 ? "once a week" : `once every ${every} days`;
      tasks.push({
        task_name: period.in_soil ? `Apply ${name} fertilizer in the furrow` : `Apply ${name} fertilizer through drip`, task_type: "nutrition",
        task_description: period.in_soil ? `Place ${inPeriod} kg of ${name} in the furrow and cover it with soil.`
          : every === 7 ? `Through the drip, give ${each} kg of ${name} once a week for ${period.doses} weeks (${inPeriod} kg in all).`
          : `Through the drip, give ${each} kg of ${name} ${how}, ${period.doses} times (${inPeriod} kg in all).`,
        days_from_sowing: from, anchor_type: stage ? "STAGE" : "DAS", anchor_stage: stage?.stage_code || stage?.growth_stage || null, gdd_target: stage?.gdd_min ?? null,
        stage_key: stage?.stage_code || null, stage_uuid: stage?.id || null, stage_name: stage?.growth_stage || null, stage_order: 1,
        priority: "high", weather_dependent: true, nutrient, quantity: { value: inPeriod, unit: "kg" }, estimated_cost: null,
        rule_ids: [], confidence: fert.provenance.confidence ?? null, source_refs: [{ ...fert.provenance, source: fert.fertigation.source ?? fert.provenance.source ?? null }],
        instructions: [...(period === fert.fertigation.periods[0] ? [fert.note, fert.fertigation.note].filter((l): l is string => !!l) : []), period.in_soil ? "These amounts are nutrient, not product weight." : "Use fertilizer that dissolves fully in water. These amounts are nutrient, not product weight."], precautions: [],
        recurrence: { interval_days: every, window_start: from, window_end: to, expected_events: period.doses },
        resources: { requirement_semantics: "BASELINE", nutrient_basis: basis, fertigation: { weeks: [period.week_from, period.week_to], doses: period.doses, per_dose_kg: each, period_kg: inPeriod }, fertilizer_context: fert.cultivation_context, dose_basis: fert.basis, stage_label: label(stage) },
      });
    }
  }
  return tasks.length ? { tasks, totals: { n: r2(totals.n), p: r2(totals.p), k: r2(totals.k) }, doses } : null;
}
