import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface YieldByCondition { when: string; low: number; high: number }

export interface CropVariety {
  id: string;
  name: string;
  variety_code: string | null;
  brand: string | null;
  season: string | null;
  variety_class: string | null;
  maturity_days_min: number | null;
  maturity_days_max: number | null;
  yield_potential_qtl_per_acre: number | null;
  yield_irrigated_qtl_per_acre: number | null;
  yield_rainfed_qtl_per_acre: number | null;
  /** Printed yield for each planting season or water condition, in quintal per acre. */
  yield_by_condition: YieldByCondition[] | null;
  released_by: string | null;
  is_featured: boolean | null;
  label_hi: string | null;
  label_mr: string | null;
  parentage: string | null;
  seed_rate_kg_per_acre: number | null;
  spacing: string | null;
  state_suitability: string[] | null;
  agro_ecological_suitability: any;
  data_confidence_score: number | null;
  variety_completeness_score: number | null;
  disease_resistance: any;
  pest_tolerance: any;
  description: string | null;
}

export interface VarietyResistanceRow {
  pathogen: string;
  level: string;
  notes: string | null;
}

export interface VarietyTranslation {
  language_code: string;
  display_name: string | null;
  short_description: string | null;
  detailed_description: string | null;
  local_synonyms: string[] | null;
}

export interface VarietyOffering {
  offering_id: string | null;
  company_id: string | null;
  company_name: string | null;
  company_logo_url: string | null;
  brand_name: string | null;
  company_sku: string | null;
  price: number | null;
  currency: string | null;
  pack_size: number | null;
  pack_unit: string | null;
  availability_status: string | null;
  regions: string[] | null;
}

const varietyCache = new Map<string, CropVariety[]>();
const inflightVarieties = new Map<string, Promise<CropVariety[]>>();
const resistanceCache = new Map<string, VarietyResistanceRow[]>();
const inflightResistance = new Map<string, Promise<VarietyResistanceRow[]>>();
const translationCache = new Map<string, VarietyTranslation | null>(); // key: varietyId|lang
const inflightTranslation = new Map<string, Promise<VarietyTranslation | null>>();
const offeringsCache = new Map<string, VarietyOffering[]>();
const inflightOfferings = new Map<string, Promise<VarietyOffering[]>>();

async function fetchVarieties(cropId: string): Promise<CropVariety[]> {
  if (varietyCache.has(cropId)) return varietyCache.get(cropId)!;
  if (inflightVarieties.has(cropId)) return inflightVarieties.get(cropId)!;
  const p = (async () => {
    const { data, error } = await supabase
      .from('master_products')
      .select(
        'id,name,variety_code,brand,season,variety_class,maturity_days_min,maturity_days_max,yield_potential_qtl_per_acre,yield_irrigated_qtl_per_acre,yield_rainfed_qtl_per_acre,yield_by_condition:metadata->yield_by_condition,released_by,is_featured,label_hi,label_mr,parentage,seed_rate_kg_per_acre,spacing,state_suitability,agro_ecological_suitability,data_confidence_score,variety_completeness_score,disease_resistance,pest_tolerance,description' as string
      )
      .eq('product_type', 'seed')
      .eq('status', 'active')
      .eq('crop_id', cropId)
      .order('is_featured', { ascending: false })
      .order('recommendation_priority', { ascending: false, nullsFirst: false })
      .order('name', { ascending: true });
    if (error) {
      console.error('[useCropVarieties] load error', error);
      inflightVarieties.delete(cropId);
      return [];
    }
    const rows = (data ?? []) as unknown as CropVariety[];
    varietyCache.set(cropId, rows);
    inflightVarieties.delete(cropId);
    return rows;
  })();
  inflightVarieties.set(cropId, p);
  return p;
}

async function fetchResistance(varietyId: string): Promise<VarietyResistanceRow[]> {
  if (resistanceCache.has(varietyId)) return resistanceCache.get(varietyId)!;
  if (inflightResistance.has(varietyId)) return inflightResistance.get(varietyId)!;
  const p = (async () => {
    const { data, error } = await supabase
      .from('variety_resistance')
      .select('threat_name, threat_type, resistance_level, notes')
      .eq('variety_id', varietyId);
    if (error) {
      console.error('[useCropVarieties] resistance error', error);
      inflightResistance.delete(varietyId);
      return [];
    }
    const rows: VarietyResistanceRow[] = (data ?? []).map((r: any) => ({
      pathogen: r.threat_name || r.threat_type || 'unknown',
      level: r.resistance_level || 'unknown',
      notes: r.notes ?? null,
    }));
    resistanceCache.set(varietyId, rows);
    inflightResistance.delete(varietyId);
    return rows;
  })();
  inflightResistance.set(varietyId, p);
  return p;
}

async function fetchTranslation(varietyId: string, lang: string): Promise<VarietyTranslation | null> {
  const key = `${varietyId}|${lang}`;
  if (translationCache.has(key)) return translationCache.get(key)!;
  if (inflightTranslation.has(key)) return inflightTranslation.get(key)!;
  const p = (async () => {
    // Try requested lang; if empty, fall back to 'en'.
    const langs = lang === 'en' ? ['en'] : [lang, 'en'];
    const { data, error } = await supabase
      .from('variety_translations')
      .select('language_code, display_name, short_description, detailed_description, local_synonyms')
      .eq('variety_id', varietyId)
      .in('language_code', langs);
    if (error) {
      console.error('[useCropVarieties] translation error', error);
      inflightTranslation.delete(key);
      return null;
    }
    const rows = (data ?? []) as VarietyTranslation[];
    const picked =
      rows.find((r) => r.language_code === lang) ||
      rows.find((r) => r.language_code === 'en') ||
      null;
    translationCache.set(key, picked);
    inflightTranslation.delete(key);
    return picked;
  })();
  inflightTranslation.set(key, p);
  return p;
}

