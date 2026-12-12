/**
 * CHANGE LOG
 * 2026-12-12 — The land card showed no weather, crop variety, stage or soil. The database refuses the
 *   farmer app's direct reads of lands, crop_schedules and soil_health and its call to the stage
 *   resolver (Postgres: "permission denied"), and weather_current rows are stored per weather cell
 *   (location_key), never per land_id. Land, soil, satellite reading and stage now come through
 *   lands-api, the active crop through schedules-api (the paths the rest of the app uses), and the
 *   weather from the land's own cell (lands.cell_key), the same row the AI chat reads.
 *
 * useLandChatContext
 *
 * SINGLE prefetch/query hook that assembles the full "land-specific chat"
 * context BEFORE the farmer starts typing in a land tab of AI Chat.
 *
 * Contract (no assumptions, DB is SSOT):
 *   Fetches, scoped to (land_id, tenant_id, farmer_id):
 *     • lands-api (one land)  → the authoritative land row with every column, its latest
 *                               soil_health values, and the stage from the stage resolver
 *                               (resolve_crop_phenology_for_land, read server-side).
 *     • schedules-api         → active crop schedule: crop_name, crop_variety,
 *                               sowing_date, expected_harvest_date, status.
 *     • v_ndvi_decision_grade → newest decision-grade optical NDVI pass for the field.
 *     • weather_current       → live weather of the land's weather cell (lands.cell_key).
 *     • land_weather_state    → latest per-land derived agronomy
 *                               (daily GDD, ET0, VPD, water balance, risk).
 *
 * Every column referenced here was verified against the live public schema
 * (see .lovable/plan.md audit — 2026-07-07). No column is assumed.
 *
 * Consumers:
 *   • LandContextCard renders the resolved values.
 *   • EnhancedAIChatInterface calls `prefetchLandChatContext(qc, ...)` when the
 *     farmer taps a land tab so the panel is ready on first paint.
 */

import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { supabaseWithAuth } from '@/integrations/supabase/client';
import { useAuthStore } from '@/stores/authStore';
import { landsApi } from '@/services/landsApi';
import { schedulesApi } from '@/services/schedulesApi';

export interface LandChatContext {
  land: any | null;
  /**
   * Active crop schedule row from `public.crop_schedules` — the SSOT for
   * "what is planted right now" (crop_name, crop_variety, variety_id,
   * sowing_date, expected_harvest_date, status/lifecycle).
   */
  activeCrop: {
    crop_name: string | null;
    crop_variety: string | null;
    variety_id: string | null;
    sowing_date: string | null;
    expected_harvest_date: string | null;
    actual_harvest_date: string | null;
    status: string | null;
    lifecycle_status: string | null;
    harvest_status: string | null;
    stages_covered: any | null;
  } | null;
  /**
   * Stage SSOT: `public.resolve_crop_phenology(land_id, today)` — derives the
   * current growth stage from crop_stage_master + variety_phenology_profile
   * (variety-aware), using the schedule's sowing_date and any GDD data.
   * NEVER derive stage on the client — always trust this resolver.
   */
  phenology: {
    stage_uuid: string | null;
    stage_code: string | null;
    growth_stage: string | null;
    crop_code: string | null;
    crop_cycle: string | null;
    current_das: number | null;
    current_gdd: number | null;
    expected_ndvi_min: number | null;
    expected_ndvi_max: number | null;
    expected_height_cm_min: number | null;
    expected_height_cm_max: number | null;
    phenology_index: number | null;
    confidence: number | null;
    reference_system: string | null;
    source: string | null;
    resolver_version: number | null;
    /** Resolver-emitted evidence tokens, e.g. `boundary_zone:recently_entered`. */
    evidence: string[] | null;
    evidence_sources: string[] | null;
  } | null;
  soil: {
    ph_level: number | null;
    soil_type: string | null;
    texture: string | null;
    nitrogen_level: string | null;
    phosphorus_level: string | null;
    potassium_level: string | null;
    organic_carbon: number | null;
    soil_moisture_surface_percent: number | null;
    agro_climatic_zone: string | null;
    test_date: string | null;
    source: string | null;
  } | null;
  ndvi: {
    date: string | null;
    ndvi_value: number | null;
    mean_ndvi: number | null;
    coverage_percentage: number | null;
    cloud_coverage: number | null;
    quality_score: number | null;
    image_url: string | null;
  } | null;
  weather: {
    temperature_celsius: number | null;
    humidity_percent: number | null;
    wind_speed_kmh: number | null;
    rain_1h_mm: number | null;
    rain_24h_mm: number | null;
    weather_description: string | null;
    observation_time: string | null;
  } | null;
  /**
   * From `public.land_weather_state`.
   * NOTE: `gdd_daily` is TODAY's GDD contribution — NOT season-cumulative GDD.
   * Season-cumulative GDD lives in `lands.current_gdd`.
   */
  weatherMetrics: {
    metric_date: string | null;
    gdd_daily: number | null;
    et0_mm: number | null;
    vpd_kpa: number | null;
    total_rainfall_mm: number | null;
    effective_rainfall_mm: number | null;
    water_deficit_mm: number | null;
    irrigation_needed: boolean | null;
    irrigation_urgency: string | null;
    disease_risk_score: number | null;
    disease_risk_level: string | null;
    crop_stress_level: string | null;
    water_balance_status: string | null;
    computed_at: string | null;
  } | null;
}

