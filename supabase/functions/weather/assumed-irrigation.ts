/**
 * Assumed irrigation: the water balance of an irrigated field when nobody
 * reports the waterings.
 *
 * FAO Irrigation and Drainage Paper 56, Chapter 8 (irrigation scheduling):
 * irrigation is applied when the root-zone depletion Dr reaches the readily
 * available water RAW, and the net irrigation depth that refills the root zone
 * equals the depletion. The daily engine applies that rule to a land with an
 * open crop season and an irrigated water source.
 *
 * Pure: no database, no clock.
 *
 * CREATED: 2026-12-24
 */

/** crop_lifecycle_events.event_type of an irrigation the farmer recorded. */
export const EVENT_IRRIGATION_APPLIED = "IRRIGATION_APPLIED";
/** crop_lifecycle_events.event_type of an irrigation the engine assumed. Never counted as evidence. */
export const EVENT_IRRIGATION_ASSUMED = "IRRIGATION_ASSUMED";

export interface AssumedIrrigationInput {
  /** True only when the land's water source is classed as irrigated in water_sources. */
  irrigated: boolean;
  depletionMm: number;
  rawMm: number;
  tawMm: number;
  /** Irrigations the farmer recorded that entered today's bucket. */
  recordedEventsToday: number;
  /** An assumed irrigation is already booked for this day (a second run of the same day). */
  alreadyBookedToday: boolean;
}

export interface AssumedIrrigation {
  /** Net depth that refills the root zone (mm). */
  netDepthMm: number;
  /**
   * "fao56_refill_at_raw": depletion reached the readily available water.
   * "state_reset_no_irrigation_record": the bucket had run to the wilting point because no
   * irrigation was ever recorded; the refill only brings the model back to a living field.
   */
  basis: "fao56_refill_at_raw" | "state_reset_no_irrigation_record" | "seedbed_moist_at_season_start";
}

export function assumedIrrigationForDay(i: AssumedIrrigationInput): AssumedIrrigation | null {
  if (!i.irrigated || i.alreadyBookedToday || i.recordedEventsToday > 0) return null;
  const ok = [i.depletionMm, i.rawMm, i.tawMm].every((v) => typeof v === "number" && Number.isFinite(v));
  if (!ok || !(i.tawMm > 0) || !(i.rawMm > 0) || !(i.depletionMm > 0)) return null;
  if (i.depletionMm < i.rawMm) return null;
  return {
    netDepthMm: Math.min(i.depletionMm, i.tawMm),
    basis: i.depletionMm >= 0.98 * i.tawMm ? "state_reset_no_irrigation_record" : "fao56_refill_at_raw",
  };
}

/**
 * 2026-12-25 — The seedbed of an irrigated crop is moist when the crop is sown or planted: the
 * field is wetted before sowing and sown at working condition, or irrigated straight after sowing
 * (Maharashtra recommendation for wheat: sow after wetting the field; the first irrigation after
 * sowing is at 18-21 days). The balance, however, carried the dryness of the empty field into the
 * new crop, so a week-old crop on a watered field was reported as critically dry.
 *
 * On the first day the engine sees a newly planted crop, with no irrigation recorded or assumed
 * since planting, the root zone is refilled once. It is an assumption, booked as such, and it is
 * never made for a crop planted longer ago than the engine can look back for irrigation events.
 */
export interface SeedbedInput {
  irrigated: boolean;
  /** Yesterday's state had no crop water use and today's has: the engine sees this crop for the first time. */
  cropNewToEngine: boolean;
  /** Planting day is on or before the day being computed. */
  planted: boolean;
  /** Planting day lies inside the window the engine reads irrigation events for. */
  plantedWithinLookback: boolean;
  /** An irrigation (recorded or assumed) exists on or after the planting day. */
  irrigationSincePlanting: boolean;
  depletionMm: number;
  tawMm: number;
  recordedEventsToday: number;
  alreadyBookedToday: boolean;
}

export function seedbedIrrigationAtSeasonStart(i: SeedbedInput): AssumedIrrigation | null {
  if (!i.irrigated || !i.cropNewToEngine || !i.planted || !i.plantedWithinLookback) return null;
  if (i.irrigationSincePlanting || i.alreadyBookedToday || i.recordedEventsToday > 0) return null;
  const ok = [i.depletionMm, i.tawMm].every((v) => typeof v === "number" && Number.isFinite(v));
  if (!ok || !(i.tawMm > 0) || !(i.depletionMm > 0)) return null;
  return { netDepthMm: Math.min(i.depletionMm, i.tawMm), basis: "seedbed_moist_at_season_start" };
}
