// ai-smart-schedule/generator/water-plan.ts — litres for the farmer's own field on every irrigation card (pure).
//
// 2026-12-28 — Irrigation cards stated only a cadence or "acre-cm". This module calls the daily water
// engine's own functions (../../weather, ../../_shared/irrigation-system-output.ts) for the days of each
// crop stage. Order of authority for the depth of ONE irrigation:
//   1. the depth the agricultural university prints for that stage (decision_rules.irrigation_depth_mm_*);
//   2. otherwise the engine's refill depth (FAO-56 Ch. 8): the readily available water of the root zone
//      on that day, divided by the system's efficiency, held to the depth the state or the national
//      irrigation guide prints for the crop (../../_shared/irrigation-depth.ts, the same rule as the daily alert);
//   3. on drip: crop use of the day x the days between two waterings.
// Crop use in mm a day needs ET0, which exists only for the present. It is therefore stated only on the
// card of the running (or next) stage. Later stages never carry an invented evaporation figure.
import { dayOfMaxRootDepth, kcForSeasonDay, kcReferencesForSeason, rootZoneForCrop, type KcReference, type RootZone } from "../water/water-reference.ts";
import { depletionFractionForDay, rootDepthForDay } from "../water/water-demand.ts";
import { computeTawRaw } from "../water/taw.ts";
import { methodParams } from "../water/sci-methods.ts";
import { litresForDepth, runTime, systemOutput } from "../../_shared/irrigation-system-output.ts";
import { cropGuideDepth, DEPTH_GUIDE_METHOD_ID, type DepthBasis, isSurfaceMethod, methodEfficiency, oneIrrigation } from "../../_shared/irrigation-depth.ts";
import type { WaterEngineData } from "../db/water-engine.ts";
import type { BaselineTask } from "./baseline-generator.ts";

const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
const num = (v: unknown): number | null => v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v);
const r1 = (v: number) => Number(v.toFixed(1));
/** Litres are said to the nearest hundred: the inputs do not support more. */
const roundLitres = (v: number) => v < 1000 ? Math.round(v / 10) * 10 : Math.round(v / 100) * 100;

export interface WaterPlanContext {
  engine: WaterEngineData;
  areaAcres: number;
  /** Crop period of the season in days, on the schedule's sowing axis. */
  totalDays: number | null;
  /** Days from sowing to transplanting (0 when the crop is not transplanted). The engine counts from planting in the field. */
  plantingOffset: number;
  /** Today on the schedule's sowing axis; null when not known. */
  todayDas: number | null;
  /** Row gap of the farmer's layout when it is a single-row layout, in feet. */
  singleRowGapFt: number | null;
}

export interface SeasonWater { references: KcReference[]; rootZone: RootZone | null; dayOfMaxDepth: number | null }

export function seasonWater(ctx: WaterPlanContext): SeasonWater {
  const e = ctx.engine;
  const season = { cropCode: e.cropCode, regionCode: e.regionCode, cropCycle: e.cropCycle, season: e.season, cultivationMethod: e.cultivationMethod, totalDays: ctx.totalDays };
  const references = kcReferencesForSeason(season, e.rows, e.policy);
  return { references, rootZone: rootZoneForCrop(e.cropCode, e.regionCode, e.rows.rootZone, e.policy.rootZoneStatuses), dayOfMaxDepth: dayOfMaxRootDepth(season, e.rows.fao, references, e.policy) };
}

/** Share of the water given that reaches the root zone, for the farmer's own system (registry IRRIGATION_METHOD_PARAMS). */
export function systemEfficiency(e: WaterEngineData): number | null {
  return methodEfficiency(methodParams(e.methods, "IRRIGATION_METHOD_PARAMS"), e.irrigationType);
}

export interface RefillDepth { rootDepthM: number; tawMm: number; rawMm: number; appliedMm: number; netMm: number; efficiency: number; basis: DepthBasis }

