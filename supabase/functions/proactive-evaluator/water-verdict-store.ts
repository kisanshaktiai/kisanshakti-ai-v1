// =====================================================
// water-verdict-store.ts — THE DAILY WATER VERDICT OF EVERY FIELD WITH A CROP
// =====================================================
// CHANGE LOG
// 2026-12-25 — created. Once per run, for every land that has a crop in the field, the one water
//   verdict (../_shared/waterVerdict.ts) is worked out from what this run already holds — the soil
//   water account, the satellite water check, the canopy reading — and stored in
//   public.land_water_verdict (one row per land per day). The amount of water is the plan the
//   irrigation alert already computes (irrigation.ts), stored beside the verdict.
//   RECORD ONLY: nothing reads this table yet. No alert, card or decision changes with this file.
//   A failure here is logged and never stops the alert run.
// =====================================================

import { waterVerdict, type WaterVerdict } from '../_shared/waterVerdict.ts';
import type { MethodParams } from './config.ts';
import type { DerivedState, SatelliteWaterEvidence } from './env-derived.ts';
import { calculateIrrigationForLand } from './irrigation.ts';
import type { DepthRange } from '../_shared/irrigation-depth.ts';
import type { IrrigationSetup } from '../_shared/irrigation-system-output.ts';

export const WATER_VERDICT_TABLE = 'land_water_verdict';

/** The part of a land's run context the verdict reads. */
export interface WaterVerdictContext {
  land_id: string;
  farmer_id: string;
  tenant_id: string;
  crop_code: string | null;
  weather: { temp: number | null };
  ndvi: number | null;
  ndvi_evidence: { is_fresh: number | null; evidence_rank: number | null };
  irrigation_type: string | null;
  area_acres: number | null;
  derived: DerivedState;
  satellite_water: SatelliteWaterEvidence;
  region_code?: string | null;
  soil_type?: string | null;
  stage_depth_mm?: DepthRange | null;
  irrigation_setup?: IrrigationSetup | null;
}

/** What the daily farm state holds for one land: the canopy position and the stage's moisture flag. */
export interface FarmStateForVerdict { canopyVsExpected: string | null; moistureCritical: boolean | null }

function ageDays(todayIso: string, asOf: string | null): number | null {
  if (!asOf) return null;
  const ms = new Date(todayIso.slice(0, 10)).getTime() - new Date(String(asOf).slice(0, 10)).getTime();
  return Number.isFinite(ms) ? Math.round(ms / 86400000) : null;
}

/** The verdict of one land from its run context. Pure. */
export function verdictForLand(
  ctx: WaterVerdictContext, farmState: FarmStateForVerdict | null, todayIso: string,
  maxAgeDays: number, minEvidenceRank: number | null,
): WaterVerdict {
  const rank = ctx.ndvi_evidence.evidence_rank;
  // The same pass quality the satellite water check accepts (SAT_WATER_CORROBORATION.min_evidence_rank).
  const decisionGrade = ctx.ndvi_evidence.is_fresh === 1 && minEvidenceRank !== null && rank !== null && rank >= minEvidenceRank;
  return waterVerdict({
    soilModel: {
      asOf: ctx.derived.as_of, ageDays: ageDays(todayIso, ctx.derived.as_of), maxAgeDays,
      depletionMm: ctx.derived.root_depletion, rawMm: ctx.derived.raw_mm, tawMm: ctx.derived.taw_mm,
      verified: ctx.derived.water_state_verified,
    },
    satelliteMoisture: { verdict: ctx.satellite_water?.verdict ?? null, basis: ctx.satellite_water?.basis ?? null },
    canopy: { vsExpected: farmState?.canopyVsExpected ?? null, decisionGrade },
    stage: { moistureCritical: farmState?.moistureCritical ?? null },
    heat: { stressDegreeHours: ctx.derived.heat_stress_dh },
  });
}

