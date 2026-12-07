/** Analytics reads only the verified-session lands API, never private browser tables. */
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/authStore';
import { landsApi } from '@/services/landsApi';
import { computeLandAnalytics, aggregateFarm, activeScheduleEconomics, type LandAnalytics, type FarmAggregate } from '@/lib/analytics/reportEngine';
import type { AnalyticsPayload } from '@/lib/analytics/analyticsContract';

export type DateRange = '7d' | '30d' | 'season' | '1y';
export interface AnalyticsData extends AnalyticsPayload {
  perLand: LandAnalytics[]; aggregate: FarmAggregate; computedAt: string | null;
}
export function useAnalyticsData(range: DateRange = '30d') {
  const { session } = useAuthStore();
  return useQuery<AnalyticsData>({
    queryKey: ['analytics-data', 'verified-v2', session?.farmerId, session?.tenantId, range],
    enabled: !!session?.farmerId && !!session?.tenantId,
    staleTime: 60_000,
    queryFn: async () => {
      const payload = await landsApi.analytics(range);
      const perLand = payload.lands.map(land => computeLandAnalytics(land, {
        economics: activeScheduleEconomics(land, payload.economics),
        farmState: payload.farmState.find(r => r.land_id === land.id) ?? null,
        weather: payload.weather.find(r => r.land_id === land.id) ?? null,
        ndvi: payload.ndvi.filter(n => n.land_id === land.id && n.ndvi_value != null)
          .map(n => ({ date: n.acquisition_date, value: Number(n.ndvi_value), fresh: n.is_fresh === true })),
        tasks: payload.tasks.filter(t => t.schedule_id === land.active_schedule_id),
        decisions: payload.decisions.filter(d => d.land_id === land.id),
        soil: payload.soil.find(s => s.land_id === land.id) ?? null,
      }));
      const computedAt = perLand.map(a => a.economics?.computed_at).filter((d): d is string => !!d).sort().pop() ?? null;
      return { ...payload, perLand, aggregate: aggregateFarm(perLand), computedAt };
    },
  });
}
