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

// ── Intercrop: the main crop's own area ─────────────────────────────────────────────────────────
// 2026-12-24 — The schedule form lets the farmer name up to three intercrops with the share of the
// land each occupies, but the generator worked out seed, fertilizer and every dose on the whole
// land. The main crop's quantities belong to the part of the land it actually occupies.

export interface IntercropShare { cropName: string; areaPercent: number; cropVariety?: string; localizedCropName?: string }

/** The form's intercrop list, cleaned: named crops with a share above 0 and up to 100; at most three. */
export function sanitizeIntercrops(value: unknown): IntercropShare[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 3).flatMap((item: unknown) => {
    if (!item || typeof item !== "object") return [];
    const x = item as Record<string, unknown>;
    const cropName = typeof x.cropName === "string" ? x.cropName.trim().slice(0, 120) : "";
    const areaPercent = Number(x.areaPercent);
    if (!cropName || !Number.isFinite(areaPercent) || areaPercent <= 0 || areaPercent > 100) return [];
    return [{
      cropName, areaPercent,
      cropVariety: typeof x.cropVariety === "string" ? x.cropVariety.slice(0, 120) : "",
      localizedCropName: typeof x.localizedCropName === "string" ? x.localizedCropName.slice(0, 120) : "",
    }];
  });
}

export interface MainCropArea {
  /** Area under the main crop; the whole land when there is no usable intercrop share. */
  areaAcres: number | null;
  /** Share of the land under intercrops that was taken off (0 when none). */
  intercropPercent: number;
  gap: string | null;
}

/**
 * The land's area less the intercrops' shares. Shares that leave the main crop no land (100% or
 * more together) cannot be right, so the whole land is kept and the gap says so — never a guess.
 */
export function mainCropArea(landAreaAcres: number | null | undefined, intercrops: readonly IntercropShare[]): MainCropArea {
  const land = landAreaAcres != null && Number.isFinite(Number(landAreaAcres)) && Number(landAreaAcres) > 0 ? Number(landAreaAcres) : null;
  const percent = intercrops.reduce((sum, x) => sum + Number(x.areaPercent), 0);
  if (!intercrops.length || percent <= 0) return { areaAcres: land, intercropPercent: 0, gap: null };
  if (percent >= 100) return { areaAcres: land, intercropPercent: 0, gap: `intercrop_shares_leave_no_land_for_main_crop:${percent}_percent_ignored` };
  if (land == null) return { areaAcres: null, intercropPercent: percent, gap: null };
  return { areaAcres: Number((land * (1 - percent / 100)).toFixed(4)), intercropPercent: percent, gap: `main_crop_area_less_intercrop:${percent}_percent` };
}

// ── Seed treatment: a dose per kilogram of seed, for the seed this field needs ─────────────────
const PER_KG_SEED = new RegExp(String.raw`^\s*${NUM}(?:\s*(?:-|–|—|to)\s*${NUM})?\s*([A-Za-z]+)\s*(?:/|per)\s*kg\s*(?:of\s+)?seed\b`, "i");

/**
 * "3.0 g/kg seed ..." for a field that needs seedKg of seed. Only a dose that opens with one plain
 * quantity per kg of seed is multiplied; the seed quantity must be known.
 */
export function seedTreatmentDose(dosePerAcreText: unknown, seedKg: number | null | undefined): string | null {
  const m = PER_KG_SEED.exec(String(dosePerAcreText ?? ""));
  const seed = Number(seedKg);
  if (!m || seedKg == null || !Number.isFinite(seed) || seed <= 0) return null;
  const unit = m[3];
  if (!DOSE_UNITS.some((u) => u.toLowerCase() === unit.toLowerCase())) return null;
  const min = Number(m[1]), max = m[2] != null ? Number(m[2]) : min;
  if (!(min > 0) || max < min) return null;
  return `For the ${round(seed)} kg of seed this field needs: ${span({ min, max, unit }, seed)} of the product in total.`;
}