/** The engine's refill depth on one day after planting; null when soil or root data is missing or the rule does not hold for the crop. */
export function refillDepth(ctx: WaterPlanContext, s: SeasonWater, dayAfterPlanting: number, etcMm: number | null): RefillDepth | null {
  const e = ctx.engine;
  if (!e.texture || !s.rootZone || dayAfterPlanting < 0) return null;
  // Rice in standing water is not irrigated by refilling a drying root zone (flag on the crop's own row).
  if (e.rows.rootZone.some((r) => r.refill_depth_applies === false)) return null;
  const dev = methodParams(e.methods, "ROOT_DEPTH_DEVELOPMENT_FAO56");
  const established = ((dev.established_root_cycles ?? []) as string[]).map(norm).includes(norm(e.cropCycle));
  const zrMin = num(dev.zr_min_m);
  const depth = !established && zrMin !== null && s.dayOfMaxDepth !== null ? rootDepthForDay(zrMin, s.rootZone.rootDepthM, dayAfterPlanting, s.dayOfMaxDepth) : s.rootZone.rootDepthM;
  const efficiency = systemEfficiency(e);
  if (depth === null || efficiency === null) return null;
  const taw = computeTawRaw(e.texture, depth, e.methods).taw_mm;
  const p = etcMm !== null ? depletionFractionForDay(s.rootZone.depletionFractionP, etcMm) : s.rootZone.depletionFractionP;
  const raw = p * taw;
  if (!(raw > 0)) return null;
  const guide = methodParams(e.methods, DEPTH_GUIDE_METHOD_ID);
  const one = oneIrrigation({
    needNetMm: raw, efficiency, surface: isSurfaceMethod(guide, e.irrigationType),
    stage: null, crop: cropGuideDepth(guide, { cropCode: e.cropCode, regionCode: e.regionCode, soilType: e.soilType }), maxSingleMm: num(guide.max_single_irrigation_mm),
  });
  if (!one) return null;
  const applied = one.grossMm;
  return { rootDepthM: Number(depth.toFixed(2)), tawMm: r1(taw), rawMm: r1(raw), appliedMm: r1(applied), netMm: r1(applied * efficiency), efficiency, basis: one.basis };
}

export interface DripPlan { intervalDays: number; etcFraction: number; divideByEfficiency: boolean; recCode: string | null }

/**
 * How drip is run: the institute's own recommendation when it was printed for this field's situation
 * (variety, row spacing); otherwise the engine's plain rule, full crop use at the registry's cycle.
 */
export function dripPlan(ctx: WaterPlanContext): DripPlan | null {
  const e = ctx.engine;
  if (e.irrigationType !== "drip") return null;
  const fits = e.recommendations.filter((r) => {
    if (num(r.etc_fraction) === null || num(r.interval_days) === null || norm(r.method_detail)) return false;
    if (norm(r.variety_as_printed) && !norm(e.varietyName).includes(norm(r.variety_as_printed))) return false;
    const gap = num(r.row_gap_ft);
    if (gap !== null) return ctx.singleRowGapFt !== null && Math.abs(gap - ctx.singleRowGapFt) < 0.01;
    return !norm(r.practice_as_printed);   // printed for a practice this table does not type: not matched
  });
  if (fits.length) return { intervalDays: Number(fits[0].interval_days), etcFraction: Number(fits[0].etc_fraction), divideByEfficiency: false, recCode: String(fits[0].rec_code ?? "") || null };
  const cycle = num(((methodParams(e.methods, "IRRIGATION_METHOD_PARAMS").cycle_days ?? {}) as Record<string, unknown>).DRIP);
  return cycle !== null && cycle >= 1 ? { intervalDays: cycle, etcFraction: 1, divideByEfficiency: true, recCode: null } : null;
}

export interface DepthRange { min: number; max: number }
export interface StageWater {
  lines: string[];
  perEvent: DepthRange | null;
  litres: DepthRange | null;
  basis: "university_stage_depth" | "engine_refill_depth" | "drip_crop_use" | null;
  resource: Record<string, unknown>;
}

const acresText = (a: number) => { const v = Number(a.toFixed(2)); return `${v} acre${v === 1 ? "" : "s"}`; };
const span = (lo: number, hi: number) => lo === hi ? `${lo}` : `${lo} to ${hi}`;

/** How many days ahead a stage may start and still be the "next" one that present weather speaks for. */
const NEAR_DAYS = 7;

