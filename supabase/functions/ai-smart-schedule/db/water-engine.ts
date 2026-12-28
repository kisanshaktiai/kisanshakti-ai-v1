// ai-smart-schedule/db/water-engine.ts — what the daily water engine knows about this field (read only).
//
// 2026-12-28 — The daily water engine (../../weather) works out a field's crop water from published
// data: Kc of the day, root depth of the day, soil water store, ET0. The schedule did not use any of
// it, so an irrigation card had no litres. This file reads the SAME tables for the schedule and hands
// them to generator/water-plan.ts, which calls the engine's own functions. No engine rule is copied or
// changed here, and nothing is written.
//
// Every read is tolerant: a missing table, column or row leaves that part empty and says so in `gaps`.
// A schedule is never blocked by missing water data.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.57.2";
import { loadSciMethods, methodParams, type MethodsMap } from "../../weather/sci-methods.ts";
import type { KcPolicyTier } from "../../weather/water-reference.ts";
import { SOIL_TEXTURE_DEFAULTS } from "../../weather/soil-texture-defaults.ts";
import type { IrrigationSetup } from "../../_shared/irrigation-system-output.ts";
import type { ResolvedInputs } from "./resolve-inputs.ts";

type Row = Record<string, unknown>;
const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
const num = (v: unknown): number | null => v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v);

/** Weather older than this is not "present weather". */
const ET0_MAX_AGE_DAYS = 3;

export interface WaterEngineData {
  cropCode: string;
  regionCode: string | null;
  cropCycle: string | null;
  season: string | null;
  cultivationMethod: string | null;
  varietyName: string | null;
  rows: { equations: Row[]; curves: Row[]; stageMeasured: Row[]; fao: Row[]; rootZone: Row[] };
  policy: { tiers: KcPolicyTier[]; singleCycleValues: string[]; rootZoneStatuses: string[] };
  methods: MethodsMap;
  texture: { sandFrac: number; clayFrac: number; omPct?: number; basis: "soil_test" | "soil_type" } | null;
  soilType: string | null;
  /** lands.irrigation_type, lower case; null when the farmer has not said. */
  irrigationType: string | null;
  /** From the land's water source; null when not known. */
  irrigated: boolean | null;
  setup: IrrigationSetup | null;
  /** The institute's own recommendations for this crop, state and irrigation method. */
  recommendations: Row[];
  et0: { mm: number; date: string } | null;
  todayIso: string;
  gaps: string[];
}

const settled = async (q: PromiseLike<{ data: unknown; error: unknown }>): Promise<unknown> => {
  try { const r = await q; return r?.error ? null : r?.data ?? null; } catch { return null; }
};

export async function loadWaterEngine(supabase: SupabaseClient, inputs: ResolvedInputs, landId: string, todayIso: string): Promise<WaterEngineData | null> {
  const crop = norm(inputs.cropCode);
  if (!crop) return null;
  const gaps: string[] = [];
  try {
    const active = (table: string) => settled(supabase.from(table).select("*").eq("crop_code", crop).eq("is_active", true));
    const [methods, eq, cv, sm, fao, rz, rec, landRow, soilRow, stateRow, setupRow] = await Promise.all([
      loadSciMethods(supabase as never),
      active("crop_kc_equation"), active("crop_kc_curve"), active("crop_kc_stage_measured"),
      settled(supabase.from("crop_water_requirement").select("*").eq("crop_code", crop)),
      active("crop_root_zone_parameter"), active("irrigation_method_recommendation"),
      settled(supabase.from("lands").select("soil_type, irrigation_type").eq("id", landId).maybeSingle()),
      settled(supabase.from("soil_health").select("sand_percent, clay_percent, organic_carbon").eq("land_id", landId).order("updated_at", { ascending: false }).limit(1).maybeSingle()),
      settled(supabase.from("land_weather_state").select("metric_date, et0_mm").eq("land_id", landId).not("et0_mm", "is", null).order("metric_date", { ascending: false }).limit(1).maybeSingle()),
      settled(supabase.from("land_irrigation_setup").select("*").eq("land_id", landId).limit(1).maybeSingle()),
    ]);
    const list = (v: unknown) => (Array.isArray(v) ? v : []) as Row[];
    const land = (landRow ?? {}) as Row, soil = (soilRow ?? {}) as Row, state = (stateRow ?? {}) as Row;
    const policy = methodParams(methods, "KC_REFERENCE_POLICY");

    const om = num(soil.organic_carbon) !== null ? (num(soil.organic_carbon) as number) * 1.724 : undefined;
    const sand = num(soil.sand_percent), clay = num(soil.clay_percent);
    const byClass = SOIL_TEXTURE_DEFAULTS[norm(land.soil_type)];
    const texture = sand !== null && clay !== null
      ? { sandFrac: sand / 100, clayFrac: clay / 100, omPct: om, basis: "soil_test" as const }
      : byClass ? { sandFrac: byClass.sand, clayFrac: byClass.clay, omPct: om ?? byClass.om, basis: "soil_type" as const } : null;
    if (!texture) gaps.push("water_engine_soil_type_unknown");

    const et0Mm = num(state.et0_mm), et0Date = String(state.metric_date ?? "").slice(0, 10);
    const ageDays = et0Date ? Math.round((Date.parse(todayIso) - Date.parse(et0Date)) / 86400000) : null;
    const et0 = et0Mm !== null && et0Mm > 0 && ageDays !== null && ageDays >= 0 && ageDays <= ET0_MAX_AGE_DAYS ? { mm: et0Mm, date: et0Date } : null;
    if (!et0) gaps.push("water_engine_no_recent_et0_for_field");

    const irrigationType = norm(land.irrigation_type) || null;
    if (!irrigationType) gaps.push("water_engine_irrigation_type_not_given");
    const same = (cell: unknown, mine: string | null) => !norm(cell) || norm(cell) === norm(mine);
    return {
      cropCode: crop, regionCode: inputs.regionCode, cropCycle: inputs.cropCycle, season: inputs.sowingSeason ?? null,
      cultivationMethod: inputs.cultivationMethod, varietyName: inputs.varietyName,
      rows: { equations: list(eq), curves: list(cv), stageMeasured: list(sm), fao: list(fao), rootZone: list(rz) },
      policy: { tiers: (policy.tiers ?? []) as KcPolicyTier[], singleCycleValues: (policy.single_cycle_values ?? []) as string[], rootZoneStatuses: (policy.root_zone_statuses ?? []) as string[] },
      methods, texture, soilType: norm(land.soil_type) || null, irrigationType,
      irrigated: inputs.waterRegime == null ? null : inputs.waterRegime === "irrigated",
      setup: (setupRow ?? null) as IrrigationSetup | null,
      recommendations: list(rec).filter((r) => norm(r.review_status) === "approved" && norm(r.irrigation_method) === irrigationType
        && norm(r.region_code) === norm(inputs.regionCode) && same(r.season, inputs.sowingSeason ?? null)),
      et0, todayIso, gaps,
    };
  } catch (e) {
    console.warn("[ai-smart-schedule] water engine data not read (schedule continues without it):", (e as Error)?.message);
    return null;
  }
}