// ── Per-acre amounts written inside a rule's sentence ───────────────────────────────────────────
// 2026-12-24 — "farmyard manure at 4.0 tonnes per acre ... OR vermicompost at 2.0 tonnes per acre":
// the dose is in the rule's sentence, not in its dose column, so the card showed "per acre" only.
// Every mass or volume written per acre in the text is worked out for the field.
// 2026-12-29 — things that are put in the field one by one (traps, egg cards, insects released) are worked out too,
// rounded up to a whole number: "2 traps per acre" left the farmer to work out his own field.
const TEXT_UNITS = ["tonne", "tonnes", "t", "quintal", "quintals", "q", "kg", "g", "gm", "gram", "grams", "ml", "l", "litre", "litres", "liter", "liters"] as const;
/** Exact conversions to kg, used only to avoid writing a fraction of a tonne or quintal. */
const TO_KG: Record<string, number> = { tonne: 1000, tonnes: 1000, t: 1000, quintal: 100, quintals: 100, q: 100 };
const COUNTED = ["trap", "traps", "card", "cards", "larvae", "cocoons", "adults", "beetles", "lures"] as const;
const COUNT_IN_TEXT = new RegExp(String.raw`(?<![\d.])(\d+)(?:\s*(?:-|–|—|to)\s*(\d+))?\s+((?:[A-Za-z-]+\s+){0,5}?(${COUNTED.join("|")}))\s+per\s+acre\b`, "gi");
const IN_TEXT = new RegExp(String.raw`${NUM}(?:\s*(?:-|–|—|to)\s*${NUM})?\s*([A-Za-z]+)\s*(?:/|per)\s*acre\b`, "gi");

/**
 * One sentence giving, for each "<amount> <unit> per acre" in the text, the amount for the field.
 * Null when the area is not known or the text has no such amount.
 */
export function perAcreAmountsForField(text: unknown, areaAcres: number | null | undefined): string | null {
  const area = Number(areaAcres);
  if (areaAcres == null || !Number.isFinite(area) || area <= 0) return null;
  const parts: string[] = [];
  const seen = new Set<string>();
  for (const m of String(text ?? "").matchAll(IN_TEXT)) {
    const unit = m[3];
    if (!TEXT_UNITS.some((u) => u.toLowerCase() === unit.toLowerCase())) continue;
    const min = Number(m[1]), max = m[2] != null ? Number(m[2]) : min;
    if (!(min > 0) || max < min) continue;
    const written = `${m[1]}${m[2] != null ? ` to ${m[2]}` : ""} ${unit} per acre`;
    if (seen.has(written.toLowerCase())) continue;
    seen.add(written.toLowerCase());
    const factor = TO_KG[unit.toLowerCase()];
    const whole = { min, max, unit };
    // Less than one tonne or quintal for the field is said in kg (exact conversion).
    const forField = factor && max * area < 1 ? span({ min: min * factor, max: max * factor, unit: "kg" }, area) : span(whole, area);
    parts.push(`${written} comes to ${forField}`);
  }
  for (const m of String(text ?? "").matchAll(COUNT_IN_TEXT)) {
    const min = Number(m[1]), max = m[2] != null ? Number(m[2]) : min;
    if (!(min > 0) || max < min) continue;
    // 3.92 traps are 4 traps; a whole result (2 x 1.5) is not pushed up by the last binary digit.
    const lo = Math.ceil(round(min * area)), hi = Math.ceil(round(max * area));
    const written = `${lo === hi ? lo : `${lo} to ${hi}`} ${m[3].replace(/\s+/g, " ")}`;
    if (!parts.includes(written)) parts.push(written);
  }
  if (!parts.length) return null;
  const acres = round(area);
  return `For your field of ${acres} acre${acres === 1 ? "" : "s"}: ${parts.join("; ")}.`;
}
