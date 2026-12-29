// ai-smart-schedule/db/planting-layout.ts — how the farmer planted: row gap, plant gap, plant count.
//
// 2026-12-28 — The form asks the gap between rows and between plants for a crop that has rows in
// crop_planting_layout. The farmer picks one of those printed layouts, or types his own two gaps.
//   * A picked layout is read again here by its id: gaps, unit and count come from the table, never
//     from the request.
//   * Own gaps are counted by the same geometry the printed table follows.
//   * No answer is a valid answer: the schedule is made as before, with no count.
// The count never changes a dose. Fertilizer and spray quantities stay per area.
// Nothing here names a crop.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.57.2";

// Units, not agronomy: the printed university table counts 1 foot as 30 cm and 1 acre as 4,000 m2.
// Every printed count follows from its gaps with these two, so a typed layout and a printed one agree.
const METRES_PER_FOOT = 0.3;
const SQUARE_METRES_PER_ACRE = 4000;
/** A typed gap above this is a typing mistake (centimetres in a feet box), not a layout. */
const MAX_TYPED_GAP_FT = 50;

export type PlantingUnit = "seedling" | "one_eye_sett" | "two_eye_sett" | "sett" | "plant";

export interface PlantingLayoutRow {
  id: string;
  crop_code: string;
  cultivation_method: string;
  region_code: string | null;
  university_code: string | null;
  planting_unit: PlantingUnit;
  row_gap_ft: number;
  pair_gap_ft: number | null;
  plant_pitch_ft: number;
  plant_gap_ft: number;
  plants_per_acre_printed: number | null;
  irrigation_type: string | null;
  source_code: string | null;
  source_locator: string | null;
  sort_order: number;
}

/** What the form sends: a table row, or the farmer's own two gaps in feet. */
export type PlantingLayoutRequest = { layoutId: string } | { rowGapFt: number; plantGapFt: number };

export interface PlantingLayout {
  chosen_from: "table" | "farmer";
  layout_id: string | null;
  planting_unit: PlantingUnit;
  row_gap_ft: number;
  pair_gap_ft: number | null;
  plant_gap_ft: number;
  plant_pitch_ft: number;
  plants_per_acre: number;
  area_acres: number | null;
  plants_total: number | null;
  source_code: string | null;
  source_locator: string | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const norm = (v: unknown): string => String(v ?? "").trim().toLowerCase();

/** Plants on one acre for a row gap (with the wide gap of a paired row) and one plant every pitch feet. */
export function plantsPerAcre(rowGapFt: number, pairGapFt: number | null, plantPitchFt: number): number {
  const meanRowGap = pairGapFt != null ? (rowGapFt + pairGapFt) / 2 : rowGapFt;
  return SQUARE_METRES_PER_ACRE / (meanRowGap * METRES_PER_FOOT * plantPitchFt * METRES_PER_FOOT);
}

/** The request's answer cleaned; null when nothing usable was sent. */
export function sanitizePlantingLayout(raw: unknown): PlantingLayoutRequest | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.layoutId === "string") return UUID_RE.test(r.layoutId) ? { layoutId: r.layoutId } : null;
  const gap = (v: unknown): number | null => {
    const n = typeof v === "number" ? v : NaN;
    return Number.isFinite(n) && n > 0 && n <= MAX_TYPED_GAP_FT ? Number(n.toFixed(2)) : null;
  };
  const rowGapFt = gap(r.rowGapFt), plantGapFt = gap(r.plantGapFt);
  return rowGapFt != null && plantGapFt != null && rowGapFt > 0 && plantGapFt > 0 ? { rowGapFt, plantGapFt } : null;
}

/** Rows a land may use: written for its state (or for all), and for its university (or for none named). */
export function layoutsForLand(rows: PlantingLayoutRow[], regionCode: string | null, universityCode: string | null): PlantingLayoutRow[] {
  const region = norm(regionCode), university = norm(universityCode);
  const inRegion = rows.filter((r) => !norm(r.region_code) || (region !== "" && norm(r.region_code) === region));
  // With no row of its own university, a land uses what another university of its state printed.
  const own = inRegion.filter((r) => !norm(r.university_code) || norm(r.university_code) === university);
  return (own.length ? own : inRegion).slice().sort((a, b) => a.sort_order - b.sort_order);
}

