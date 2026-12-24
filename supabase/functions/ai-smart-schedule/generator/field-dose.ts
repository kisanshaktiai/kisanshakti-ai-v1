// ai-smart-schedule/generator/field-dose.ts — a rule's per-acre dose for the farmer's own field (pure).
//
// 2026-12-24 — decision_rules.dosage_per_acre and water_volume_per_acre are text. A fertilizer
// programme and the seed rate were already multiplied by the land's area; a pesticide, fungicide
// or herbicide rule showed only "per acre", so the farmer had to work out his own field himself.
//
// A dose is multiplied ONLY when its text opens with one plain quantity per acre
// ("200 ml/acre", "80-160 ml per acre", "1.5 kg/acre (label 3.75 kg/ha)"). Anything else — a rate
// per kg of seed, per litre of water, per plant, a choice between two products, a bare "50 g" —
// is left exactly as written: it is never guessed. The unit is kept as the rule wrote it; no
// unit is converted. Nothing here is crop-specific.

export interface PerAcreQuantity {
  min: number;
  /** Equal to min when the rule gives one value. */
  max: number;
  /** The unit exactly as the rule wrote it (case kept). */
  unit: string;
}

const NUM = String.raw`(\d+(?:\.\d+)?)`;
const PER_ACRE = new RegExp(String.raw`^\s*${NUM}(?:\s*(?:-|–|—|to)\s*${NUM})?\s*([A-Za-z]+)\s*(?:/|per)\s*acre\b`, "i");

/** The opening "<quantity> <unit> per acre" of a dose text, or null when the text is anything else. */
export function parsePerAcreQuantity(text: unknown, allowedUnits: readonly string[]): PerAcreQuantity | null {
  const m = PER_ACRE.exec(String(text ?? ""));
  if (!m) return null;
  const unit = m[3];
  if (!allowedUnits.some((u) => u.toLowerCase() === unit.toLowerCase())) return null;
  const min = Number(m[1]);
  const max = m[2] != null ? Number(m[2]) : min;
  if (!Number.isFinite(min) || !Number.isFinite(max) || min <= 0 || max < min) return null;
  return { min, max, unit };
}

/** Units in which a product dose is written (mass and volume of product). */
export const DOSE_UNITS = ["ml", "l", "litre", "litres", "liter", "liters", "g", "gm", "gram", "grams", "kg"] as const;
/** Units in which spray water is written. */
export const WATER_UNITS = ["l", "litre", "litres", "liter", "liters"] as const;

const round = (v: number): number => Number(v.toFixed(2));
const span = (q: PerAcreQuantity, areaAcres: number): string => {
  const lo = round(q.min * areaAcres), hi = round(q.max * areaAcres);
  return lo === hi ? `${lo} ${q.unit}` : `${lo} to ${hi} ${q.unit}`;
};

export interface FieldDose {
  /** One sentence for the farmer, or null when nothing could be worked out. */
  line: string | null;
  /** Why no product quantity was worked out (for the schedule's gap list); null when it was. */
  gap: string | null;
}

/**
 * The quantity of product, and of spray water when the rule gives it, for a field of the given
 * area. No area, no dose, or a dose that is not one plain quantity per acre → no line.
 */
export function fieldDose(dosePerAcre: unknown, waterPerAcre: unknown, areaAcres: number | null | undefined): FieldDose {
  const doseText = String(dosePerAcre ?? "").trim();
  if (!doseText) return { line: null, gap: null };
  const dose = parsePerAcreQuantity(doseText, DOSE_UNITS);
  if (!dose) return { line: null, gap: "rule_dose_not_one_per_acre_quantity_shown_as_written" };
  const area = Number(areaAcres);
  if (areaAcres == null || !Number.isFinite(area) || area <= 0) return { line: null, gap: "field_area_unknown_rule_dose_per_acre_only" };
  const water = parsePerAcreQuantity(waterPerAcre, WATER_UNITS);
  const acres = round(area);
  const line = `For your field of ${acres} acre${acres === 1 ? "" : "s"}: ${span(dose, area)} of the product in total${water ? `, in ${span(water, area)} of water` : ""}.`;
  return { line, gap: null };
}

/** "200 ml/acre" already says per acre; "50 g" does not. Used to word the per-acre line once. */
export function saysPerAcre(text: unknown): boolean {
  return /(?:\/|per)\s*acre\b/i.test(String(text ?? ""));
}

/**
 * Day after sowing of the schedule's expected harvest: the verified variety duration when there
 * is one; otherwise the day of the schedule's own harvest card (earliest, when there are several
 * pickings); null when the schedule has neither.
 */
export function expectedHarvestDay(durationDays: number | null | undefined, tasks: ReadonlyArray<{ task_type: string; days_from_sowing: number }>): number | null {
  if (durationDays != null && Number(durationDays) > 0) return Number(durationDays);
  const days = tasks.filter((t) => t.task_type === "harvest").map((t) => Number(t.days_from_sowing)).filter((d) => Number.isFinite(d) && d > 0);
  return days.length ? Math.min(...days) : null;
}
