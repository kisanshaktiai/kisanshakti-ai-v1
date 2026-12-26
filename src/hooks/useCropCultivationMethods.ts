import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { getPlantingChoices, type CropMethodLink, type CropMethodMaster, type CropStageEvidence } from '@/lib/schedule/cultivationMethod';

const METHOD_COLUMNS = 'method_code,method_name_en,method_name_hi,method_name_mr,requires_nursery,is_active,parent_method_code,field_clock_reference,propagation_material,method_class';

/** The ways this crop can be started, from crop_cultivation_methods, cultivation_method_master and crop_stage_master. */
export function useCropCultivationMethods(cropId: string | null) {
  const [catalog, setCatalog] = useState<{master: CropMethodMaster[];links: CropMethodLink[];stages: CropStageEvidence[]}>({
    master: [], links: [], stages: []
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setCatalog({master: [],links: [],stages: []});
    setError(null);
    if (!cropId) { setLoading(false); return () => { alive = false; }; }
    setLoading(true);
    (async () => {
      const { data: crop, error: cropError } = await supabase.from('crops')
        .select('value').eq('id',cropId).maybeSingle();
      if (cropError || !crop?.value) throw new Error(cropError?.message || 'Crop code is unavailable');
      const [linked, masters, stages] = await Promise.all([
        supabase.from('crop_cultivation_methods')
          .select('method_code,is_primary').eq('crop_code',crop.value),
        supabase.from('cultivation_method_master')
          .select(METHOD_COLUMNS)
          .eq('is_active',true),
        supabase.from('crop_stage_master')
          .select('cultivation_method,crop_cycle,stage_code,growth_stage,das_min,das_max,das_reference')
          .eq('crop_code',crop.value).eq('is_active',true)
      ]);
      if (linked.error || masters.error || stages.error)
        throw new Error(linked.error?.message || masters.error?.message || stages.error?.message);
      if (alive) setCatalog({
        links:(linked.data||[]) as CropMethodLink[],
        master:(masters.data||[]) as unknown as CropMethodMaster[],
        stages:(stages.data||[]) as unknown as CropStageEvidence[]
      });
    })().catch((e: unknown) => {
      console.error('[useCropCultivationMethods] catalogue failed',e);
      if (alive) setError(e instanceof Error ? e.message : 'Could not load planting methods');
    }).finally(()=>{if(alive)setLoading(false);});
    return ()=>{alive=false;};
  },[cropId]);
  const choices = useMemo(() => getPlantingChoices(catalog.master,catalog.links,catalog.stages), [catalog]);
  return {choices,loading,error};
}

/**
 * Crops a schedule can be made for: those with at least one method that has a full calendar. Null while it is not known
 * (loading, or the read failed); the crop list then marks nothing.
 */
export function useCropsWithCalendar(): Set<string> | null {
  const { data } = useQuery({
    queryKey: ['crops-with-calendar'],
    staleTime: 60 * 60 * 1000,
    retry: 1,
    queryFn: async () => {
      const [crops, links, masters, stages] = await Promise.all([
        supabase.from('crops').select('id,value').eq('is_active', true),
        supabase.from('crop_cultivation_methods').select('crop_code,method_code,is_primary'),
        supabase.from('cultivation_method_master').select(METHOD_COLUMNS).eq('is_active', true),
        supabase.from('crop_stage_master').select('crop_code,cultivation_method,crop_cycle,stage_code,growth_stage').eq('is_active', true),
      ]);
      const failed = [crops, links, masters, stages].find((r) => r.error);
      if (failed?.error) throw failed.error;
      const linkRows = (links.data ?? []) as Array<CropMethodLink & { crop_code: string }>;
      const stageRows = (stages.data ?? []) as Array<CropStageEvidence & { crop_code: string }>;
      return (crops.data ?? []).filter((c) => getPlantingChoices((masters.data ?? []) as unknown as CropMethodMaster[],
        linkRows.filter((l) => l.crop_code === c.value), stageRows.filter((x) => x.crop_code === c.value)).length > 0).map((c) => c.id as string);
    },
  });
  return useMemo(() => (data?.length ? new Set(data) : null), [data]);
}
