// CHANGE LOG
// 2026-12-07 06:43 UTC — Serve independent analytics sections through verified ownership; no browser table reads.
// 2026-12-31 16:30 UTC — A line the farmer took out of his account (voided_at) is not counted.
import type { GuardedContext } from '../_shared/tenantAccessGuard.ts';
import { corsHeaders } from '../_shared/cors.ts';
import { retryDatabaseRead } from '../_shared/readResilience.ts';

/** Caller identity comes only from the enclosing guard, never URL/body IDs. */
export async function handleAnalytics(req: Request, ctx: GuardedContext): Promise<Response> {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
  if (req.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
  const range = new URL(req.url).searchParams.get('range') ?? '30d';
  if (!['7d', '30d', 'season', '1y'].includes(range)) return json({ error: 'Invalid range' }, 400);
  const { supabase: db, farmerId, tenantId } = ctx;
  const unavailable: string[] = [];
  // Complete reads, with a stable unique ordering and short pages below PostgREST's cap.
  const all = async (build: () => { range: (from: number, to: number) => PromiseLike<{ data: any[] | null; error: unknown }> }): Promise<any[]> => {
    const rows: any[] = [];
    for (let offset = 0; ; offset += 500) {
      const result = await retryDatabaseRead(() => build().range(offset, offset + 499));
      if (result.error) throw result.error;
      const page = result.data ?? [];
      rows.push(...page);
      if (page.length < 500) return rows;
    }
  };
  const owned = (table: string, columns: string) => db.from(table).select(columns)
    .eq('farmer_id', farmerId).eq('tenant_id', tenantId);
  let lands: any[];
  try {
    lands = await all(() => owned('lands', 'id,name,area_acres,current_crop_id').eq('is_active', true).is('deleted_at', null).order('id'));
  } catch { return json({ error: 'Analytics unavailable', code: 'server_unavailable' }, 503); }
  const landIds = new Set(lands.map(l => l.id));
  const section = async (key: string, read: () => Promise<any[]>) => {
    try { return await read(); }
    catch (error) {
      unavailable.push(key);
      console.warn('[lands-api analytics]', key, (error as { code?: string }).code ?? 'read_failed');
      return [];
    }
  };
  const schedules = await section('schedules', () => all(() => owned('crop_schedules', 'id,land_id,crop_id,crop_name,sowing_date,actual_harvest_date,actual_yield_quintals,is_active,created_at').order('id')));
  const ownedSchedules = schedules.filter(s => landIds.has(s.land_id));
  for (const land of lands) {
    const active = ownedSchedules.filter(s => s.land_id === land.id && s.is_active)
      .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '') || b.id.localeCompare(a.id))[0];
    land.active_schedule_id = active?.id ?? null;
    land.current_crop = active?.crop_name ?? null;
    land.current_crop_id = active?.crop_id ?? null;
  }
  const scheduleIds = new Set(lands.map(l => l.active_schedule_id).filter(Boolean));
  const today = new Date().toISOString().slice(0, 10);
  const starts = ownedSchedules.filter(s => s.is_active && s.sowing_date).map(s => s.sowing_date).sort();
  const since = range === 'season' ? starts[0] ?? today
    : new Date(Date.now() - ({ '7d': 7, '30d': 30, '1y': 365 }[range] ?? 30) * 86400000).toISOString().slice(0, 10);
  const latest = async (table: string, cols: string, date: string) => {
    const rows: any[] = [];
    // Bound concurrency across parcels; one parcel's history cannot crowd out another.
    for (let i = 0; i < lands.length; i += 3) {
      const batch = await Promise.all(lands.slice(i, i + 3).map(async land => {
        const result = await retryDatabaseRead(() => db.from(table).select(cols)
          .eq('land_id', land.id).eq('tenant_id', tenantId).order(date, { ascending: false, nullsFirst: false }).limit(1));
        if (result.error) throw result.error;
        return result.data ?? [];
      }));
      rows.push(...batch.flat());
    }
    return rows;
  };
  const [economics, farmState, weather, ndvi, tasks, decisions, soil, transactions] = await Promise.all([
    section('economics', () => all(() => owned('v_land_economics', '*').order('land_id'))),
    section('farmState', () => latest('land_farm_state', 'land_id,state_date,crop_code,stage_code,growth_stage,das,canopy,gaps', 'state_date')),
    section('weather', () => latest('land_weather_state', 'land_id,metric_date,total_rainfall_mm,etc_mm,root_depletion_mm,water_balance_status', 'metric_date')),
    section('ndvi', async () => {
      const rows: any[] = [];
      for (const land of lands) {
        rows.push(...await all(() => db.from('v_ndvi_decision_grade').select('land_id,acquisition_date,ndvi_value,is_fresh')
          .eq('tenant_id', tenantId).eq('land_id', land.id).gte('acquisition_date', range === 'season' ? ownedSchedules.find(s => s.id === land.active_schedule_id)?.sowing_date ?? today : since).lte('acquisition_date', today)
          .order('acquisition_date').order('scene_id')));
      }
      return rows;
    }),
    section('tasks', async () => {
      const rows: any[] = [];
      for (const id of scheduleIds) rows.push(...await all(() => owned('schedule_tasks', 'id,schedule_id,status,task_date,completed_at,task_type,estimated_cost').eq('schedule_id', id).order('id')));
      return rows;
    }),
    section('decisions', () => all(() => owned('farm_decision', 'land_id,decision_key,category,status,created_at').in('status', ['DUE', 'WATCH', 'INFO', 'BLOCKED']).order('id'))),
    section('soil', () => latest('soil_health', 'land_id,test_date,source,ph_level,nitrogen_kg_per_ha,phosphorus_kg_per_ha,potassium_kg_per_ha,organic_carbon', 'test_date')),
    // '*' because voided_at exists only after migration 20261231160000; only the listed fields leave the server.
    section('transactions', async () => (await all(() => owned('financial_transactions', '*').gte('transaction_date', since).lte('transaction_date', today).order('id')))
      .filter(r => !r.voided_at)
      .map(({ id, land_id, schedule_id, amount, currency, transaction_type, category, transaction_date, entry_source }) =>
        ({ id, land_id, schedule_id, amount, currency, transaction_type, category, transaction_date, entry_source }))),
  ]);
  const forLands = (rows: any[]) => rows.filter(r => landIds.has(r.land_id));
  return json({ lands, schedules: ownedSchedules, economics: forLands(economics), farmState, weather, ndvi,
    tasks, decisions: forLands(decisions), soil, transactions: transactions.filter(r => r.land_id == null || landIds.has(r.land_id)),
    unavailable, since, until: today });
}
