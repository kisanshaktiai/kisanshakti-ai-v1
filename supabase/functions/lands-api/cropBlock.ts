// Crop blocks: parts of one plot that carry different crops at the same time (lands.parent_land_id).
//   GET  /lands-api?action=crop-block&land_id=<plot>  → how the plot's area is used and what is free
//   POST /lands-api?action=crop-block&land_id=<plot>  → body { area_acres } saves a new block of that area
//   PUT  /lands-api?action=crop-block&land_id=<block> → body { area_acres } corrects the area of a block with no crop now
// The plot keeps the boundary and so the satellite record. A block has its own area and its own crop
// schedule; place, soil and water are the plot's. The database (enforce_land_crop_block) is the
// authority for the area rule; this handler checks first only to give the farmer a clear answer.
// Identity comes from the verified guard; tenant_id and farmer_id are never read from the request body.
import type { GuardedContext } from '../_shared/tenantAccessGuard.ts';
import { corsHeaders } from '../_shared/cors.ts';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Land-unit conversions, the ones the lands table already holds (area_guntas, area_sqft beside area_acres).
const GUNTHA_PER_ACRE = 40;
const SQFT_PER_ACRE = 43560;
// Same rounding allowance as the database rule: it absorbs rounding only, it is not extra land.
const AREA_TOLERANCE_ACRES = 0.0005;
const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;

// What a block takes from its plot: where it is, its soil and its water. Never the boundary, never the crop.
const PLOT_COLUMNS_FOR_BLOCK = [
  'ownership_type', 'irrigation_source', 'village', 'taluka', 'district', 'state', 'state_id', 'district_id',
  'taluka_id', 'village_id', 'country', 'country_code', 'land_type', 'soil_type', 'water_source', 'irrigation_type',
  'elevation_meters', 'slope_percentage', 'soil_ph', 'organic_carbon_percent', 'nitrogen_kg_per_ha',
  'phosphorus_kg_per_ha', 'potassium_kg_per_ha', 'last_soil_test_date', 'soil_tested', 'soil_data_source',
  'soil_confidence_level', 'location_context', 'location_coords', 'center_point_old', 'center_lat', 'center_lon',
] as const;

export interface PlotUse {
  plot_area_acres: number;
  /** the plot itself has an active whole-land crop schedule, so nothing is free */
  whole_land_crop: boolean;
  used_acres: number;
  free_acres: number;
}

/** Area of a plot already given to blocks and what is left for a new one. */
export function plotUse(plotAreaAcres: number, blockAreasAcres: number[], wholeLandCrop: boolean): PlotUse {
  const used = round(blockAreasAcres.reduce((sum, a) => sum + (Number.isFinite(a) && a > 0 ? a : 0), 0), 4);
  const free = wholeLandCrop ? 0 : Math.max(0, round(plotAreaAcres - used, 4));
  return { plot_area_acres: plotAreaAcres, whole_land_crop: wholeLandCrop, used_acres: used, free_acres: free };
}

/** The area asked for a new block, or why it cannot be saved. */
export function parseBlockArea(body: unknown, freeAcres: number): { area_acres: number } | { code: string } {
  const raw = (body && typeof body === 'object' ? (body as Record<string, unknown>).area_acres : undefined);
  const n = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return { code: 'BAD_AREA' };
  const area = round(n, 4);
  if (area <= 0) return { code: 'BAD_AREA' };
  if (area > freeAcres + AREA_TOLERANCE_ACRES) return { code: 'AREA_EXCEEDS_FREE' };
  // inside the rounding allowance the block takes exactly what is free, never more
  return { area_acres: area > freeAcres ? freeAcres : area };
}

/** What a block may grow to: its own area and the free area beside it. Nothing while a whole-land crop is on the plot. */
export function areaOpenToBlock(use: PlotUse, blockAreaAcres: number): number {
  return use.whole_land_crop ? 0 : round(use.free_acres + (Number.isFinite(blockAreaAcres) && blockAreaAcres > 0 ? blockAreaAcres : 0), 4);
}

/** A block is named after its plot and its number on that plot; no word of any language is added. */
export function blockName(plotName: string, blocksEverMade: number): string {
  return `${String(plotName ?? '').trim()} · ${blocksEverMade + 1}`;
}

