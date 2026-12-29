import { useQuery } from '@tanstack/react-query';
import { farmerAuthService } from '@/services/farmerAuthService';
import { useAuthStore } from '@/stores/authStore';

/** Plans, usage and payments of the signed-in farmer, from the verified session. */
export function useSubscriptionOverview() {
  const { user } = useAuthStore();
  return useQuery({
    queryKey: ['subscription-overview', user?.id, user?.tenantId],
    enabled: !!user?.id && !!user?.tenantId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 1,
    queryFn: () => farmerAuthService.getSubscriptionOverview(),
  });
}
