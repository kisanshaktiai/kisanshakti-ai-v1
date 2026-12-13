/**
 * The label uses of a crop-protection product, read out of the catalogue's `dosage_instructions` text.
 *
 * The CIB&RC import writes one line per crop in a fixed shape:
 *   `Rice (Paddy) - Green leaf hopper, Gall midge: 800 - 1000 ml of product per ha; dilution water (L per ha, as printed): 500 - 1000;
 *    active ingredient (g per ha, as printed): 200 - 250; waiting period (days): 14`
 * Read as one paragraph this is a table in a row, and translating it keeps it a table. Here each part is taken
 * out on its own, so the screen can show a card per crop: what it kills, how much, in how much water, and how
 * long to wait before harvest.
 *
 * Nothing is guessed. A line is a card only when every part reads cleanly; any other line (spray concentration,
 * drone dosing, seed treatment, a free-text dose written by a tenant) is returned in `other` exactly as stored,
 * so no dose information is dropped. Numbers are never translated and never leave this module changed, except
 * the per-acre figures, which are worked out from the per-hectare label dose and rounded (see `perAcre`).
 */

export type DoseUnit = 'ml' | 'g' | 'kg' | 'l';
/** `hi` is null for a single value. */
export interface Range { lo: number; hi: number | null }

export interface LabelUse {
  /** the crop as printed */
  crop: string;
  /** what the label says it works against, as printed, in label order */
  pests: string[];
  /** the dose of product per hectare, as printed */
  amount: Range;
  unit: DoseUnit;
  /** litres of spray water per hectare, as printed */
  water: Range | null;
  /** days to wait between the last application and harvest */
  waitDays: number | null;
  /** the catalogue's own caution for this line (for example that the unit was not printed), as written */
  note: string | null;
}

export interface LabelUses {
  uses: LabelUse[];
  /** lines that are not a clean per-crop use, exactly as stored */
  other: string[];
  /** the date the registered-uses list is dated, as printed (dd.mm.yyyy) */
  asOf: string | null;
}

const NUMBER = '(\\d+(?:\\.\\d+)?)';
const DASH = '[-–—]';
const HEADER = /^(?:CIB&RC\s+)?registered uses\b.*:$/i;
const USE = /^(.+?):\s+([^;]+?)\s*;\s*dilution water \(L per ha, as printed\):\s*([^;]*?)\s*;\s*active ingredient \(g per ha, as printed\):\s*([^;]*?)\s*;\s*waiting period \(days\):\s*([^;[]*?)\s*(?:\[([^\]]*)\])?\s*$/;
const DOSE = new RegExp(`^${NUMBER}\\s*(?:${DASH}\\s*${NUMBER})?\\s*(ml|grams?|gms?|g|kgs?|ltr|lt|litres?|liters?|l)\\.?(?:\\s+of\\s+product\\s+per\\s+ha)?$`, 'i');
const WATER = new RegExp(`^${NUMBER}\\s*(?:${DASH}\\s*${NUMBER})?\\s*(?:ltr|lt|litres?|liters?|l)?\\.?$`, 'i');
const WAIT = /^(\d+)$/;

const unitOf = (raw: string): DoseUnit => {
  const u = raw.toLowerCase();
  if (u === 'ml') return 'ml';
  if (/^(g|gm|gms|gram|grams)$/.test(u)) return 'g';
  if (/^kgs?$/.test(u)) return 'kg';
  return 'l';
};

const rangeOf = (lo: string, hi: string | undefined): Range => ({ lo: Number(lo), hi: hi == null || hi === '' ? null : Number(hi) });

/** Splits on commas that are not inside brackets: "Aphids (Aphis gossipy), Jassids" -> two names. */
function splitNames(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = '';
  for (const ch of text) {
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) { out.push(current); current = ''; } else current += ch;
  }
  out.push(current);
  return out.map((s) => s.trim()).filter(Boolean);
}

