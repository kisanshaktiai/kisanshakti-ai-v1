/**
 * CHANGE LOG (newest first)
 * 2026-12-26 19:38 UTC — Archive: docs/changelog/ai-agriculture-chat/decision__plant-part-gate.md
 */

import { getConfigJson } from '../utils/db-ssot/system-config-cache.ts';
import { stagesEquivalent } from '../runtime/stage-family-shim.ts';

export interface PlantPartGateConfig {
  enabled?: boolean;
  /** Parts a sign can name that are never gated (the sign is not seen on a plant part). */
  ungated_parts?: string[];
}

export interface StagePartsRow {
  growth_stage: string;
  das_min: number | null;
  das_max: number | null;
  boundary_grace_days: number | null;
  parts: string[];
}

export interface PlantPartGate {
  crop: string;
  cultivationMethod: string | null;
  ungated: ReadonlySet<string>;
  rows: StagePartsRow[];
}

export interface PlantPartDrop {
  part: string;
  /** Stages of this crop that list the part. */
  present_in: string[];
}

const lower = (v: unknown) => String(v ?? '').trim().toLowerCase();
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * Pure decision for one card. Returns the drop (with the stages that list the part) or null when the card
 * stays. `gate` null means the gate is off or its data could not be read.
 */
export function plantPartDrop(
  gate: PlantPartGate | null,
  visiblePlantPart: string | null | undefined,
  stage: string | null | undefined,
  das: number | null | undefined,
): PlantPartDrop | null {
  if (!gate) return null;
  const part = lower(visiblePlantPart);
  const cur = lower(stage);
  if (!part || !cur || gate.ungated.has(part)) return null;

  const classified = gate.rows.filter((r) => r.parts.length > 0);
  const withPart = classified.filter((r) => r.parts.includes(part));
  if (withPart.length === 0) return null;

  const current = classified.filter((r) => stagesEquivalent(r.growth_stage, cur, gate.crop, gate.cultivationMethod));
  if (current.length === 0) return null;
  if (current.some((r) => r.parts.includes(part))) return null;

  const grace = Math.max(0, ...current.map((r) => num(r.boundary_grace_days) ?? 0));
  const day = num(das);
  let from: number | null;
  let to: number | null;
  if (day != null) {
    from = day;
    to = day;
  } else {
    const mins = current.map((r) => num(r.das_min));
    const maxs = current.map((r) => num(r.das_max));
    if (mins.some((v) => v == null) || maxs.some((v) => v == null)) return null;
    from = Math.min(...(mins as number[]));
    to = Math.max(...(maxs as number[]));
  }
  for (const r of withPart) {
    const lo = num(r.das_min);
    const hi = num(r.das_max);
    if (lo == null || hi == null) return null;
    if (lo - grace <= to && from <= hi + grace) return null;
  }
  return { part, present_in: Array.from(new Set(withPart.map((r) => r.growth_stage))) };
}

/**
 * Reads the switch and the crop's stage parts. Null when the gate is off, the crop or its cultivation
 * method cannot be told, or anything fails — the caller then keeps every card. Never throws.
 */
export async function loadPlantPartGate(
  supabase: any,
  cropCode: string | null | undefined,
  cultivationMethod: string | null | undefined,
  traceId?: string | null,
  configOverride?: PlantPartGateConfig,
): Promise<PlantPartGate | null> {
  const trace = traceId ?? 'n/a';
  try {
    const config = configOverride ?? getConfigJson<PlantPartGateConfig>('plant_part_gate', {});
    if (config?.enabled !== true) return null;
    const crop = lower(cropCode);
    if (!crop) return null;

    const { data: stages, error: stageErr } = await supabase
      .from('crop_stage_master')
      .select('id, growth_stage, das_min, das_max, boundary_grace_days, cultivation_method')
      .eq('crop_code', crop)
      .eq('is_active', true);
    if (stageErr) {
      console.warn(`[PLANT_PART_GATE] trace=${trace} crop_stage_master error=${stageErr.message} → not applied`);
      return null;
    }
    const methods: string[] = Array.from(new Set<string>((stages ?? []).map((s: any) => lower(s?.cultivation_method)).filter(Boolean)));
    let lane = lower(cultivationMethod) || null;
    if (!lane) {
      // One stage chain for this crop → that chain. More than one and no method known → not applied.
      if (methods.length > 1) {
        console.log(`[PLANT_PART_GATE] trace=${trace} crop=${crop} cultivation_method unknown, chains=${methods.length} → not applied`);
        return null;
      }
      lane = methods[0] ?? null;
    }
    const laneRows = (stages ?? []).filter((s: any) => {
      const m = lower(s?.cultivation_method);
      return !m || !lane || m === lane;
    });
    if (laneRows.length === 0) return null;

    const { data: partRows, error: partErr } = await supabase
      .from('crop_stage_plant_part')
      .select('stage_id, plant_part')
      .in('stage_id', laneRows.map((s: any) => s.id));
    if (partErr) {
      console.warn(`[PLANT_PART_GATE] trace=${trace} crop_stage_plant_part error=${partErr.message} → not applied`);
      return null;
    }
    const partsByStage = new Map<string, string[]>();
    for (const p of partRows ?? []) {
      const part = lower(p?.plant_part);
      if (!part) continue;
      const k = String(p.stage_id);
      partsByStage.set(k, [...(partsByStage.get(k) ?? []), part]);
    }
    if (partsByStage.size === 0) return null;

    return {
      crop,
      cultivationMethod: lane,
      ungated: new Set((Array.isArray(config.ungated_parts) ? config.ungated_parts : []).map(lower).filter(Boolean)),
      rows: laneRows.map((s: any) => ({
        growth_stage: lower(s.growth_stage),
        das_min: num(s.das_min),
        das_max: num(s.das_max),
        boundary_grace_days: num(s.boundary_grace_days),
        parts: partsByStage.get(String(s.id)) ?? [],
      })),
    };
  } catch (e) {
    console.warn(`[PLANT_PART_GATE] trace=${trace} failed → not applied: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

/** True when the card stays. Logs the drop. */
export function cardPassesPlantPartGate(
  gate: PlantPartGate | null,
  row: { observation_code?: string | null; visible_plant_part?: string | null } | null | undefined,
  stage: string | null | undefined,
  das: number | null | undefined,
  site: string,
  traceId?: string | null,
): boolean {
  const drop = plantPartDrop(gate, row?.visible_plant_part, stage, das);
  if (!drop) return true;
  console.log(
    `[OBS_PLANT_PART_DROPPED] trace=${traceId ?? 'n/a'} site=${site} code=${row?.observation_code} crop=${gate?.crop} ` +
    `stage=${lower(stage)} das=${das ?? '?'} part=${drop.part} present_in=[${drop.present_in.join(',')}]`,
  );
  return false;
}
