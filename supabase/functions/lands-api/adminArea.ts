// Village, taluka, district and state for a point, from our own village master.
//
// Why: Google's reverse geocode for India puts the revenue DIVISION at
// administrative_area_level_2 (for example "Pune Division" for a field in
// Kolhapur district), the district at level_3, and usually no taluka at all.
// Name-matching those labels against our tables picked the division's
// namesake district (Pune) and put the real district (Kolhapur) in the taluka
// slot. The villages table carries a centre point for every loaded village
// (451k rows, lat/lon on all but a few known gaps), so the administrative
// chain can be read from the land's own coordinates instead:
//   nearest village centre -> its taluka -> district -> state.
// Google's locality name is used only to pick between villages that are all
// close to the field (a big village's fields can lie nearer a small
// neighbour's centre); it never decides the taluka or district on its own.

interface VillageRow { id: string; name: string; taluka_id: string; center_lat: number | string; center_lon: number | string }

export interface AdminArea {
  village: { id: string; name: string };
  taluka: { id: string; name: string };
  district: { id: string; name: string };
  state: { id: string; name: string };
  distance_m: number;
  village_by: 'nearest' | 'name_near';
  confidence: { village: number; taluka: number; district: number; state: number };
}

/** About 13 km around the point: wide enough for the most sparse village grids. */
const BOX_DEG = 0.12;
/** A nearest village centre further than this means the area is not in the master. */
const MAX_NEAREST_M = 10_000;
/** A village named by Google is accepted only if its centre is this close. */
const NAME_MATCH_M = 5_000;

function distanceM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(a));
}

/** Spelling key for Indian place names written in Latin letters: Bambawade = Bambavade, Kodoli = Kodolee. */
export function placeKey(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z]/g, '')
    .replace(/w/g, 'v')
    .replace(/ee/g, 'i').replace(/oo/g, 'u')
    .replace(/h/g, '')
    .replace(/(.)\1+/g, '$1');
}

// deno-lint-ignore no-explicit-any
export async function resolveAdminArea(supabase: any, lat: number, lng: number, placeNames: string[] = []): Promise<AdminArea | null> {
  const { data, error } = await supabase
    .from('villages')
    .select('id, name, taluka_id, center_lat, center_lon')
    .eq('is_active', true)
    .gte('center_lat', lat - BOX_DEG).lte('center_lat', lat + BOX_DEG)
    .gte('center_lon', lng - BOX_DEG).lte('center_lon', lng + BOX_DEG)
    .limit(1000);
  if (error || !data?.length) return null;

  const near = (data as VillageRow[])
    .map((v) => ({ ...v, d: distanceM(lat, lng, Number(v.center_lat), Number(v.center_lon)) }))
    .sort((a, b) => a.d - b.d);
  const nearest = near[0];
  if (!nearest || nearest.d > MAX_NEAREST_M) return null;

  const keys = new Set(placeNames.filter(Boolean).map(placeKey).filter((k) => k.length >= 3));
  const named = keys.size ? near.find((v) => v.d <= NAME_MATCH_M && keys.has(placeKey(v.name))) : undefined;
  const chosen = named ?? nearest;

  const { data: taluka } = await supabase.from('talukas').select('id, name, district_id').eq('id', chosen.taluka_id).maybeSingle();
  if (!taluka?.district_id) return null;
  const { data: district } = await supabase.from('districts').select('id, name, state_id').eq('id', taluka.district_id).maybeSingle();
  if (!district?.state_id) return null;
  const { data: state } = await supabase.from('states').select('id, name').eq('id', district.state_id).maybeSingle();
  if (!state?.id) return null;

  // How sure: the closest few village centres around the field agreeing on the taluka and district.
  const ring = near.filter((v) => v.d <= Math.max(3000, nearest.d * 1.5)).slice(0, 5);
  const sameTaluka = ring.every((v) => v.taluka_id === chosen.taluka_id);
  return {
    village: { id: chosen.id, name: chosen.name },
    taluka: { id: taluka.id, name: taluka.name },
    district: { id: district.id, name: district.name },
    state: { id: state.id, name: state.name },
    distance_m: Math.round(chosen.d),
    village_by: named ? 'name_near' : 'nearest',
    confidence: {
      village: named ? 0.9 : chosen.d <= 1500 ? 0.7 : 0.55,
      taluka: sameTaluka ? 0.95 : 0.8,
      district: sameTaluka ? 0.97 : 0.85,
      state: 0.99,
    },
  };
}