function readUse(line: string): LabelUse | null {
  const m = USE.exec(line);
  if (!m) return null;
  const [, head, doseText, waterText, , waitText, note] = m;
  const dash = head.indexOf(' - ');
  if (dash < 1) return null;
  const crop = head.slice(0, dash).trim();
  const pests = splitNames(head.slice(dash + 3));
  if (!crop || pests.length === 0) return null;
  const dose = DOSE.exec(doseText.trim());
  if (!dose) return null;
  let water: Range | null = null;
  const waterRaw = waterText.trim();
  if (waterRaw !== '' && waterRaw !== '-') {
    const w = WATER.exec(waterRaw);
    if (!w) return null;
    water = rangeOf(w[1], w[2]);
  }
  let waitDays: number | null = null;
  const waitRaw = waitText.trim();
  if (waitRaw !== '' && waitRaw !== '-') {
    const w = WAIT.exec(waitRaw);
    if (!w) return null;
    waitDays = Number(w[1]);
  }
  return { crop, pests, amount: rangeOf(dose[1], dose[2]), unit: unitOf(dose[3]), water, waitDays, note: note?.trim() || null };
}

/**
 * The per-crop uses in a dose text, or null when the text has none in the catalogue's shape
 * (the caller then shows the text as it did before).
 */
export function parseLabelUses(text: string | null | undefined): LabelUses | null {
  if (!text) return null;
  const uses: LabelUse[] = [];
  const other: string[] = [];
  let asOf: string | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (HEADER.test(line)) {
      asOf = asOf ?? /(\d{2}\.\d{2}\.\d{4})/.exec(line)?.[1] ?? null;
      continue;
    }
    const use = readUse(line);
    if (use) uses.push(use); else other.push(line);
  }
  return uses.length > 0 ? { uses, other, asOf } : null;
}

/** The catalogue loader's own sentence names a database column ("… see dosage_instructions"); it is not for the farmer. */
export const isLoaderNote = (description: string | null | undefined): boolean => !!description && /\bdosage_instructions\b/i.test(description);

const ACRE_IN_HECTARES = 0.40468564224;
const nearest = (v: number, step: number) => Math.round(v / step) * step;
/** Product amounts: no false precision (nearest 5 from 100, whole numbers from 10, one decimal below). */
const roundProduct = (v: number) => (v >= 100 ? nearest(v, 5) : v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
const roundWater = (v: number) => (v >= 100 ? nearest(v, 10) : Math.round(v));

export interface PerAcre { amount: Range; unit: DoseUnit; water: Range | null }

/**
 * The label's per-hectare dose worked out per acre (1 acre = 0.404686 ha) and rounded, for farmers who think in acres.
 * It is shown as "about". Not worked out when the catalogue put a caution on the line (the unit was not printed,
 * or the registered dose is not a per-hectare dose): a derived figure on top of an uncertain one is not shown.
 */
export function perAcre(use: LabelUse): PerAcre | null {
  if (use.note) return null;
  let unit = use.unit;
  let lo = use.amount.lo * ACRE_IN_HECTARES;
  let hi = use.amount.hi == null ? null : use.amount.hi * ACRE_IN_HECTARES;
  // 0.6 kg reads better as 600 g; 0.5 L as 500 ml
  if (lo < 1 && (unit === 'kg' || unit === 'l')) {
    lo *= 1000;
    hi = hi == null ? null : hi * 1000;
    unit = unit === 'kg' ? 'g' : 'ml';
  }
  const loR = roundProduct(lo);
  let hiR = hi == null ? null : roundProduct(hi);
  if (loR <= 0) return null;
  if (hiR != null && hiR <= loR) hiR = null;
  let water: Range | null = null;
  if (use.water) {
    const wl = roundWater(use.water.lo * ACRE_IN_HECTARES);
    let wh = use.water.hi == null ? null : roundWater(use.water.hi * ACRE_IN_HECTARES);
    if (wh != null && wh <= wl) wh = null;
    water = wl > 0 ? { lo: wl, hi: wh } : null;
  }
  return { amount: { lo: loR, hi: hiR }, unit, water };
}

/** "800–1000" with 0-9 digits, as the rest of the Shop shows numbers. */
export function formatRange(range: Range, language: string): string {
  const one = (n: number) => {
    try { return new Intl.NumberFormat(`${language || 'en'}-IN-u-nu-latn`, { maximumFractionDigits: 2, useGrouping: false }).format(n); } catch { return String(n); }
  };
  return range.hi == null ? one(range.lo) : `${one(range.lo)}–${one(range.hi)}`;
}
