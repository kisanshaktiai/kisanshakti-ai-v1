/**
 * The "Irrigation system" card on the land page: the shape of what lands-api
 * returns for action=irrigation-setup, and the mapping between that saved row
 * and the text boxes the farmer types into.
 *
 * The farmer types a dripper gap in centimetres and a lateral gap in feet,
 * the way both are spoken of in the field; the row stores metres.
 */

export const METRES_PER_FOOT = 0.3048;

export type DeliveryMode = 'emitters' | 'rain_pipe' | 'open';
export type OutputBasis = 'rain_pipe_rated' | 'emitter_rated' | 'pump_measured' | 'pump_nameplate';

export interface IrrigationSetupRow {
  irrigation_method?: string | null;
  emitter_discharge_lph?: number | null;
  emitter_spacing_m?: number | null;
  lateral_spacing_m?: number | null;
  emitter_count?: number | null;
  lateral_total_length_m?: number | null;
  pipe_discharge_lph_per_m?: number | null;
  section_count?: number | null;
  measured_discharge_lph?: number | null;
  measured_fill_volume_l?: number | null;
  measured_fill_seconds?: number | null;
  pump_rated_discharge_lps?: number | null;
  pump_power_hp?: number | null;
  power_hours_per_day?: number | null;
}

export interface IrrigationOutput {
  flowLph: number | null;
  basis: OutputBasis | null;
  emitterCount: number | null;
  sections: number;
  reasons: string[];
}

export interface IrrigationSetupState {
  land: { id: string; area_acres: number | null; irrigation_type: string | null };
  setup: IrrigationSetupRow | null;
  output: IrrigationOutput;
}

export type IrrigationSetupPatch = Partial<Record<keyof IrrigationSetupRow, number | string | null>>;

/** One text box of the form. */
export type FormField =
  | 'emitterLph' | 'emitterCount' | 'emitterGapCm' | 'lateralGapFt' | 'sections'
  | 'pipeLengthM' | 'pipeLphPerM'
  | 'drumLitres' | 'drumSeconds' | 'plateLps' | 'pumpHp' | 'powerHours';

export type IrrigationForm = { mode: DeliveryMode } & Record<FormField, string>;

const WHOLE_NUMBER_FIELDS: readonly FormField[] = ['emitterCount', 'sections'];

/** Which text boxes each way of delivering water shows. The pump boxes show for every way. */
export const MODE_FIELDS: Record<DeliveryMode, readonly FormField[]> = {
  emitters: ['emitterLph', 'emitterCount', 'emitterGapCm', 'lateralGapFt', 'sections'],
  rain_pipe: ['pipeLengthM', 'pipeLphPerM', 'sections'],
  open: [],
};
export const PUMP_FIELDS: readonly FormField[] = ['drumLitres', 'drumSeconds', 'plateLps', 'pumpHp', 'powerHours'];

const has = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const round = (n: number, places: number) => { const f = 10 ** places; return Math.round(n * f) / f; };
const text = (v: unknown, places = 2): string => (has(v) ? String(round(v, places)) : '');

/** The way of delivering water a saved row describes, read from which of its fields are filled. */
export function modeOf(row: IrrigationSetupRow | null | undefined): DeliveryMode {
  if (has(row?.pipe_discharge_lph_per_m) || (has(row?.lateral_total_length_m) && !has(row?.emitter_discharge_lph))) return 'rain_pipe';
  if (has(row?.emitter_discharge_lph)) return 'emitters';
  return 'open';
}

export function formFromRow(row: IrrigationSetupRow | null | undefined, fallbackMode: DeliveryMode = 'emitters'): IrrigationForm {
  const mode = row ? modeOf(row) : fallbackMode;
  return {
    mode,
    emitterLph: text(row?.emitter_discharge_lph),
    emitterCount: text(row?.emitter_count, 0),
    emitterGapCm: has(row?.emitter_spacing_m) ? String(round(row!.emitter_spacing_m! * 100, 1)) : '',
    lateralGapFt: has(row?.lateral_spacing_m) ? String(round(row!.lateral_spacing_m! / METRES_PER_FOOT, 2)) : '',
    sections: text(row?.section_count, 0),
    pipeLengthM: mode === 'rain_pipe' ? text(row?.lateral_total_length_m, 1) : '',
    pipeLphPerM: text(row?.pipe_discharge_lph_per_m),
    drumLitres: text(row?.measured_fill_volume_l, 1),
    drumSeconds: text(row?.measured_fill_seconds, 1),
    plateLps: text(row?.pump_rated_discharge_lps),
    pumpHp: text(row?.pump_power_hp),
    powerHours: text(row?.power_hours_per_day, 1),
  };
}

/** A typed value: null when the box is empty, NaN when it is not a usable number. */
function parse(field: FormField, raw: string): number | null {
  const s = raw.trim().replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return NaN;
  if (WHOLE_NUMBER_FIELDS.includes(field) && !Number.isInteger(n)) return NaN;
  if (field === 'powerHours' && n > 24) return NaN;
  return n;
}

/**
 * The row to save for a form. Boxes that do not belong to the chosen way of
 * delivering water are cleared, so the saved row always describes one system.
 * Returns the boxes that hold an unusable value instead, when there are any.
 */
export function patchFromForm(form: IrrigationForm): { patch: IrrigationSetupPatch } | { badFields: FormField[] } {
  const shown = new Set<FormField>([...MODE_FIELDS[form.mode], ...PUMP_FIELDS]);
  const value = {} as Record<FormField, number | null>;
  const badFields: FormField[] = [];
  for (const field of [...MODE_FIELDS.emitters, ...MODE_FIELDS.rain_pipe, ...PUMP_FIELDS] as FormField[]) {
    const parsed = shown.has(field) ? parse(field, form[field]) : null;
    if (Number.isNaN(parsed)) badFields.push(field);
    value[field] = parsed;
  }
  if (badFields.length) return { badFields: [...new Set(badFields)] };
  return {
    patch: {
      emitter_discharge_lph: value.emitterLph,
      emitter_count: value.emitterCount,
      emitter_spacing_m: value.emitterGapCm === null ? null : round(value.emitterGapCm / 100, 4),
      lateral_spacing_m: value.lateralGapFt === null ? null : round(value.lateralGapFt * METRES_PER_FOOT, 4),
      section_count: value.sections,
      lateral_total_length_m: value.pipeLengthM,
      pipe_discharge_lph_per_m: value.pipeLphPerM,
      measured_fill_volume_l: value.drumLitres,
      measured_fill_seconds: value.drumSeconds,
      pump_rated_discharge_lps: value.plateLps,
      pump_power_hp: value.pumpHp,
      power_hours_per_day: value.powerHours,
    },
  };
}