/** What is put in the ground when the farmer types his own gaps, from the method's propagation material. */
export function unitOfMaterial(material: string | null, requiresNursery: boolean): PlantingUnit {
  return norm(material) === "sett" ? "sett" : requiresNursery ? "seedling" : "plant";
}

export function buildPlantingLayout(
  request: PlantingLayoutRequest, rows: PlantingLayoutRow[],
  method: { code: string | null; unit: PlantingUnit }, areaAcres: number | null,
): PlantingLayout | null {
  const area = areaAcres != null && Number.isFinite(areaAcres) && areaAcres > 0 ? areaAcres : null;
  const total = (perAcre: number) => (area == null ? null : Math.round(perAcre * area));
  if ("layoutId" in request) {
    const row = rows.find((r) => r.id === request.layoutId && norm(r.cultivation_method) === norm(method.code));
    if (!row) return null;
    const perAcre = row.plants_per_acre_printed ?? Math.round(plantsPerAcre(row.row_gap_ft, row.pair_gap_ft, row.plant_pitch_ft));
    return {
      chosen_from: "table", layout_id: row.id, planting_unit: row.planting_unit, row_gap_ft: row.row_gap_ft,
      pair_gap_ft: row.pair_gap_ft, plant_gap_ft: row.plant_gap_ft, plant_pitch_ft: row.plant_pitch_ft,
      plants_per_acre: perAcre, area_acres: area, plants_total: total(perAcre),
      source_code: row.source_code, source_locator: row.source_locator,
    };
  }
  const perAcre = Math.round(plantsPerAcre(request.rowGapFt, null, request.plantGapFt));
  return {
    chosen_from: "farmer", layout_id: null, planting_unit: method.unit, row_gap_ft: request.rowGapFt, pair_gap_ft: null,
    plant_gap_ft: request.plantGapFt, plant_pitch_ft: request.plantGapFt, plants_per_acre: perAcre,
    area_acres: area, plants_total: total(perAcre), source_code: null, source_locator: null,
  };
}

const UNIT_WORDS: Record<PlantingUnit, string> = {
  seedling: "seedlings", one_eye_sett: "one-eye setts", two_eye_sett: "two-eye setts", sett: "setts", plant: "plants",
};

/** The farmer line of the planting card, in English; the composer writes it in the farmer's language. */
export function plantingLayoutLine(l: PlantingLayout): string | null {
  if (l.plants_total == null || l.area_acres == null) return null;
  const rows = l.pair_gap_ft != null
    ? `paired rows ${l.row_gap_ft} feet apart with ${l.pair_gap_ft} feet between two pairs`
    : `rows ${l.row_gap_ft} feet apart`;
  const words = UNIT_WORDS[l.planting_unit] ?? UNIT_WORDS.plant;
  return `About ${l.plants_total} ${words} are needed for ${l.area_acres} acre: ${rows}, with a gap of ${l.plant_gap_ft} feet from one to the next.`;
}

/** 2026-12-29 — the count alone, for the nursery card; the distances belong on the transplanting card. */
export function plantingCountLine(l: PlantingLayout): string | null {
  if (l.plants_total == null || l.area_acres == null) return null;
  return `About ${l.plants_total} ${UNIT_WORDS[l.planting_unit] ?? UNIT_WORDS.plant} are needed for ${l.area_acres} acre.`;
}

/**
 * A spacing rule answers "which distance?". Once the farmer's own layout is known it is answered, so no spacing rule is
 * placed: not the table of every state, and (2026-12-28) not the one of the land's own state, which put other furrow
 * distances and sett counts beside the ones the farmer chose. Without a layout they are all placed as before.
 */
export function spacingRulesAnsweredByLayout(
  rules: Array<{ rule_id: string; condition_code?: string | null }>, layout: PlantingLayout | null | undefined,
): Set<string> {
  if (!layout) return new Set();
  return new Set(rules.filter((r) => norm(r.condition_code) === "spacing_query").map((r) => r.rule_id));
}

