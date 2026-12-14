// Crops grown near a new land, for the "crops grown in your area" chips on the add-land form.
//
// Interim evidence until district crop-area statistics (DES APY) are loaded: the crops on this
// tenant's own lands whose map point lies within about 25 km, from each land's current crop and
// every crop schedule made for it. The land's point is used, not its stored district or taluka
// text, because older lands carry wrong or empty administrative names. Ranked by how many
// lands grow the crop, then by how close the nearest of those lands is. Nothing near -> empty
// list, and the form shows no suggestion (never a national list).

const BOX_DEG = 0.23; // about 25 km of latitude
const MAX_KM = 25;
const CROP_COLUMNS = 'id, value, label, label_local, season, duration_days, label_hi, label_mr, label_pa, label_ta, label_te, label_bn, label_gu, label_kn, label_ml, label_or, label_as, label_ur, label_sa';

function km(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

// deno-lint-ignore no-explicit-any
export async function nearbyCrops(supabase: any, tenantId: string, lat: number, lng: number, limit = 6): Promise<any[]> {
  const { data: lands, error } = await supabase
    .from('lands')
    .select('id, current_crop_id, center_lat, center_lon')
    .eq('tenant_id', tenantId)
    .is('deleted_at', null)
    .gte('center_lat', lat - BOX_DEG).lte('center_lat', lat + BOX_DEG)
    .gte('center_lon', lng - BOX_DEG).lte('center_lon', lng + BOX_DEG)
    .limit(2000);
  if (error || !lands?.length) return [];

  const near = new Map<string, number>(); // land id -> km
  for (const l of lands as Array<{ id: string; center_lat: number | string; center_lon: number | string }>) {
    const d = km(lat, lng, Number(l.center_lat), Number(l.center_lon));
    if (d <= MAX_KM) near.set(l.id, d);
  }
  if (!near.size) return [];

  // crop id -> lands growing it
  const grown = new Map<string, Set<string>>();
  const add = (cropId: string | null, landId: string) => {
    if (!cropId) return;
    if (!grown.has(cropId)) grown.set(cropId, new Set());
    grown.get(cropId)!.add(landId);
  };
  for (const l of lands as Array<{ id: string; current_crop_id: string | null }>) if (near.has(l.id)) add(l.current_crop_id, l.id);

  const { data: schedules } = await supabase
    .from('crop_schedules')
    .select('land_id, crop_id')
    .in('land_id', [...near.keys()])
    .not('crop_id', 'is', null)
    .limit(5000);
  for (const s of (schedules ?? []) as Array<{ land_id: string; crop_id: string }>) add(s.crop_id, s.land_id);
  if (!grown.size) return [];

  const ranked = [...grown.entries()]
    .map(([cropId, ids]) => ({ cropId, lands: ids.size, nearestKm: Math.min(...[...ids].map((id) => near.get(id) ?? MAX_KM)) }))
    .sort((a, b) => b.lands - a.lands || a.nearestKm - b.nearestKm)
    .slice(0, limit);

  const { data: crops } = await supabase.from('crops').select(CROP_COLUMNS).in('id', ranked.map((r) => r.cropId)).eq('is_active', true);
  const byId = new Map((crops ?? []).map((c: { id: string }) => [c.id, c]));
  return ranked
    .filter((r) => byId.has(r.cropId))
    .map((r) => ({ ...(byId.get(r.cropId) as object), nearby_lands: r.lands, source: 'nearby_lands' }));
}
