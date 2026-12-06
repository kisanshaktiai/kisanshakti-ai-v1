export interface LandCropSchedule {
  id: string;
  land_id: string;
  is_active: boolean | null;
  crop_name: string;
  crop_id?: string | null;
  created_at?: string | null;
}

/** Presence comes from executable schedules, never retained land crop text. */
export function indexActiveLandCrops(schedules: readonly LandCropSchedule[]) {
  const byLand = new Map<string, LandCropSchedule>();
  for (const schedule of schedules) {
    if (schedule.is_active !== true) continue;
    const previous = byLand.get(schedule.land_id);
    if (!previous || (schedule.created_at ?? '') > (previous.created_at ?? '')) {
      byLand.set(schedule.land_id, schedule);
    }
  }
  return byLand;
}

export function matchesLandCropFilter(
  landId: string,
  filter: string,
  activeCrops: ReadonlyMap<string, LandCropSchedule>,
) {
  if (filter === 'withCrop') return activeCrops.has(landId);
  if (filter === 'noCrop') return !activeCrops.has(landId);
  return true;
}