import { useEffect, useState } from 'react';
import { supabase, getSessionToken } from '@/integrations/supabase/client';
import type { PlantingLayoutRow } from '@/lib/schedule/plantingLayout';

export interface PlantingLayoutOptions {
  /** this crop has printed layouts, so the form asks the question */
  ask: boolean;
  /** the water system saved on the land */
  irrigationType: string | null;
  layouts: PlantingLayoutRow[];
}
const NOT_ASKED: PlantingLayoutOptions = { ask: false, irrigationType: null, layouts: [] };

/** Printed row and plant gaps for this crop on this land. A crop without any, or a failed read, asks nothing. */
export function usePlantingLayouts(landId: string, cropId: string | null): PlantingLayoutOptions {
  const [options, setOptions] = useState<PlantingLayoutOptions>(NOT_ASKED);
  useEffect(() => {
    let alive = true;
    setOptions(NOT_ASKED);
    if (!cropId) return;
    supabase.functions.invoke('ai-smart-schedule', {
      body: { action: 'planting_layout_options', landId, cropId },
      headers: { 'x-session-token': getSessionToken() || '' },
    }).then(({ data, error }) => {
      if (!alive || error || !data?.success) return;
      setOptions({ ask: data.ask === true, irrigationType: data.irrigation_type ?? null, layouts: (data.layouts || []) as PlantingLayoutRow[] });
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [landId, cropId]);
  return options;
}