const COLUMNS = "id, crop_code, cultivation_method, region_code, university_code, planting_unit, row_gap_ft, pair_gap_ft, plant_pitch_ft, plant_gap_ft, plants_per_acre_printed, irrigation_type, source_code, source_locator, sort_order";

/** All approved layouts of a crop. Empty when the crop has none, or the table cannot be read. */
export async function loadPlantingLayouts(supabase: SupabaseClient, cropCode: string): Promise<PlantingLayoutRow[]> {
  const { data, error } = await supabase.from("crop_planting_layout").select(COLUMNS)
    .eq("crop_code", cropCode).eq("review_status", "approved").eq("is_active", true);
  if (error) {
    console.warn("[planting-layout] layouts not read:", error.message);
    return [];
  }
  const num = (v: unknown) => (v == null ? null : Number(v));
  return ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({
    ...r, row_gap_ft: Number(r.row_gap_ft), pair_gap_ft: num(r.pair_gap_ft), plant_pitch_ft: Number(r.plant_pitch_ft),
    plant_gap_ft: Number(r.plant_gap_ft), plants_per_acre_printed: num(r.plants_per_acre_printed),
  })) as unknown as PlantingLayoutRow[];
}

/** The form's question: the layouts for this land and crop, and the land's own water system. */
export async function plantingLayoutOptions(supabase: SupabaseClient, landId: string, cropId: string) {
  const [{ data: crop }, { data: region }, { data: land }] = await Promise.all([
    supabase.from("crops").select("value").eq("id", cropId).maybeSingle(),
    supabase.from("v_land_region").select("*").eq("land_id", landId).maybeSingle(),
    supabase.from("lands").select("irrigation_type").eq("id", landId).maybeSingle(),
  ]);
  const rows = crop?.value ? await loadPlantingLayouts(supabase, String(crop.value)) : [];
  return {
    ask: rows.length > 0,
    irrigation_type: land?.irrigation_type ? norm(land.irrigation_type) : null,
    layouts: layoutsForLand(rows, (region?.region_code as string) ?? null, (region?.university_code as string) ?? null),
  };
}

/** The farmer's answer worked out for this schedule; null when he gave none or it cannot be used. */
export async function resolvePlantingLayout(
  supabase: SupabaseClient, raw: unknown, cropCode: string | null, methodCode: string | null, areaAcres: number | null,
): Promise<{ layout: PlantingLayout | null; gap: string | null }> {
  const request = sanitizePlantingLayout(raw);
  if (!request) return { layout: null, gap: raw ? "planting_layout_answer_not_usable" : null };
  if (!cropCode || !methodCode) return { layout: null, gap: "planting_layout_crop_or_method_unknown" };
  const [rows, { data: method }] = await Promise.all([
    loadPlantingLayouts(supabase, cropCode),
    supabase.from("cultivation_method_master").select("propagation_material, requires_nursery").eq("method_code", methodCode).maybeSingle(),
  ]);
  const unit = unitOfMaterial((method?.propagation_material as string) ?? null, method?.requires_nursery === true);
  const layout = buildPlantingLayout(request, rows, { code: methodCode, unit }, areaAcres);
  return { layout, gap: layout ? null : "planting_layout_answer_not_usable" };
}

/** The farmer's water system, saved on his land when he changed it in the form. Only a type of the master table. */
export async function saveLandIrrigationType(
  supabase: SupabaseClient, raw: unknown, owner: { landId: string; farmerId: string; tenantId: string },
): Promise<string | null> {
  const wanted = norm(raw);
  if (!wanted) return null;
  const { data: type } = await supabase.from("irrigation_types").select("value").eq("value", wanted).eq("is_active", true).maybeSingle();
  if (!type?.value) return "irrigation_type_answer_not_in_master";
  const { error } = await supabase.from("lands").update({ irrigation_type: type.value })
    .eq("id", owner.landId).eq("farmer_id", owner.farmerId).eq("tenant_id", owner.tenantId);
  return error ? "irrigation_type_answer_not_saved" : null;
}
