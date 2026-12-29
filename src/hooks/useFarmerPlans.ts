import { useEffect, useMemo } from 'react';
import { useSubscriptionOverview } from '@/hooks/useSubscriptionOverview';
import { useAuthStore } from '@/stores/authStore';

export interface FarmerPlanRow {
  id: string;
  name: string;
  plan_type: string;
  plan_category: string;
  price_monthly: number;
  price_quarterly: number | null;
  price_annually: number | null;
  features: Record<string, boolean>;
  limits: Record<string, number | string>;
  sort_order: number | null;
  is_active: boolean;
  is_public: boolean | null;
  tenant_id: string | null;
}

const LS_KEY = 'farmer_plans_cache_v1';

function readLocal(tenantId: string): FarmerPlanRow[] | null {
  try {
    const raw = localStorage.getItem(`${LS_KEY}:${tenantId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed as FarmerPlanRow[];
  } catch {
    return null;
  }
}

function writeLocal(tenantId: string, plans: FarmerPlanRow[]) {
  try {
    localStorage.setItem(`${LS_KEY}:${tenantId}`, JSON.stringify(plans));
  } catch {
    /* quota or private mode — non-fatal */
  }
}

/**
 * Farmer-tier subscription plans only (Kisan / Shakti / AI PRO).
 * - Read through the verified session (`get_farmer_subscription_plans` on the server).
 * - localStorage fallback for cold-start / offline.
 * - Defensive client-side filter strips any non-farmer rows.
 */
export function useFarmerPlans() {
  const { user } = useAuthStore();
  const tenantId = user?.tenantId ?? '';
  const overview = useSubscriptionOverview();

  const fetched = overview.data?.plans;
  const fresh = useMemo(
    () => (fetched ? (fetched as FarmerPlanRow[]).filter((p) => p.plan_category === 'farmer') : null),
    [fetched],
  );

  useEffect(() => {
    if (tenantId && fresh) writeLocal(tenantId, fresh);
  }, [tenantId, fresh]);

  const data = fresh ?? (tenantId ? readLocal(tenantId) : null) ?? undefined;
  return { data, isLoading: !data && overview.isLoading };
}
