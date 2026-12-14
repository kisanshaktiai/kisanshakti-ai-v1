import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';

interface RefItem {
  id: string;
  label: string;
  value: string;
  description?: string;
}

interface LandFormRefData {
  soilTypes: RefItem[];
  waterSources: RefItem[];
  irrigationTypes: RefItem[];
}

const REF_QUERY_KEY = ['ref', 'soil-water-irrigation'] as const;

async function fetchLandFormRefData(): Promise<LandFormRefData> {
  const [soilTypesRes, waterSourcesRes, irrigationTypesRes] = await Promise.all([
    supabase.from('soil_types').select('*').eq('is_active', true).order('id'),
    supabase.from('water_sources').select('*').eq('is_active', true).order('id'),
    supabase.from('irrigation_types').select('*').eq('is_active', true).order('id'),
  ]);

  if (soilTypesRes.error) throw soilTypesRes.error;
  if (waterSourcesRes.error) throw waterSourcesRes.error;
  if (irrigationTypesRes.error) throw irrigationTypesRes.error;

  return {
    soilTypes: (soilTypesRes.data || []) as RefItem[],
    waterSources: (waterSourcesRes.data || []) as RefItem[],
    irrigationTypes: (irrigationTypesRes.data || []) as RefItem[],
  };
}

/**
 * Reference data for land forms — soil types, water sources, irrigation types.
 * Cached for the entire session (staleTime: Infinity) since this is static reference data.
 */
export function useLandFormData() {
  const { i18n } = useTranslation();
  const lang = (i18n.language || 'en').split('-')[0];
  const { data, isLoading, error } = useQuery({
    queryKey: REF_QUERY_KEY,
    queryFn: fetchLandFormRefData,
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: 1,
  });

  // The reference tables carry label_<lang> for every app language; show the farmer's own,
  // falling back to the English label. `value` stays the stored English key.
  const local = useMemo(() => {
    const pick = (items: RefItem[] = []) => items.map((it) => {
      const own = lang === 'en' ? null : (it as unknown as Record<string, string | null>)[`label_${lang}`];
      return own ? { ...it, label: own } : it;
    });
    return { soilTypes: pick(data?.soilTypes), waterSources: pick(data?.waterSources), irrigationTypes: pick(data?.irrigationTypes) };
  }, [data, lang]);

  return {
    soilTypes: local.soilTypes,
    waterSources: local.waterSources,
    irrigationTypes: local.irrigationTypes,
    loading: isLoading,
    error: error ? 'Failed to load form data' : null,
  };
}