const EMPTY_CTX: LandChatContext = {
  land: null,
  activeCrop: null,
  phenology: null,
  soil: null,
  ndvi: null,
  weather: null,
  weatherMetrics: null,
};

const FIVE_MIN = 5 * 60 * 1000;

export const landChatContextKey = (landId: string | null, tenantId?: string) =>
  ['land-chat-context', landId, tenantId] as const;

async function fetchLandChatContext(
  landId: string,
  tenantId: string,
  farmerId: string,
): Promise<LandChatContext> {
  const client = supabaseWithAuth(farmerId, tenantId);

  // Land (every column, with soil and stage) and the active crop schedule come through the
  // edge APIs: the database refuses the farmer app's direct read of these tables and its call
  // to the stage resolver. Neither call is allowed to fail the whole card.
  const [land, schedules] = await Promise.all([
    landsApi.fetchLandById(landId) as Promise<any | null>,
    schedulesApi.fetchSchedules(landId).catch(() => [] as any[]),
  ]);

  // Active crop schedule = SSOT for what is planted now (crop + variety + sowing);
  // newest sowing first, as before.
  const activeSchedule: any =
    [...((schedules as any[]) ?? [])]
      .filter((s) => s?.is_active !== false)
      .sort((a, b) => String(b?.sowing_date ?? '').localeCompare(String(a?.sowing_date ?? '')))[0] ?? null;

  // Weather is stored per weather cell. The land's cell is lands.cell_key; a row past its
  // expiry is not shown as "now" (the AI chat applies the same two conditions).
  const cellKey = String(land?.cell_key ?? '').trim();

  const [ndviRes, wxRes, wxMetricRes] = await Promise.all([
    // Newest decision-grade optical pass. Raw ndvi_data ordered by date puts a radar row
    // (ndvi_value NULL) first whenever radar is the newest visit, which blanked this reading.
    client
      .from('v_ndvi_decision_grade')
      .select('acquisition_date, ndvi_value, quality_score, cloud_cover')
      .eq('land_id', landId)
      .eq('tenant_id', tenantId)
      .order('acquisition_date', { ascending: false })
      .limit(1)
      .maybeSingle(),
    cellKey
      ? client
          .from('weather_current')
          .select('temperature_celsius, humidity_percent, wind_speed_kmh, rain_1h_mm, rain_24h_mm, weather_description, observation_time')
          .eq('location_key', cellKey)
          .gt('expires_at', new Date().toISOString())
          .order('observation_time', { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    client
      .from('land_weather_state')
      .select(
        'metric_date, gdd_daily, et0_mm, vpd_kpa, total_rainfall_mm, ' +
        'effective_rainfall_mm, water_deficit_mm, irrigation_needed, ' +
        'irrigation_urgency, disease_risk_score, disease_risk_level, ' +
        'crop_stress_level, water_balance_status, computed_at'
      )
      .eq('land_id', landId)
      .eq('tenant_id', tenantId)
      .order('metric_date', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  // Stage: the resolver's own row, attached by lands-api. Nothing is derived here; when the
  // server does not send it, no stage is shown.
  const phenRow = land?.phenology ?? null;

  // Soil: lands-api returns the latest soil_health values under its own names.
  const sd = land?.soil_data ?? null;
  const num = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

  return {
    land: land ?? null,
    activeCrop: activeSchedule
      ? {
          crop_name: activeSchedule.crop_name ?? null,
          crop_variety: activeSchedule.crop_variety ?? null,
          variety_id: activeSchedule.variety_id ?? null,
          sowing_date: activeSchedule.sowing_date ?? null,
          expected_harvest_date: activeSchedule.expected_harvest_date ?? null,
          actual_harvest_date: activeSchedule.actual_harvest_date ?? null,
          status: activeSchedule.status ?? null,
          lifecycle_status: activeSchedule.lifecycle_status ?? null,
          harvest_status: activeSchedule.harvest_status ?? null,
          stages_covered: activeSchedule.stages_covered ?? null,
        }
      : null,
    phenology: (phenRow as any) ?? null,
    soil: sd
      ? {
          ph_level: num(sd.ph),
          soil_type: null,
          texture: null,
          nitrogen_level: null,
          phosphorus_level: null,
          potassium_level: null,
          organic_carbon: num(sd.organic_carbon),
          soil_moisture_surface_percent: num(sd.moisture),
          agro_climatic_zone: null,
          test_date: sd.test_date ?? null,
          source: sd.source ?? null,
        }
      : null,
    ndvi: ndviRes.data
      ? {
          date: ndviRes.data.acquisition_date ?? null,
          ndvi_value: ndviRes.data.ndvi_value ?? null,
          mean_ndvi: null,
          coverage_percentage: null,
          cloud_coverage: ndviRes.data.cloud_cover ?? null,
          quality_score: ndviRes.data.quality_score ?? null,
          image_url: null,
        }
      : null,
    weather: (wxRes.data as any) ?? null,
    weatherMetrics: (wxMetricRes.data as any) ?? null,
  };
}

export function useLandChatContext(landId: string | null | undefined) {
  const { user, session } = useAuthStore();
  const tenantId = user?.tenantId ?? session?.tenantId;
  const farmerId = user?.id ?? session?.farmerId;

  const query = useQuery({
    queryKey: landChatContextKey(landId ?? null, tenantId),
    queryFn: () => fetchLandChatContext(landId!, tenantId!, farmerId!),
    enabled: !!landId && !!tenantId && !!farmerId,
    staleTime: FIVE_MIN,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  return {
    context: query.data ?? EMPTY_CTX,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error,
    refetch: query.refetch,
  };
}

/**
 * Fire-and-forget prefetch used on land-tab click so the panel is ready
 * before the farmer's first paint / first message.
 */
export function prefetchLandChatContext(
  qc: QueryClient,
  landId: string,
  tenantId: string,
  farmerId: string,
): void {
  if (!landId || !tenantId || !farmerId) return;
  void qc.prefetchQuery({
    queryKey: landChatContextKey(landId, tenantId),
    queryFn: () => fetchLandChatContext(landId, tenantId, farmerId),
    staleTime: FIVE_MIN,
  });
}