// Read-only: RLS on v_variety_offerings already limits rows to active offerings
// and allows public SELECT — no auth logic here.
async function fetchOfferings(varietyId: string): Promise<VarietyOffering[]> {
  if (offeringsCache.has(varietyId)) return offeringsCache.get(varietyId)!;
  if (inflightOfferings.has(varietyId)) return inflightOfferings.get(varietyId)!;
  const p = (async () => {
    const { data, error } = await supabase
      .from('v_variety_offerings')
      .select(
        'offering_id,company_id,company_name,company_logo_url,brand_name,company_sku,price,currency,pack_size,pack_unit,availability_status,regions'
      )
      .eq('variety_id', varietyId)
      .order('company_name', { ascending: true });
    if (error) {
      console.error('[useCropVarieties] offerings error', error);
      inflightOfferings.delete(varietyId);
      return [];
    }
    const rows = (data ?? []) as VarietyOffering[];
    offeringsCache.set(varietyId, rows);
    inflightOfferings.delete(varietyId);
    return rows;
  })();
  inflightOfferings.set(varietyId, p);
  return p;
}

function normalizeState(value: string | null | undefined): string {
  return String(value || '').trim().toLocaleLowerCase();
}

export function useRegionalCropVarieties(cropId?: string | null, state?: string | null) {
  const { varieties, loading } = useCropVarieties(cropId);
  const regionalVarieties = useMemo(() => {
    const normalized = normalizeState(state);
    if (!normalized) return varieties;
    const matched = varieties.filter((v) =>
      Array.isArray(v.state_suitability) &&
      v.state_suitability.some((s) => normalizeState(s) === normalized)
    );
    return matched.length ? matched : varieties;
  }, [varieties, state]);
  return {
    varieties: regionalVarieties,
    loading,
    hasRegionalMatch: regionalVarieties.some((v) =>
      Array.isArray(v.state_suitability) &&
      v.state_suitability.some((s) => normalizeState(s) === normalizeState(state))
    ),
  };
}

export function useCropVarieties(cropId?: string | null) {
  const [varieties, setVarieties] = useState<CropVariety[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let alive = true;
    if (!cropId) {
      setVarieties([]);
      return;
    }
    setLoading(true);
    fetchVarieties(cropId).then((rows) => {
      if (!alive) return;
      setVarieties(rows);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [cropId]);
  return { varieties, loading };
}

export function useVarietyResistance(varietyId?: string | null) {
  const [rows, setRows] = useState<VarietyResistanceRow[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let alive = true;
    if (!varietyId) { setRows([]); return; }
    setLoading(true);
    fetchResistance(varietyId).then((r) => {
      if (!alive) return;
      setRows(r);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [varietyId]);
  return { rows, loading };
}

export function useVarietyTranslation(varietyId?: string | null, lang: string = 'en') {
  const [translation, setTranslation] = useState<VarietyTranslation | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let alive = true;
    if (!varietyId) { setTranslation(null); return; }
    setLoading(true);
    fetchTranslation(varietyId, lang).then((r) => {
      if (!alive) return;
      setTranslation(r);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [varietyId, lang]);
  return { translation, loading };
}

export function useVarietyOfferings(varietyId?: string | null) {
  const [offerings, setOfferings] = useState<VarietyOffering[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let alive = true;
    if (!varietyId) { setOfferings([]); return; }
    setLoading(true);
    fetchOfferings(varietyId).then((rows) => {
      if (!alive) return;
      setOfferings(rows);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [varietyId]);
  return { offerings, loading };
}
/** How many threats of each kind a variety resists (levels R, HR, MR in variety_resistance). */
export interface VarietyResistanceSummary { disease: number; pest: number; abiotic: number }

const POSITIVE_RESISTANCE = ['R', 'HR', 'MR'];
const resistanceSummaryCache = new Map<string, Map<string, VarietyResistanceSummary>>();

/** One read for the whole list, so the picker can filter by resistance without a call per variety. */
export function useVarietyResistanceSummary(varietyIds: string[]) {
  const key = varietyIds.join(',');
  const [summary, setSummary] = useState<Map<string, VarietyResistanceSummary>>(new Map());
  useEffect(() => {
    let alive = true;
    if (!key) { setSummary(new Map()); return; }
    const cached = resistanceSummaryCache.get(key);
    if (cached) { setSummary(cached); return; }
    (async () => {
      const { data, error } = await supabase
        .from('variety_resistance')
        .select('variety_id, threat_type, resistance_level')
        .in('variety_id', key.split(','))
        .in('resistance_level', POSITIVE_RESISTANCE);
      if (error) { console.error('[useCropVarieties] resistance summary error', error); return; }
      const map = new Map<string, VarietyResistanceSummary>();
      for (const row of (data ?? []) as Array<{ variety_id: string; threat_type: string | null }>) {
        const entry = map.get(row.variety_id) ?? { disease: 0, pest: 0, abiotic: 0 };
        if (row.threat_type === 'disease' || row.threat_type === 'pest' || row.threat_type === 'abiotic') entry[row.threat_type] += 1;
        map.set(row.variety_id, entry);
      }
      resistanceSummaryCache.set(key, map);
      if (alive) setSummary(map);
    })();
    return () => { alive = false; };
  }, [key]);
  return summary;
}
