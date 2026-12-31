import { describe, expect, it } from 'vitest';
import { handleAnalytics } from '../../supabase/functions/lands-api/analytics';
import type { GuardedContext } from '../../supabase/functions/_shared/tenantAccessGuard';

function context(failTable?: string, paged = false, ledger: Record<string, unknown>[] = [{ id: 'foreign', land_id: 'other-land' }]) {
  const calls: { table: string; filters: [string, unknown][] }[] = [];
  const db = { from(table: string) {
    const call = { table, filters: [] as [string, unknown][] }; calls.push(call);
    const result = () => ({ data: table === 'lands' ? [{ id: 'owned-land', name: 'Owned', area_acres: 1 }]
      : table === 'crop_schedules' ? [{ id: 'active', land_id: 'owned-land', is_active: true, crop_id: 'crop-id', crop_name: 'Crop', created_at: '2026-12-01', sowing_date: '2026-12-01' }]
      : table === 'financial_transactions' ? ledger : [], error: table === failTable ? { code: '42501' } : null });
    const q = { select() { return q; }, eq(k: string, v: unknown) { call.filters.push([k, v]); return q; }, is() { return q; }, in() { return q; }, order() { return q; }, gte() { return q; }, lte() { return q; }, limit() { return Promise.resolve(result()); }, range(from: number) { return Promise.resolve(paged && table === 'financial_transactions' ? { data: from === 0 ? Array.from({ length: 500 }, (_, i) => ({ id: `t${i}`, land_id: 'owned-land' })) : [{ id: 'last', land_id: 'owned-land' }], error: null } : result()); } };
    return q;
  } };
  return { ctx: { supabase: db, farmerId: 'verified-farmer', tenantId: 'verified-tenant' } as unknown as GuardedContext, calls };
}
describe('analytics verified ownership', () => {
  it('ignores spoofed identity/land parameters and scopes every source', async () => {
    const { ctx, calls } = context();
    const res = await handleAnalytics(new Request('https://app/lands-api?action=analytics&farmer_id=attacker&land_id=other-land'), ctx);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.transactions).toEqual([]);
    expect(body.lands[0]).toMatchObject({ active_schedule_id: 'active', current_crop_id: 'crop-id' });
    for (const call of calls) {
      expect(call.filters).toContainEqual(['tenant_id', 'verified-tenant']);
      if (['land_farm_state', 'land_weather_state', 'soil_health', 'v_ndvi_decision_grade'].includes(call.table)) {
        expect(call.filters).toContainEqual(['land_id', 'owned-land']);
      } else expect(call.filters).toContainEqual(['farmer_id', 'verified-farmer']);
    }
  });
  it('keeps other sections usable after one source failure', async () => {
    const { ctx } = context('soil_health');
    const body = await (await handleAnalytics(new Request('https://app/lands-api?action=analytics'), ctx)).json();
    expect(body.unavailable).toEqual(['soil']);
    expect(body.lands).toHaveLength(1);
    expect(body.soil).toEqual([]);
  });
  it('does not turn an ownership read failure into no lands', async () => {
    const { ctx } = context('lands');
    expect((await handleAnalytics(new Request('https://app/lands-api?action=analytics'), ctx)).status).toBe(503);
  });
  it('reads beyond one page without dropping the final financial record', async () => {
    const { ctx } = context(undefined, true);
    const body = await (await handleAnalytics(new Request('https://app/lands-api?action=analytics'), ctx)).json();
    expect(body.transactions).toHaveLength(501);
    expect(body.transactions[500].id).toBe('last');
  });
  it('does not count a line the farmer took out of his account, and sends no extra fields', async () => {
    const { ctx } = context(undefined, false, [
      { id: 'kept', land_id: 'owned-land', amount: 100, description: 'private note' },
      { id: 'out', land_id: 'owned-land', amount: 50, voided_at: '2026-12-31T00:00:00Z' },
    ]);
    const body = await (await handleAnalytics(new Request('https://app/lands-api?action=analytics'), ctx)).json();
    expect(body.transactions).toEqual([{ id: 'kept', land_id: 'owned-land', amount: 100 }]);
  });
  it('rejects invalid reporting periods', async () => {
    const { ctx, calls } = context();
    expect((await handleAnalytics(new Request('https://app/lands-api?action=analytics&range=invalid'), ctx)).status).toBe(400);
    expect(calls).toEqual([]);
  });
});
