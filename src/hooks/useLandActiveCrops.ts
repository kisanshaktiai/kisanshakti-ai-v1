import { useQuery } from '@tanstack/react-query';
import { useAuthReady } from '@/hooks/useAuthReady';
import { localDB } from '@/services/localDB';
import { schedulesApi } from '@/services/schedulesApi';
import { indexActiveLandCrops, type LandCropSchedule } from '@/lib/landActiveCrops';

/** One latest active row per owned land avoids the global schedule-list row cap. */
export function useLandActiveCrops(landIds: string[]) {
  const { user, isReady } = useAuthReady();
  const query = useQuery({
    queryKey: ['schedules', 'land-crop-presence', user?.tenantId, user?.id, [...landIds].sort()],
    enabled: isReady && landIds.length > 0,
    queryFn: async () => {
      if (!user?.id || !user.tenantId) throw new Error('Session required');
      if (!navigator.onLine) {
        const saved = await localDB.getAllSchedules(user.id);
        return indexActiveLandCrops(saved.filter(schedule =>
          schedule.tenant_id === user.tenantId && landIds.includes(schedule.land_id),
        ));
      }
      const schedules: LandCropSchedule[] = [];
      // Bound concurrency and payload size; ownership is checked by schedules-api.
      for (let offset = 0; offset < landIds.length; offset += 4) {
        const batch = await Promise.all(landIds.slice(offset, offset + 4).map(async landId => {
          const rows = await schedulesApi.fetchSchedules(landId, { limit: 1 });
          return rows.filter(row => row.land_id === landId &&
            row.farmer_id === user.id && row.tenant_id === user.tenantId);
        }));
        schedules.push(...batch.flat());
      }
      return indexActiveLandCrops(schedules);
    },
    staleTime: 0,
    refetchOnReconnect: true,
    retry: 1,
  });
  return {
    activeCrops: query.data ?? new Map<string, LandCropSchedule>(),
    isLoading: landIds.length > 0 && query.isPending,
    isError: query.isError,
    refetch: query.refetch,
  };
}