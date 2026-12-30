import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { supabase, getSessionToken } from '@/integrations/supabase/client';
import type { YieldGoalOption } from '@/lib/schedule/yieldGoal';

export interface YieldGoalField {
  landId: string; cropName: string; cropVariety: string; cultivationMethod: string | null; cropCycle: string | null; isReadyMadePlant: boolean;
  sowingDate: Date | undefined; transplantDate: Date | undefined; irrigationType: string | null;
}

/** Yield goals the university printed for this crop, variety, planting season and water system. None, or a failed read, asks nothing. */
export function useYieldGoals(f: YieldGoalField): YieldGoalOption[] {
  const [goals, setGoals] = useState<YieldGoalOption[]>([]);
  const day = (d: Date | undefined) => (d ? format(d, 'yyyy-MM-dd') : null);
  const body = f.cropName && f.cultivationMethod && f.sowingDate
    ? JSON.stringify({ action: 'yield_goal_options', landId: f.landId, cropName: f.cropName, cropVariety: f.cropVariety || null, cultivationMethod: f.cultivationMethod, cropCycle: f.cropCycle || null,
      isReadyMadePlant: f.isReadyMadePlant, sowingDate: day(f.sowingDate), transplantDate: day(f.transplantDate), irrigationType: f.irrigationType })
    : null;
  useEffect(() => {
    let alive = true;
    setGoals([]);
    if (!body) return;
    void (async () => {
      try {
        const { data, error } = await supabase.functions.invoke('ai-smart-schedule', { body: JSON.parse(body), headers: { 'x-session-token': getSessionToken() || '' } });
        if (alive && !error && data?.success) setGoals((data.goals || []) as YieldGoalOption[]);
      } catch { /* the schedule is made with the season's dose */ }
    })();
    return () => { alive = false; };
  }, [body]);
  return goals;
}
