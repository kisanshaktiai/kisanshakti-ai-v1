import { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/authStore';
import { useTodayTasks } from '@/living/useTodayTasks';
import { useCropCultivationMethods } from '@/hooks/useCropCultivationMethods';
import { farmServicesService } from '@/services/farmServicesService';
import { nextServiceTask, readLandPlan, saveLandPlan, type LandPlan, type PlanChoice, type ServiceTask, type TaskServiceRow } from '@/lib/landPlan';
import { dayValue } from '@/lib/farmServicesText';

/** The parts of a land these screens read. */
export interface NeedLand {
  id: string;
  name?: string | null;
  area_acres?: number | null;
  current_crop_id?: string | null;
  previous_crop_id?: string | null;
  last_harvest_date?: string | null;
}

export interface LandNeed {
  isLoading: boolean;
  /** The land's schedule could not be read, so nothing may be said about it. */
  isError: boolean;
  /** A crop schedule is running on the land. */
  hasCrop: boolean;
  /** The next work of the standing crop that a service can help with. */
  task: ServiceTask | null;
  taskServices: TaskServiceRow[];
  /** What the farmer answered about this land; null when he has not. */
  plan: LandPlan | null;
  choose: (choice: PlanChoice | null) => void;
  setPlantOn: (day: string | null) => void;
  toggleDone: (stepKey: string) => void;
}

/**
 * What one land needs now: the next task of its crop schedule while a crop
 * stands, or the farmer's own answer about what comes after the harvest. Reads
 * the same cached tasks as the home and day pages, so opening the services
 * page asks the server for nothing new about the land.
 */
export function useLandNeed(land: NeedLand | null): LandNeed {
  const farmerId = useAuthStore((s) => s.user?.id) ?? '';
  const { allTasks, schedule, hasSchedule, isLoading, isError } = useTodayTasks(land?.id);
  const map = useQuery({
    queryKey: ['task-type-services'],
    queryFn: () => farmServicesService.taskServices(),
    staleTime: 24 * 60 * 60 * 1000,
  });
  // Counts the writes of this screen, so the answer is read again from the phone.
  const [writes, setWrites] = useState(0);
  const today = dayValue(0);
  const scheduleId = schedule?.id ?? null;
  const landId = land?.id ?? '';

  const plan = useMemo(
    () => (landId && !isLoading ? readLandPlan(farmerId, landId, scheduleId, today) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- "writes" is the signal that the phone holds a new answer
    [farmerId, landId, scheduleId, today, isLoading, writes],
  );
  const write = useCallback((next: LandPlan | null) => {
    if (!landId) return;
    saveLandPlan(farmerId, landId, next);
    setWrites((n) => n + 1);
  }, [farmerId, landId]);

  const taskServices = useMemo(() => map.data ?? [], [map.data]);
  const task = useMemo(
    () => (hasSchedule ? nextServiceTask(allTasks, taskServices, today) : null),
    [hasSchedule, allTasks, taskServices, today],
  );

  return {
    isLoading, isError, hasCrop: hasSchedule, task, taskServices, plan,
    choose: (choice) => write(choice ? { choice, scheduleId, plantOn: null, done: [], savedOn: today } : null),
    setPlantOn: (day) => { if (plan) write({ ...plan, plantOn: day }); },
    toggleDone: (key) => {
      if (plan) write({ ...plan, done: plan.done.includes(key) ? plan.done.filter((k) => k !== key) : [...plan.done, key] });
    },
  };
}

/** Whether the crop that stood or stands on the land can grow again from its stubble, as the crop tables say. */
export function useCropRegrows(land: NeedLand | null, hasCrop: boolean): boolean {
  const cropId = (hasCrop ? land?.current_crop_id : land?.previous_crop_id) ?? null;
  const { choices } = useCropCultivationMethods(cropId);
  return choices.some((c) => c.clockReference === 'ratoon_initiation');
}