export async function handleCropBlock(req: Request, guard: GuardedContext): Promise<Response> {
  const { supabase, farmerId, tenantId } = guard;
  const landId = new URL(req.url).searchParams.get('land_id') || '';
  if (!UUID_RE.test(landId)) return json({ code: 'BAD_LAND_ID' }, 400);
  if (!['GET', 'POST', 'PUT'].includes(req.method)) return json({ code: 'METHOD_NOT_ALLOWED' }, 405);

  // PUT names the block; everything below reads its plot, as for the other two.
  let plotId = landId;
  if (req.method === 'PUT') {
    const blockRes = await supabase.from('lands').select('id, parent_land_id')
      .eq('id', landId).eq('farmer_id', farmerId).eq('tenant_id', tenantId)
      .eq('is_active', true).is('deleted_at', null).maybeSingle();
    if (blockRes.error) return json({ code: 'CROP_BLOCK_READ_FAILED' }, 503);
    if (!blockRes.data) return json({ code: 'LAND_NOT_FOUND' }, 404);
    if (!blockRes.data.parent_land_id) return json({ code: 'LAND_IS_NOT_A_BLOCK' }, 409);
    plotId = String(blockRes.data.parent_land_id);
  }

  const plotRes = await supabase.from('lands').select('*')
    .eq('id', plotId).eq('farmer_id', farmerId).eq('tenant_id', tenantId)
    .eq('is_active', true).is('deleted_at', null).maybeSingle();
  if (plotRes.error) return json({ code: 'CROP_BLOCK_READ_FAILED' }, 503);
  const plot = plotRes.data as Record<string, unknown> | null;
  if (!plot) return json({ code: 'LAND_NOT_FOUND' }, 404);
  if (plot.parent_land_id) return json({ code: 'LAND_IS_A_BLOCK' }, 409);
  const plotArea = Number(plot.area_acres);
  if (!Number.isFinite(plotArea) || plotArea <= 0) return json({ code: 'PLOT_AREA_MISSING' }, 409);

  const readState = async () => {
    const blocksRes = await supabase.from('lands')
      .select('id, name, area_acres, area_guntas, area_basis, lifecycle_status')
      .eq('parent_land_id', plotId).eq('farmer_id', farmerId).eq('tenant_id', tenantId)
      .eq('is_active', true).is('deleted_at', null).order('created_at', { ascending: true });
    if (blocksRes.error) return null;
    const blocks = (blocksRes.data ?? []) as Array<Record<string, unknown>>;
    const ids = [plotId, ...blocks.map((b) => String(b.id))];
    const schedRes = await supabase.from('crop_schedules').select('land_id, crop_name')
      .eq('is_active', true).in('land_id', ids);
    if (schedRes.error) return null;
    const cropByLand = new Map<string, string | null>();
    for (const s of (schedRes.data ?? []) as Array<{ land_id: string; crop_name: string | null }>) {
      cropByLand.set(s.land_id, s.crop_name ?? null);
    }
    return {
      use: plotUse(plotArea, blocks.map((b) => Number(b.area_acres)), cropByLand.has(plotId)),
      blocks: blocks.map((b) => ({
        id: b.id, name: b.name, area_acres: Number(b.area_acres),
        area_guntas: b.area_guntas == null ? null : Number(b.area_guntas),
        area_basis: b.area_basis ?? null,
        has_crop: cropByLand.has(String(b.id)),
        crop_name: cropByLand.get(String(b.id)) ?? null,
      })),
    };
  };

  const before = await readState();
  if (!before) return json({ code: 'CROP_BLOCK_READ_FAILED' }, 503);
  const plotOut = { id: plotId, name: plot.name ?? null, area_acres: plotArea, area_guntas: plot.area_guntas ?? null };
  if (req.method === 'GET') return json({ plot: plotOut, ...before });

  if (before.use.whole_land_crop) return json({ code: 'PLOT_UNDER_WHOLE_CROP', plot: plotOut, ...before }, 409);

  if (req.method === 'PUT') {
    const block = before.blocks.find((b) => b.id === landId);
    if (!block) return json({ code: 'LAND_NOT_FOUND' }, 404);
    // The doses of a running schedule are made for the area it was built on, so that area stays as it is.
    if (block.has_crop) return json({ code: 'BLOCK_HAS_CROP', plot: plotOut, ...before }, 409);
    const asked = parseBlockArea(await req.json().catch(() => null), areaOpenToBlock(before.use, block.area_acres));
    if ('code' in asked) return json({ code: asked.code, plot: plotOut, ...before }, asked.code === 'BAD_AREA' ? 400 : 409);
    const changed = await supabase.from('lands').update({
      area_acres: asked.area_acres,
      area_guntas: round(asked.area_acres * GUNTHA_PER_ACRE, 2),
      area_sqft: round(asked.area_acres * SQFT_PER_ACRE, 0),
      area_basis: 'share_entered',
    }).eq('id', landId).eq('farmer_id', farmerId).eq('tenant_id', tenantId).select('*').single();
    if (changed.error || !changed.data) {
      const message = String(changed.error?.message ?? '');
      if (message.includes('CROP_BLOCK_AREA_EXCEEDS_PLOT')) return json({ code: 'AREA_EXCEEDS_FREE', plot: plotOut, ...before }, 409);
      if (message.includes('CROP_BLOCK_PLOT_UNDER_WHOLE_CROP')) return json({ code: 'PLOT_UNDER_WHOLE_CROP', plot: plotOut, ...before }, 409);
      console.error('[crop-block] area change failed:', message);
      return json({ code: 'CROP_BLOCK_SAVE_FAILED' }, 503);
    }
    return json({ data: changed.data, plot: plotOut, ...((await readState()) ?? before) });
  }

  const parsed = parseBlockArea(await req.json().catch(() => null), before.use.free_acres);
  if ('code' in parsed) return json({ code: parsed.code, plot: plotOut, ...before }, parsed.code === 'BAD_AREA' ? 400 : 409);

  // numbered over every block the plot ever had, so a removed block's name is not given again
  const everRes = await supabase.from('lands').select('id', { count: 'exact', head: true }).eq('parent_land_id', plotId);
  if (everRes.error) return json({ code: 'CROP_BLOCK_READ_FAILED' }, 503);

  const row: Record<string, unknown> = {
    tenant_id: tenantId, farmer_id: farmerId, parent_land_id: plotId, area_basis: 'share_entered',
    name: blockName(String(plot.name ?? ''), everRes.count ?? 0),
    area_acres: parsed.area_acres,
    area_guntas: round(parsed.area_acres * GUNTHA_PER_ACRE, 2),
    area_sqft: round(parsed.area_acres * SQFT_PER_ACRE, 0),
    is_active: true,
  };
  for (const column of PLOT_COLUMNS_FOR_BLOCK) {
    if (plot[column] !== null && plot[column] !== undefined) row[column] = plot[column];
  }

  const saved = await supabase.from('lands').insert(row).select('*').single();
  if (saved.error || !saved.data) {
    const message = String(saved.error?.message ?? '');
    if (message.includes('CROP_BLOCK_AREA_EXCEEDS_PLOT')) return json({ code: 'AREA_EXCEEDS_FREE', plot: plotOut, ...before }, 409);
    if (message.includes('CROP_BLOCK_PLOT_UNDER_WHOLE_CROP')) return json({ code: 'PLOT_UNDER_WHOLE_CROP', plot: plotOut, ...before }, 409);
    console.error('[crop-block] save failed:', message);
    return json({ code: 'CROP_BLOCK_SAVE_FAILED' }, 503);
  }
  const block = saved.data as Record<string, unknown>;

  // The plot's latest soil record is the block's soil record: same ground, and the water account and the
  // schedule read soil by land. Copied as it is; a failure leaves the block on the plot's soil type only.
  let soilCopied = false;
  try {
    const soil = await supabase.from('soil_health').select('*').eq('land_id', plotId)
      .order('test_date', { ascending: false }).limit(1).maybeSingle();
    if (soil.data) {
      const copy: Record<string, unknown> = { ...(soil.data as Record<string, unknown>), land_id: block.id };
      delete copy.id; delete copy.created_at; delete copy.updated_at;
      const ins = await supabase.from('soil_health').insert(copy);
      if (ins.error) console.warn('[crop-block] soil record not copied:', ins.error.message);
      else soilCopied = true;
    }
  } catch (err) {
    console.warn('[crop-block] soil record not copied:', err);
  }

  const after = await readState();
  return json({ data: block, soil_copied: soilCopied, plot: plotOut, ...(after ?? before) }, 201);
}