/** Reads the daily farm state of the lands and stores one verdict row per land for today. */
// deno-lint-ignore no-explicit-any
export async function recordWaterVerdicts(supabase: any, todayIso: string, contexts: WaterVerdictContext[], methods: MethodParams, maxAgeDays: number): Promise<number> {
  const lands = contexts.filter((c) => !!c.crop_code);
  if (lands.length === 0) return 0;
  try {
    const ids = lands.map((c) => c.land_id);
    const since = new Date(new Date(todayIso).getTime() - maxAgeDays * 86400000).toISOString().slice(0, 10);
    const { data: states, error: stateErr } = await supabase.from('land_farm_state')
      .select('land_id, state_date, stage_uuid, canopy').in('land_id', ids).gte('state_date', since)
      .order('state_date', { ascending: false });
    if (stateErr) console.warn(`[WATER_VERDICT] farm state read failed: ${stateErr.message}`);
    const newest = new Map<string, { stage_uuid: string | null; canopy: Record<string, unknown> | null }>();
    for (const r of (states ?? []) as Array<{ land_id: string; stage_uuid: string | null; canopy: Record<string, unknown> | null }>) {
      if (!newest.has(r.land_id)) newest.set(r.land_id, r);
    }
    const stageIds = Array.from(new Set(Array.from(newest.values()).map((r) => r.stage_uuid).filter((v): v is string => !!v)));
    const critical = new Map<string, boolean | null>();
    if (stageIds.length > 0) {
      const { data: stages, error: stageErr } = await supabase.from('crop_stage_master').select('id, is_moisture_critical').in('id', stageIds);
      if (stageErr) console.warn(`[WATER_VERDICT] stage read failed: ${stageErr.message}`);
      for (const s of (stages ?? []) as Array<{ id: string; is_moisture_critical: boolean | null }>) {
        critical.set(s.id, typeof s.is_moisture_critical === 'boolean' ? s.is_moisture_critical : null);
      }
    }
    const minRankRaw = Number(methods.satWater?.min_evidence_rank);
    const minRank = Number.isFinite(minRankRaw) ? minRankRaw : null;
    const computedAt = new Date().toISOString();
    const rows = lands.map((ctx) => {
      const st = newest.get(ctx.land_id) ?? null;
      const vsExpected = st?.canopy && typeof st.canopy.vs_expected === 'string' ? st.canopy.vs_expected : null;
      const farmState: FarmStateForVerdict | null = st
        ? { canopyVsExpected: vsExpected, moistureCritical: st.stage_uuid ? (critical.get(st.stage_uuid) ?? null) : null }
        : null;
      const v = verdictForLand(ctx, farmState, todayIso, maxAgeDays, minRank);
      // The amount is asked only when the account says dry; it is the plan the irrigation alert computes.
      const quantity = v.modelDry === true ? calculateIrrigationForLand(ctx, methods) : null;
      return {
        land_id: ctx.land_id, tenant_id: ctx.tenant_id, farmer_id: ctx.farmer_id, verdict_date: todayIso.slice(0, 10),
        crop_code: ctx.crop_code, level: v.level, model_dry: v.modelDry, crop_signs: v.cropSigns, high_priority: v.highPriority,
        evidence: v.evidence, gaps: v.gaps, quantity, engine_as_of: ctx.derived.as_of, method: v.method, computed_at: computedAt,
      };
    });
    const { error } = await supabase.from(WATER_VERDICT_TABLE).upsert(rows, { onConflict: 'land_id,verdict_date' });
    if (error) { console.warn(`[WATER_VERDICT] not stored: ${error.message}`); return 0; }
    console.log(`[WATER_VERDICT] stored ${rows.length} land(s): ${rows.map((r) => r.level).sort().join(',')}`);
    return rows.length;
  } catch (e) {
    console.warn(`[WATER_VERDICT] failed: ${String(e)}`);
    return 0;
  }
}