export function waterForStage(ctx: WaterPlanContext, s: SeasonWater, from: number, to: number, printed: DepthRange | null): StageWater {
  const e = ctx.engine;
  const dap = (das: number) => Math.max(0, das - ctx.plantingOffset);
  const running = ctx.todayDas !== null && ctx.todayDas <= to && ctx.todayDas >= from - NEAR_DAYS;
  const dayUsed = running ? Math.max(from, ctx.todayDas as number) : Math.round((from + to) / 2);
  const kcAt = (das: number) => kcForSeasonDay(s.references, dap(das));
  const kc = kcAt(dayUsed), kcFrom = kcAt(from), kcTo = kcAt(to);
  const etc = running && e.et0 && kc ? kc.kc * e.et0.mm : null;
  const drip = dripPlan(ctx);
  const refill = refillDepth(ctx, s, dap(dayUsed), etc);
  const field = acresText(ctx.areaAcres);
  const lines: string[] = [];
  let perEvent: DepthRange | null = null, basis: StageWater["basis"] = null;

  if (drip) {
    const every = drip.intervalDays === 1 ? "every day" : `every ${drip.intervalDays} days`;
    if (etc !== null) {
      const mm = etc * drip.intervalDays * drip.etcFraction / (drip.divideByEfficiency ? (systemEfficiency(e) ?? 1) : 1);
      perEvent = { min: mm, max: mm }; basis = "drip_crop_use";
      lines.push(`Run the drip ${every}. At the present weather give about ${roundLitres(litresForDepth(mm, ctx.areaAcres))} litres each time on your field of ${field}.`);
    } else lines.push(`Run the drip ${every}. The litres change with the weather, so follow the water advice of that day in the app.`);
  } else if (printed) {
    perEvent = printed; basis = "university_stage_depth";
    lines.push(`One irrigation on your field of ${field} is ${span(roundLitres(litresForDepth(printed.min, ctx.areaAcres)), roundLitres(litresForDepth(printed.max, ctx.areaAcres)))} litres (water ${span(r1(printed.min / 10), r1(printed.max / 10))} cm deep).`);
  } else if (refill) {
    perEvent = { min: refill.appliedMm, max: refill.appliedMm }; basis = "engine_refill_depth";
    lines.push(`One irrigation on your field of ${field} is about ${roundLitres(litresForDepth(refill.appliedMm, ctx.areaAcres))} litres (water about ${r1(refill.appliedMm / 10)} cm deep), ${refill.basis === "field_need_limited_to_one_irrigation" ? "the most to give at one time" : "worked out for your soil, your crop and the root depth at this stage"}.`);
  }
  if (etc !== null && !drip) {
    // The day of the next irrigation is the source's cadence and the daily engine's alert. The days one
    // irrigation lasts at today's weather stay in the record; on the card they were a second cadence.
    lines.push(`At the present weather the crop uses about ${r1(etc)} mm of water a day.`);
  }
  const litres = perEvent ? { min: roundLitres(litresForDepth(perEvent.min, ctx.areaAcres)), max: roundLitres(litresForDepth(perEvent.max, ctx.areaAcres)) } : null;
  const run = litres ? runTime(litres.max, systemOutput(e.setup, ctx.areaAcres), e.setup) : null;
  if (run) lines.push(`Your own system gives ${litres!.max} litres in about ${run.totalMinutes >= 90 ? `${r1(run.totalMinutes / 60)} hours` : `${run.totalMinutes} minutes`}.`);

  return {
    lines, perEvent, litres, basis,
    resource: {
      source: "daily_water_engine", irrigation_type: e.irrigationType, stage_window_das: [from, to], day_used: dayUsed,
      kc: { start: kcFrom ? Number(kcFrom.kc.toFixed(3)) : null, on_day: kc ? Number(kc.kc.toFixed(3)) : null, end: kcTo ? Number(kcTo.kc.toFixed(3)) : null, reference: kc?.reference.code ?? null },
      et0: running ? e.et0 : null, etc_mm_day: etc !== null ? Number(etc.toFixed(2)) : null,
      refill, days_one_irrigation_lasts: etc !== null && refill && basis === "engine_refill_depth" ? Math.floor(refill.netMm / etc) : null, printed_depth_mm: printed, depth_basis: basis, per_event_depth_mm: perEvent ? { min: r1(perEvent.min), max: r1(perEvent.max) } : null,
      drip, run_time: run, soil_texture_basis: e.texture?.basis ?? null,
    },
  };
}

/** Put the field's water on an irrigation card. The card's own text, sources and cadence are kept. */
export function applyStageWater(t: BaselineTask, w: StageWater): void {
  t.instructions = [...w.lines, ...(t.instructions ?? [])];
  const prior = (t.water_volume ?? null) as Record<string, unknown> | null;
  if (w.litres) {
    // One water figure on the card. A crop-wide stage total beside the amount of one irrigation
    // contradicts it (60 mm for four months of tillering), so it is kept as background only.
    if (t.quantity?.unit === "mm") {
      t.technical_details = [...(t.technical_details ?? []), `Crop-wide planning total for this stage: ${t.quantity.value} mm`];
      t.instructions = t.instructions.filter((l) => !/^Total water for this stage: /.test(l));
      t.quantity = null;
    }
    t.water_volume = {
      stage_total_liters: null, events: (prior?.events as number | null | undefined) ?? null, ...(prior?.field_area_m2 != null ? { field_area_m2: prior.field_area_m2 } : {}),
      per_event_liters: w.litres.max, per_event_liters_min: w.litres.min, per_event_liters_max: w.litres.max, basis: w.basis,
    } as never;
  }
  t.resources = {
    ...(t.resources ?? {}), water_plan: w.resource,
    irrigation_decision: { ...((t.resources?.irrigation_decision as Record<string, unknown> | undefined) ?? { mode: "field_water_check" }), per_event_depth_mm: w.perEvent ? r1(w.perEvent.max) : null, per_event_depth_mm_min: w.perEvent ? r1(w.perEvent.min) : null, per_event_basis: w.basis ?? "not_verified_stage_total_only" },
  };
}
