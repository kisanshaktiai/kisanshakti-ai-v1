/**
 * How much water a farmer's own irrigation system delivers in an hour, from
 * the equipment he entered for a land (public.land_irrigation_setup), and how
 * long that system must run to apply a given volume.
 *
 * INVARIANTS
 * - Pure arithmetic on what the farmer entered. No default discharge, no
 *   assumed pump efficiency, no per-method constant: a figure that cannot be
 *   worked out from the row is null with a reason, never estimated.
 * - Which formula applies is decided by which fields are filled, not by a list
 *   of method names, so a new irrigation method needs no change here.
 * - 1 mm of water over 1 m² is 1 litre.
 */

/** m² per acre (exact definition of the international acre). */
export const M2_PER_ACRE = 4046.8564224;

export const REASON_NO_EQUIPMENT = "NO_EQUIPMENT_ENTERED";
export const REASON_EMITTER_COUNT_UNKNOWN = "EMITTER_COUNT_UNKNOWN";
export const REASON_PUMP_BELOW_SYSTEM = "PUMP_SUPPLY_BELOW_SYSTEM_DEMAND";
export const REASON_PUMP_ESTIMATE_NOT_AVAILABLE = "PUMP_ESTIMATE_FROM_POWER_NOT_AVAILABLE";

export type OutputBasis = "rain_pipe_rated" | "emitter_rated" | "pump_measured" | "pump_nameplate";

export interface IrrigationSetup {
  emitter_discharge_lph?: unknown;
  emitter_spacing_m?: unknown;
  lateral_spacing_m?: unknown;
  emitter_count?: unknown;
  lateral_total_length_m?: unknown;
  pipe_discharge_lph_per_m?: unknown;
  section_count?: unknown;
  measured_discharge_lph?: unknown;
  measured_fill_volume_l?: unknown;
  measured_fill_seconds?: unknown;
  pump_rated_discharge_lps?: unknown;
  pump_power_hp?: unknown;
  power_hours_per_day?: unknown;
}

export interface SystemOutput {
  /** Litres an hour delivered to the field while the system runs. Null when it cannot be worked out. */
  flowLph: number | null;
  basis: OutputBasis | null;
  /** Emitters on the whole land (drippers, nozzles, foggers), when the row gives or implies a count. */
  emitterCount: number | null;
  /** Valve sections run one after another (1 when not entered). */
  sections: number;
  reasons: string[];
}

const pos = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "string" ? Number(v) : (v as number);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Pump supply in litres an hour: a direct measurement first, then the drum-fill test, then the nameplate. */
function pumpSupply(s: IrrigationSetup): { lph: number; basis: OutputBasis } | null {
  const direct = pos(s.measured_discharge_lph);
  if (direct !== null) return { lph: direct, basis: "pump_measured" };
  const volume = pos(s.measured_fill_volume_l), seconds = pos(s.measured_fill_seconds);
  if (volume !== null && seconds !== null) return { lph: (volume / seconds) * 3600, basis: "pump_measured" };
  const rated = pos(s.pump_rated_discharge_lps);
  if (rated !== null) return { lph: rated * 3600, basis: "pump_nameplate" };
  return null;
}

/**
 * Emitters on the land, in order of reliability:
 *   1. the count the farmer entered
 *   2. total lateral length ÷ emitter spacing
 *   3. land area ÷ (lateral spacing × emitter spacing)
 */
function emitterCount(s: IrrigationSetup, areaAcres: number | null): number | null {
  const entered = pos(s.emitter_count);
  if (entered !== null) return Math.floor(entered);
  const spacing = pos(s.emitter_spacing_m);
  if (spacing === null) return null;
  const length = pos(s.lateral_total_length_m);
  if (length !== null) return Math.floor(length / spacing);
  const lateral = pos(s.lateral_spacing_m);
  if (lateral !== null && areaAcres !== null && areaAcres > 0) {
    return Math.floor((areaAcres * M2_PER_ACRE) / (lateral * spacing));
  }
  return null;
}

export function systemOutput(setup: IrrigationSetup | null | undefined, areaAcres: number | null): SystemOutput {
  const s = setup ?? {};
  const sections = Math.max(1, Math.floor(pos(s.section_count) ?? 1));
  const out: SystemOutput = { flowLph: null, basis: null, emitterCount: null, sections, reasons: [] };
  const pump = pumpSupply(s);

  // Demand of the pressurised system while one section runs.
  let demand: number | null = null;
  let demandBasis: OutputBasis | null = null;
  const perMetre = pos(s.pipe_discharge_lph_per_m), pipeLength = pos(s.lateral_total_length_m);
  const perEmitter = pos(s.emitter_discharge_lph);
  if (perMetre !== null && pipeLength !== null) {
    demand = (perMetre * pipeLength) / sections;
    demandBasis = "rain_pipe_rated";
  } else if (perEmitter !== null) {
    const count = emitterCount(s, areaAcres);
    out.emitterCount = count;
    if (count !== null && count > 0) {
      demand = (count * perEmitter) / sections;
      demandBasis = "emitter_rated";
    } else {
      out.reasons.push(REASON_EMITTER_COUNT_UNKNOWN);
    }
  }

  if (demand !== null) {
    // A system cannot deliver more than its pump supplies.
    if (pump !== null && pump.lph < demand) {
      out.flowLph = pump.lph;
      out.basis = pump.basis;
      out.reasons.push(REASON_PUMP_BELOW_SYSTEM);
    } else {
      out.flowLph = demand;
      out.basis = demandBasis;
    }
  } else if (pump !== null) {
    out.flowLph = pump.lph;
    out.basis = pump.basis;
  } else {
    // Pump power alone does not give discharge: it depends on the lift and the
    // pump's efficiency, and no approved efficiency value exists to estimate it.
    if (pos(s.pump_power_hp) !== null) out.reasons.push(REASON_PUMP_ESTIMATE_NOT_AVAILABLE);
    else if (!out.reasons.length) out.reasons.push(REASON_NO_EQUIPMENT);
  }
  if (out.flowLph !== null) out.flowLph = Math.round(out.flowLph);
  return out;
}

export interface RunTime {
  /** Total pump or system running time for the whole land, in minutes. */
  totalMinutes: number;
  /** Running time of each valve section, in minutes. */
  minutesPerSection: number;
  sections: number;
  /** Days needed when electricity is available only for the entered hours a day (1 when not entered). */
  days: number;
}

/** Litres for a depth of water over a land. */
export function litresForDepth(depthMm: number, areaAcres: number): number {
  return depthMm * areaAcres * M2_PER_ACRE;
}

/** Running time to apply a volume with a system output; null when either is missing. */
export function runTime(volumeLitres: number | null, output: SystemOutput, setup?: IrrigationSetup | null): RunTime | null {
  if (volumeLitres === null || !(volumeLitres > 0) || output.flowLph === null || !(output.flowLph > 0)) return null;
  const totalMinutes = Math.round((volumeLitres / output.flowLph) * 60);
  const powerHours = pos(setup?.power_hours_per_day);
  return {
    totalMinutes,
    minutesPerSection: Math.round(totalMinutes / output.sections),
    sections: output.sections,
    days: powerHours !== null ? Math.max(1, Math.ceil(totalMinutes / 60 / powerHours)) : 1,
  };
}
