import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/authStore';
import { landsApi } from '@/services/landsApi';
import type { IrrigationSetupPatch, IrrigationSetupState } from '@/lib/irrigationSetupForm';

/**
 * The farmer's irrigation equipment for one land, read and saved through
 * lands-api. The save returns the same shape as the read, so the card shows
 * the new litres an hour without a second request.
 */
export function useLandIrrigationSetup(landId: string) {
  const session = useAuthStore((s) => s.session);
  const queryClient = useQueryClient();
  const queryKey = ['land-irrigation-setup', landId, session?.farmerId, session?.tenantId] as const;
  const query = useQuery<IrrigationSetupState>({
    queryKey,
    enabled: !!landId && !!session?.farmerId && !!session?.tenantId,
    queryFn: () => landsApi.irrigationSetup(landId),
    retry: 1, staleTime: 60_000,
  });
  const save = useMutation<IrrigationSetupState, Error, IrrigationSetupPatch>({
    mutationFn: (patch) => landsApi.irrigationSetup(landId, patch),
    onSuccess: (state) => queryClient.setQueryData(queryKey, state),
  });
  return { query, save };
}
