// =====================================================
// irrigation.ts — GOVERNED IRRIGATION QUANTITIES (F2)
// 2026-12-29: ONE irrigation, the same amount the schedule card gives (_shared/irrigation-depth.ts):
//   the university's depth for the crop stage, else the state's or the national guide's depth for the crop, else the
//   field's need up to the deepest printed irrigation. The whole deficit of an empty root zone was asked
//   for at once (28 cm on one field), split by a soil limit that had no published source. On drip the
//   amount is the crop use since the last run. Hours are given only from the equipment the farmer entered:
//   the registry's flow_rate_lph is a typical pump, not his pump (one card said 440.9 hours).
// 2026-10-04: the depth is the root-zone depletion (refill to field capacity,
//   FAO-56 Dr), not the one-day water_deficit_mm. The one-day figure (3-4 mm)
//   fell under the 8 mm floor, so a field the bucket called empty got an
//   "irrigate" alert with no amount. Land area is required — litres are never
//   computed for an assumed 1 acre.
// Volume:   land_weather_state.root_depletion_mm (FAO-56 root-zone bucket, per land)
// Params:   sci_method_registry IRRIGATION_METHOD_PARAMS (efficiency/flow/cycle)
// Depth:    decision_rules.irrigation_depth_mm_*, IRRIGATION_DEPTH_GUIDE_IN
// Time:     land_irrigation_setup (irrigation-system-output.ts); null when not entered
// Floor:    SOIL_INFILTRATION_CAPS.min_actionable_depth_mm
// Urgency:  ALERT_URGENCY_THRESHOLDS (SWSI primary; temp/NDVI may escalate
//           ONE level, never create urgency alone)
// Returns null when governed inputs are missing — never an invented value.
// =====================================================

import type { MethodParams } from './config.ts';
import type { DerivedState } from './env-derived.ts';
import { cropGuideDepth, isSurfaceMethod, methodEfficiency, oneIrrigation, type DepthRange } from '../_shared/irrigation-depth.ts';
import { litresForDepth, runTime, systemOutput, type IrrigationSetup } from '../_shared/irrigation-system-output.ts';

/** Litres are said to the nearest hundred, as on the schedule card. */
const roundLitres = (v: number) => (v < 1000 ? Math.round(v / 10) * 10 : Math.round(v / 100) * 100);

export interface IrrigationInput {
  derived: DerivedState;
  weather: { temp: number | null };
  ndvi: number | null;
  irrigation_type: string | null;
  area_acres: number | null;
  crop_code?: string | null;
  region_code?: string | null;
  soil_type?: string | null;
  /** The university's printed depth for the crop's stage on this field; null = none printed. */
  stage_depth_mm?: DepthRange | null;
  /** The equipment the farmer entered for the land; null = nothing entered. */
  irrigation_setup?: IrrigationSetup | null;
}

export interface IrrigationPlan {
  water_liters_per_acre: number;
  water_liters_total: number;
  /** Null when the farmer has not entered his pump or system: never worked out from a typical pump. */
  duration_hours: number | null;
  urgency: string;
  applications: number;
  per_application_mm: number;
  frequency_days: number;
  method: string;
  depth_basis: string;
  source: string;
}

export function calculateIrrigationForLand(ctx: IrrigationInput, methods: MethodParams): IrrigationPlan | null {
  const deficit = ctx.derived.root_depletion;
  if (deficit == null || deficit <= 0) return null;
  const area = ctx.area_acres;
  if (area == null || !(area > 0)) return null; // no land area → no litres
  const ip = methods.irrigation;
  if (!ip || !ip.efficiency) {
    console.warn('[IRRIGATION] IRRIGATION_METHOD_PARAMS not approved/available — no irrigation quantity emitted');
    return null;
  }

  const method = (ctx.irrigation_type || '').toUpperCase() || 'default';
  const efficiency = methodEfficiency(ip, ctx.irrigation_type);
  if (efficiency === null) return null;
  const cycleDays = Number(ip.cycle_days?.[method] ?? ip.cycle_days?.default ?? 1);

  let appliedMm: number, basis: string;
  if (method === 'DRIP') {
    // Drip gives back what the crop used since the last run; it does not refill an empty root zone at once.
    const etc = ctx.derived.etc;
    if (etc == null || !(etc > 0) || !(cycleDays > 0)) return null;
    appliedMm = (etc * cycleDays) / efficiency;
    basis = 'drip_crop_use';
  } else {
    const one = oneIrrigation({
      needNetMm: deficit, efficiency, surface: isSurfaceMethod(methods.depthGuide, ctx.irrigation_type),
      stage: ctx.stage_depth_mm ?? null, crop: cropGuideDepth(methods.depthGuide, { cropCode: ctx.crop_code ?? null, regionCode: ctx.region_code ?? null, soilType: ctx.soil_type ?? null }),
      maxSingleMm: Number(methods.depthGuide?.max_single_irrigation_mm) || null,
    });
    if (!one) return null;
    appliedMm = one.grossMm;
    basis = one.basis;
    const minActionable = Number(methods.infiltration?.min_actionable_depth_mm ?? 0);
    if (minActionable > 0 && appliedMm < minActionable) return null; // carry to next cycle
  }

  const litersPerAcre = roundLitres(litresForDepth(appliedMm, 1));
  const totalLiters = roundLitres(litresForDepth(appliedMm, area));
  const run = runTime(totalLiters, systemOutput(ctx.irrigation_setup, area), ctx.irrigation_setup);

  // Urgency from ALERT_URGENCY_THRESHOLDS: SWSI primary.
  let urgency = 'MONITOR';
  const ut = methods.urgency;
  const swsi = ctx.derived.swsi;
  if (ut && swsi != null) {
    if (ut.immediate?.swsi_gte != null && swsi >= Number(ut.immediate.swsi_gte)) urgency = 'IMMEDIATE';
    else if (ut.today?.swsi_gte != null && swsi >= Number(ut.today.swsi_gte)) urgency = 'TODAY';
    else if (ut.tomorrow?.swsi_gte != null && swsi >= Number(ut.tomorrow.swsi_gte)) urgency = 'TOMORROW';
    // Secondary signals escalate at most one level, never create urgency alone.
    const esc = ut.secondary_escalation || {};
    const secondaryHit =
      (esc.temp_c_gte != null && ctx.weather.temp != null && ctx.weather.temp >= Number(esc.temp_c_gte)) ||
      (esc.ndvi_lte != null && ctx.ndvi != null && ctx.ndvi <= Number(esc.ndvi_lte));
    if (secondaryHit) {
      if (urgency === 'TOMORROW') urgency = 'TODAY';
      else if (urgency === 'TODAY') urgency = 'IMMEDIATE';
    }
  }

  return {
    water_liters_per_acre: litersPerAcre,
    water_liters_total: totalLiters,
    duration_hours: run ? Math.round((run.totalMinutes / 60) * 10) / 10 : null,
    urgency,
    applications: 1,
    per_application_mm: Math.round(appliedMm * 10) / 10,
    frequency_days: cycleDays,
    method,
    depth_basis: basis,
    source: 'fao56:root_depletion_mm + IRRIGATION_METHOD_PARAMS@approved + ' + basis,
  };
}
