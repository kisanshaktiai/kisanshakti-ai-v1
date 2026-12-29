import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { yieldUnitOf, type YieldUnit } from '@/lib/yieldUnit';

let cache: Map<string, YieldUnit> | null = null;
let inflight: Promise<Map<string, YieldUnit>> | null = null;

/** Only crops that carry a unit of their own are read; both the crop id and the crop code lead to it. */
function loadUnits(): Promise<Map<string, YieldUnit>> {
  if (cache) return Promise.resolve(cache);
  if (inflight) return inflight;
  inflight = (async () => {
    const { data, error } = await supabase.from('crops').select('id, value, metadata').not('metadata->yield_unit', 'is', null);
    inflight = null;
    if (error) { console.error('[useYieldUnits] load error', error); return new Map<string, YieldUnit>(); }
    const map = new Map<string, YieldUnit>();
    for (const c of data ?? []) {
      const unit = yieldUnitOf(c.metadata);
      map.set(c.id, unit);
      map.set(String(c.value).toLowerCase(), unit);
    }
    cache = map;
    return map;
  })();
  return inflight;
}

/** Gives the unit for a crop by its id or its code; quintal until the crop's row says otherwise. */
export function useYieldUnits(): (crop: string | null | undefined) => YieldUnit {
  const [units, setUnits] = useState<Map<string, YieldUnit>>(cache ?? new Map());
  useEffect(() => {
    let alive = true;
    void loadUnits().then((m) => { if (alive) setUnits(m); });
    return () => { alive = false; };
  }, []);
  return useCallback((crop) => units.get(String(crop ?? '').toLowerCase()) ?? 'quintal', [units]);
}
