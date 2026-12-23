// The farmer's own irrigation equipment for one land (public.land_irrigation_setup).
//   GET /lands-api?action=irrigation-setup&land_id=…  → the saved row and what the system delivers an hour
//   PUT /lands-api?action=irrigation-setup&land_id=…  → save the fields sent; a field sent as null is cleared
// Identity comes from the verified guard; tenant_id and farmer_id are never read from the request body.
import type { GuardedContext } from '../_shared/tenantAccessGuard.ts';
import { corsHeaders } from '../_shared/cors.ts';
import { systemOutput, type IrrigationSetup } from '../_shared/irrigation-system-output.ts';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
});

// Equipment columns the farmer may write. Numbers must be finite and inside the column's own check.
const NUMERIC_FIELDS = [
  'emitter_discharge_lph', 'emitter_spacing_m', 'lateral_spacing_m', 'emitter_count', 'lateral_total_length_m',
  'pipe_discharge_lph_per_m', 'section_count', 'measured_discharge_lph', 'measured_fill_volume_l',
  'measured_fill_seconds', 'pump_rated_discharge_lps', 'pump_rated_head_m', 'pump_power_hp', 'water_depth_m',
  'delivery_pipe_length_m', 'delivery_pipe_diameter_mm', 'power_hours_per_day',
] as const;
const WHOLE_NUMBER_FIELDS = new Set<string>(['emitter_count', 'section_count']);
const ZERO_ALLOWED_FIELDS = new Set<string>(['water_depth_m', 'delivery_pipe_length_m']);
const SELECT_COLUMNS = ['land_id', 'irrigation_method', ...NUMERIC_FIELDS, 'updated_at'].join(',');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Validate the request body into a patch of known columns; returns the name of the first bad field instead. */
export function parseSetupPatch(body: unknown): { patch: Record<string, number | string | null> } | { badField: string } {
  const src = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const patch: Record<string, number | string | null> = {};
  for (const field of NUMERIC_FIELDS) {
    if (!(field in src)) continue;
    const raw = src[field];
    if (raw === null || raw === '') { patch[field] = null; continue; }
    const n = typeof raw === 'string' ? Number(raw) : raw;
    if (typeof n !== 'number' || !Number.isFinite(n)) return { badField: field };
    if (n < 0 || (n === 0 && !ZERO_ALLOWED_FIELDS.has(field))) return { badField: field };
    if (WHOLE_NUMBER_FIELDS.has(field) && !Number.isInteger(n)) return { badField: field };
    if (field === 'power_hours_per_day' && n > 24) return { badField: field };
    patch[field] = n;
  }
  if ('irrigation_method' in src) {
    const method = src.irrigation_method;
    if (method === null || method === '') patch.irrigation_method = null;
    else if (typeof method === 'string' && method.length <= 50) patch.irrigation_method = method.trim().toLowerCase();
    else return { badField: 'irrigation_method' };
  }
  return { patch };
}

export async function handleIrrigationSetup(req: Request, guard: GuardedContext): Promise<Response> {
  const { supabase, farmerId, tenantId } = guard;
  const landId = new URL(req.url).searchParams.get('land_id') || '';
  if (!UUID_RE.test(landId)) return json({ code: 'BAD_LAND_ID' }, 400);
  if (!['GET', 'PUT'].includes(req.method)) return json({ code: 'METHOD_NOT_ALLOWED' }, 405);

  const owned = await supabase.from('lands').select('id,area_acres,irrigation_type')
    .eq('id', landId).eq('farmer_id', farmerId).eq('tenant_id', tenantId).maybeSingle();
  if (owned.error) return json({ code: 'IRRIGATION_SETUP_READ_FAILED' }, 503);
  if (!owned.data) return json({ code: 'LAND_NOT_FOUND' }, 404);
  const areaAcres = Number(owned.data.area_acres);
  const area = Number.isFinite(areaAcres) && areaAcres > 0 ? areaAcres : null;

  if (req.method === 'PUT') {
    const parsed = parseSetupPatch(await req.json().catch(() => null));
    if ('badField' in parsed) return json({ code: 'BAD_FIELD', field: parsed.badField }, 400);
    // The method on a new row follows the land's own irrigation type unless the farmer sent one.
    const method = 'irrigation_method' in parsed.patch ? parsed.patch.irrigation_method : undefined;
    const existing = await supabase.from('land_irrigation_setup').select('id').eq('land_id', landId).maybeSingle();
    if (existing.error) return json({ code: 'IRRIGATION_SETUP_READ_FAILED' }, 503);
    const write = existing.data
      ? await supabase.from('land_irrigation_setup').update(parsed.patch).eq('land_id', landId)
        .eq('farmer_id', farmerId).eq('tenant_id', tenantId)
      : await supabase.from('land_irrigation_setup').insert({
        ...parsed.patch, land_id: landId, tenant_id: tenantId, farmer_id: farmerId,
        irrigation_method: method !== undefined ? method : (owned.data.irrigation_type ? String(owned.data.irrigation_type).trim().toLowerCase() : null),
      });
    if (write.error) return json({ code: 'IRRIGATION_SETUP_SAVE_FAILED' }, write.error.code === '23514' ? 400 : 503);
  }

  const saved = await supabase.from('land_irrigation_setup').select(SELECT_COLUMNS)
    .eq('land_id', landId).eq('farmer_id', farmerId).eq('tenant_id', tenantId).maybeSingle();
  if (saved.error) return json({ code: 'IRRIGATION_SETUP_READ_FAILED' }, 503);
  const setup = (saved.data ?? null) as unknown as (IrrigationSetup & Record<string, unknown>) | null;
  return json({
    land: { id: landId, area_acres: area, irrigation_type: owned.data.irrigation_type ?? null },
    setup,
    output: systemOutput(setup, area),
  });
}
