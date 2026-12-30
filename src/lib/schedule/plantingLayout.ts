/**
 * The planting layout question of the schedule form: gap between rows, gap between plants, plant count.
 * The choices are rows of crop_planting_layout, sent by the schedule service. The count shown here follows the
 * same rule as the service (ai-smart-schedule/db/planting-layout.ts), which works it out again for the schedule.
 */
import type { YieldGoalRequest } from './yieldGoal';

export type PlantingUnit = 'seedling' | 'one_eye_sett' | 'two_eye_sett' | 'sett' | 'plant';

export interface PlantingLayoutRow {
  id: string;
  cultivation_method: string;
  planting_unit: PlantingUnit;
  row_gap_ft: number;
  /** the wide gap between two pairs, only for paired rows */
  pair_gap_ft: number | null;
  /** row length one plant or sett takes */
  plant_pitch_ft: number;
  /** the gap as the university prints it */
  plant_gap_ft: number;
  plants_per_acre_printed: number | null;
  /** the water system the university recommends this layout for; null = any */
  irrigation_type: string | null;
}

/** What the farmer answered. 'later' = he has not decided; the schedule is made without a count. */
export type LayoutAnswer =
  | { kind: 'row'; rowKey: string; layoutId: string | null }
  | { kind: 'own'; rowGap: string; plantGap: string }
  | { kind: 'later' };

export type PlantingLayoutRequest = { layoutId: string } | { rowGapFt: number; plantGapFt: number };

/** The form's extra answers that go with the schedule request. */
/** Where the seedlings of a crop planted as seedlings come from. */
export type SeedlingSource = 'bought' | 'own';
export interface PlantingAnswers { plantingLayout: PlantingLayoutRequest | null; irrigationType: string | null; yieldGoal?: YieldGoalRequest; seedlingSource?: SeedlingSource }

// The printed university table counts 1 foot as 30 cm and 1 acre as 4,000 m2 (the service uses the same two).
const METRES_PER_FOOT = 0.3;
const SQUARE_METRES_PER_ACRE = 4000;
/** the service refuses a larger one: it is centimetres typed in a feet box */
export const MAX_TYPED_GAP_FT = 50;

export function plantsPerAcre(rowGapFt: number, pairGapFt: number | null, plantPitchFt: number): number {
  const meanRowGap = pairGapFt != null ? (rowGapFt + pairGapFt) / 2 : rowGapFt;
  return SQUARE_METRES_PER_ACRE / (meanRowGap * METRES_PER_FOOT * plantPitchFt * METRES_PER_FOOT);
}

export const rowKeyOf = (r: Pick<PlantingLayoutRow, 'row_gap_ft' | 'pair_gap_ft'>) => `${r.row_gap_ft}|${r.pair_gap_ft ?? ''}`;

/** The layouts for the method the farmer uses and his water system. */
export const layoutsFor = (rows: PlantingLayoutRow[], methodCode: string | null | undefined, irrigationType: string | null) =>
  rows.filter((r) => r.cultivation_method === methodCode && (!r.irrigation_type || r.irrigation_type === irrigationType));

/** A gap typed in feet; null while it is empty or not a usable number. */
export function parseGap(text: string): number | null {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(n) && n >= 0.01 && n <= MAX_TYPED_GAP_FT ? Math.round(n * 100) / 100 : null;
}

export interface ChosenLayout {
  rowGapFt: number; pairGapFt: number | null; plantGapFt: number; pitchFt: number;
  unit: PlantingUnit; perAcre: number; request: PlantingLayoutRequest;
}

/** The complete layout of an answer, or null while a part is missing. */
export function chosenLayout(answer: LayoutAnswer | null, rows: PlantingLayoutRow[], ownUnit: PlantingUnit): ChosenLayout | null {
  if (!answer || answer.kind === 'later') return null;
  if (answer.kind === 'own') {
    const rowGapFt = parseGap(answer.rowGap), plantGapFt = parseGap(answer.plantGap);
    if (rowGapFt == null || plantGapFt == null) return null;
    return { rowGapFt, pairGapFt: null, plantGapFt, pitchFt: plantGapFt, unit: ownUnit,
      perAcre: Math.round(plantsPerAcre(rowGapFt, null, plantGapFt)), request: { rowGapFt, plantGapFt } };
  }
  const row = rows.find((r) => r.id === answer.layoutId);
  if (!row) return null;
  return { rowGapFt: row.row_gap_ft, pairGapFt: row.pair_gap_ft, plantGapFt: row.plant_gap_ft, pitchFt: row.plant_pitch_ft, unit: row.planting_unit,
    perAcre: row.plants_per_acre_printed ?? Math.round(plantsPerAcre(row.row_gap_ft, row.pair_gap_ft, row.plant_pitch_ft)), request: { layoutId: row.id } };
}

/** Acres the main crop stands on, after the intercrops' shares (the service takes them off the same way). */
export const mainCropAcres = (areaAcres: number, intercropPercent: number) =>
  intercropPercent > 0 && intercropPercent < 100 ? Number((areaAcres * (1 - intercropPercent / 100)).toFixed(4)) : areaAcres;
