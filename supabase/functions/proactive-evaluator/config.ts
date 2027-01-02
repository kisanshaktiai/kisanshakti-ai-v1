// =====================================================
// config.ts — DATABASE-DRIVEN RUNTIME CONFIGURATION
// CHANGE LOG (newest first)
// 2027-01-02 — MethodParams gains fieldOutlook (+ its version) and et0Hargreaves
//   (FIELD_OUTLOOK and ET0_HARGREAVES, approved only): the limits of the daily
//   field outlook (field-outlook.ts) and the ET0 coefficients of a forecast day.
//   Absent → no outlook is recorded. Nothing else changes.
// 2026-10-04 — MethodParams gains satWater (SAT_WATER_CORROBORATION, approved
//   only): the satellite canopy-moisture / surface-water limits the evaluator
//   uses to agree or disagree with the soil-water bucket. Absent → no verdict.
// 2026-09-27 — AI model SSOT: 'enrichment_model' removed (code default
//   'gpt-5-mini'). The enrichment model now comes from the AI model registry
//   (task alert.enrich); a proactive_evaluator_config row with that key is
//   ignored like any other unknown key. Every other key is unchanged.
// The code defines NOTHING agronomic. Every cap, window, threshold source,
// and kill switch is read from the database (the enrichment model from the
// AI model registry, see enrichment.ts):
//   * proactive_evaluator_config  — behaviour (tenant row overrides global)
//   * sci_method_registry         — governed scientific parameters (approved only)
//   * alert_suppression_matrix    — safety-block suppression semantics
// =====================================================

import { DEPTH_GUIDE_METHOD_ID } from '../_shared/irrigation-depth.ts';

export interface EvaluatorConfig {
  daily_alert_cap_per_farmer: number;
  default_cooldown_hours: number;
  weather_freshness_hours: number;
  weather_proximity_max_km: number;
  alert_expiry_days: number;
  enrichment_min_risk_score: number;
  enrichment_batch_max: number;
  category_fallback_enabled: boolean;
  neural_invention_allowed: boolean;
  /** 2026-10-02: the decision_rules regex/≥50%-match bridge path. OFF unless
   *  the DB turns it on; compiled predicates are unaffected. */
  decision_rule_legacy_bridge_enabled: boolean;
  /** 2026-10-02: newest land_weather_state row older than this (days) is not used. */
  derived_max_age_days: number;
  /** 2026-10-02: most decision-graph advice rows attached to one alert. */
  graph_advice_max_rules: number;
}

export const CONFIG_SENTINEL = '00000000-0000-0000-0000-000000000000';

export async function loadEvaluatorConfig(supabase: any, tenantId: string): Promise<EvaluatorConfig> {
  // Fail-safe defaults mirror the seeded global rows; kill switches default OFF.
  const cfg: EvaluatorConfig = {
    daily_alert_cap_per_farmer: 5,
    default_cooldown_hours: 24,
    weather_freshness_hours: 6,
    weather_proximity_max_km: 55,
    alert_expiry_days: 7,
    enrichment_min_risk_score: 50,
    enrichment_batch_max: 8,
    category_fallback_enabled: false,
    neural_invention_allowed: false,
    decision_rule_legacy_bridge_enabled: false,
    derived_max_age_days: 2,
    graph_advice_max_rules: 3,
  };
  const { data } = await supabase
    .from('proactive_evaluator_config')
    .select('tenant_id, config_key, config_value')
    .in('tenant_id', [CONFIG_SENTINEL, tenantId]);
  if (!data) return cfg;
  // Global sentinel first, tenant rows override.
  const ordered = [...data].sort((a: any) => (a.tenant_id === CONFIG_SENTINEL ? -1 : 1));
  for (const row of ordered) {
    const key = row.config_key as keyof EvaluatorConfig;
    if (!(key in cfg)) continue;
    const v = row.config_value;
    if (typeof cfg[key] === 'boolean') (cfg as any)[key] = v === true || v === 'true';
    else if (typeof cfg[key] === 'string') (cfg as any)[key] = typeof v === 'string' ? v.replace(/^"|"$/g, '') : String(v);
    else {
      const n = Number(v);
      if (Number.isFinite(n)) (cfg as any)[key] = n;
    }
  }
  return cfg;
}

export interface MethodParams {
  irrigation: Record<string, any> | null;   // IRRIGATION_METHOD_PARAMS@approved
  urgency: Record<string, any> | null;      // ALERT_URGENCY_THRESHOLDS@approved
  infiltration: Record<string, any> | null; // SOIL_INFILTRATION_CAPS@approved
  satWater: Record<string, any> | null;     // SAT_WATER_CORROBORATION@approved
  depthGuide: Record<string, any> | null;   // IRRIGATION_DEPTH_GUIDE_IN@approved (depth of one irrigation)
  fieldOutlook: Record<string, any> | null; // FIELD_OUTLOOK@approved (daily field outlook, record only)
  fieldOutlookVersion: string | null;
  et0Hargreaves: Record<string, any> | null; // ET0_HARGREAVES@approved (ET0 of a forecast day)
}

export async function loadApprovedMethodParams(supabase: any): Promise<MethodParams> {
  const { data } = await supabase
    .from('sci_method_registry')
    .select('method_id, version, params')
    .in('method_id', ['IRRIGATION_METHOD_PARAMS', 'ALERT_URGENCY_THRESHOLDS', 'SOIL_INFILTRATION_CAPS', 'SAT_WATER_CORROBORATION', DEPTH_GUIDE_METHOD_ID, 'FIELD_OUTLOOK', 'ET0_HARGREAVES'])
    .eq('review_status', 'approved')
    .order('version', { ascending: false });
  const out: MethodParams = { irrigation: null, urgency: null, infiltration: null, satWater: null, depthGuide: null, fieldOutlook: null, fieldOutlookVersion: null, et0Hargreaves: null };
  for (const row of (data || [])) {
    if (row.method_id === 'IRRIGATION_METHOD_PARAMS' && !out.irrigation) out.irrigation = row.params;
    if (row.method_id === 'ALERT_URGENCY_THRESHOLDS' && !out.urgency) out.urgency = row.params;
    if (row.method_id === 'SOIL_INFILTRATION_CAPS' && !out.infiltration) out.infiltration = row.params;
    if (row.method_id === 'SAT_WATER_CORROBORATION' && !out.satWater) out.satWater = row.params;
    if (row.method_id === DEPTH_GUIDE_METHOD_ID && !out.depthGuide) out.depthGuide = row.params;
    if (row.method_id === 'FIELD_OUTLOOK' && !out.fieldOutlook) { out.fieldOutlook = row.params; out.fieldOutlookVersion = String(row.version ?? ''); }
    if (row.method_id === 'ET0_HARGREAVES' && !out.et0Hargreaves) out.et0Hargreaves = row.params;
  }
  return out;
}

export interface SuppressionRow {
  suppressor_rule_code: string;
  suppressed_category: string;
  suppression_hours: number;
}

export async function loadSuppressionMatrix(supabase: any): Promise<SuppressionRow[]> {
  const { data } = await supabase
    .from('alert_suppression_matrix')
    .select('suppressor_rule_code, suppressed_category, suppression_hours')
    .eq('is_active', true);
  return (data || []) as SuppressionRow[];
}
