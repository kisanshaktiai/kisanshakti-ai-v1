/**
 * Fertilizer recommendation row selection — pure, no DB access, no agronomic numbers.
 *
 * 2026-11-12 — surgical fix. The previous eligibility filter required (a) the land's soil class to
 * equal the row's class as a raw string and (b) the row's free-text cultivation_context to CONTAIN
 * the farmer's method code. Live data: soil tests store "moderate" while every recommendation row
 * says "medium", and contexts read "kharif" / "rabi" / "suru plant crop" — so no row was ever
 * eligible and no schedule carried a fertilizer programme.
 *
 * Rules implemented here:
 *  - The approved state recommendation is the default when no soil test exists. It is labelled as
 *    such (basis + gap); it is never silently presented as soil-test based.
 *  - A soil test changes the dose ONLY by selecting a row authored for that fertility class.
 *    No adjustment factor is computed here.
 *  - Region is a hard gate: a row written for another region is never used.
 *  - A context is a hard gate only when it NAMES a different cultivation method or crop cycle
 *    (vocabulary supplied by the caller from the DB masters). Any other context wording is kept
 *    and reported so an agronomist can structure it.
 *
 * 2026-12-20 — water regime. A state recommendation prints separate doses for irrigated and rainfed
 * crops (wheat, Maharashtra: 120:60:40 irrigated, 40:20:0 rainfed). The selection did not know the
 * land's regime, so two approved rows for one crop and state were told apart by row id only.
 *  - When the land's regime is known (lands.water_source -> water_sources.is_irrigated), the row
 *    written for that regime is used; failing that, a row that names no regime.
 *  - Only when the crop has neither is the other regime's row used, as before this change, and
 *    the mismatch is reported as a gap so the missing dose can be loaded.
 *  - When the land's regime is not known, a row that names no regime is preferred; if the best rows
 *    name different regimes, no row is selected (the dose is not guessed).
 *  - Two best rows that still tie with different doses are reported as a gap, never hidden.
 *
 * 2026-12-20 — sowing class. A state recommendation also prints a separate dose for a late-sown
 * crop. The class of the sowing date (generator/sowing-window.ts) is ranked exactly like the water
 * regime, one level below it: the row written for the crop's own sowing class, then a row that
 * names no class, then (reported) a row written for another class.
 *
 * 2026-12-20 — season and variety. Some crops have a dose per planting season (sugarcane in
 * Maharashtra: adsali, pre-seasonal and suru) and a separate dose for one variety (25 per cent
 * more for one sugarcane variety). Both use the same three levels as the water regime:
 *  - season: a context that names a season of the DB season vocabulary (scope_vocabulary) —
 *    ranked below the water regime and above the variety, so a dose of another season is never
 *    preferred because it happens to be written for the land's variety;
 *  - variety: fertilizer_recommendation_master.variety_id against the schedule's variety.
 * A row of another season or another variety is used only when the crop has nothing else, and
 * is then reported. Nothing here is crop-specific.
 */

export interface FertilizerRow {
  id: string;
  region_code?: string | null;
  /** The agricultural university that published the row; null when written for the whole region. */
  university_code?: string | null;
  soil_fertility_class?: string | null;
  cultivation_context?: string | null;
  [key: string]: unknown;
}

export interface FertilizerSelectionContext {
  regionCode: string | null;
  /** The agricultural university responsible for the land's district, or null when not known. */
  universityCode?: string | null;
  /** Raw fertility class from the latest soil test, or null when there is no test. */
  soilFertilityClass: string | null;
  /** The farmer's method lineage: selected method, stage-clock method, parent methods. */
  methodCodes: string[];
  cropCycle: string | null;
  /** Every active cultivation method code (cultivation_method_master). */
  methodVocabulary: string[];
  /** Every crop cycle this crop's stage graph defines (crop_stage_master.crop_cycle). */
  cycleVocabulary: string[];
  /** The land's water regime ("irrigated" | "rainfed"), or null when the land's water source is not known. */
  waterRegime?: string | null;
  /** The class of the sowing date ("early" | "timely" | "late"), or null when it is not known. */
  sowingClass?: string | null;
  /** The season of the crop's sowing window (a scope_vocabulary season code), or null when not known. */
  season?: string | null;
  /** Every season code of the DB season vocabulary (scope_vocabulary, domain season). */
  seasonVocabulary?: string[];
  /** The schedule's variety (master_products id), or null. */
  varietyId?: string | null;
}

export type FertilizerBasis = "soil_test_class_matched" | "state_recommended_dose";

export interface FertilizerSelection<R extends FertilizerRow> {
  row: R;
  basis: FertilizerBasis;
  gaps: string[];
}

import { universityTier } from "../db/university-scope.ts";

const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
const words = (v: unknown) => norm(v).replace(/[_\-/]+/g, " ").replace(/\s+/g, " ").trim();

/** Spellings of the three soil-test fertility classes. Vocabulary only — no thresholds. */
const FERTILITY_SYNONYMS: Record<string, string> = {
  low: "low", poor: "low", deficient: "low",
  medium: "medium", moderate: "medium", med: "medium", average: "medium",
  high: "high", rich: "high", sufficient: "high",
};

export function normalizeFertilityClass(value: unknown): string | null {
  const key = words(value).replace(/^very\s+/, "");
  return FERTILITY_SYNONYMS[key] ?? null;
}

/** Spellings of the two water regimes (the classes of crop_sowing_window.water_regime). Vocabulary only. */
const WATER_REGIME_SYNONYMS: Record<string, string> = {
  irrigated: "irrigated",
  rainfed: "rainfed", "rain fed": "rainfed",
};

export function normalizeWaterRegime(value: unknown): string | null {
  return WATER_REGIME_SYNONYMS[words(value)] ?? null;
}

/** Spellings of the sowing-date classes (the classes of crop_sowing_window.window_class). Vocabulary only. */
const SOWING_CLASS_SYNONYMS: Record<string, string> = {
  "early sown": "early", "early sowing": "early",
  "timely sown": "timely", "timely sowing": "timely",
  "late sown": "late", "late sowing": "late",
};

const containsPhrase = (haystack: string, phrase: string) =>
  !!phrase && new RegExp(`(?:^|[^a-z0-9])${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:$|[^a-z0-9])`).test(haystack);

/** Method codes / cycles the context text names (DB vocabulary only). */
function namedTerms(context: string, vocabulary: string[]): string[] {
  const out: string[] = [];
  for (const term of vocabulary) {
    const phrase = words(term);
    if (!phrase || phrase === "any" || phrase === "universal") continue;
    if (containsPhrase(context, phrase)) out.push(norm(term));
  }
  return out;
}

/** Water regimes the row's context text names (empty when it names none). */
export function namedWaterRegimes(row: FertilizerRow): string[] {
  const context = words(row.cultivation_context);
  if (!context) return [];
  const out = new Set<string>();
  for (const [phrase, regime] of Object.entries(WATER_REGIME_SYNONYMS)) if (containsPhrase(context, phrase)) out.add(regime);
  return [...out];
}

/** Sowing-date classes the row's context text names (empty when it names none). */
export function namedSowingClasses(row: FertilizerRow): string[] {
  const context = words(row.cultivation_context);
  if (!context) return [];
  const out = new Set<string>();
  for (const [phrase, cls] of Object.entries(SOWING_CLASS_SYNONYMS)) if (containsPhrase(context, phrase)) out.add(cls);
  return [...out];
}

/** Season codes of the DB vocabulary that the row's context text names (the wildcard is not a season). */
export function namedSeasons(row: FertilizerRow, seasonVocabulary: string[] | undefined): string[] {
  const context = words(row.cultivation_context);
  if (!context) return [];
  const codes = [...new Set((seasonVocabulary ?? []).map(norm).filter((c) => c && c !== "all"))]
    // Longest first, so "late kharif" is not also read as "kharif".
    .sort((a, b) => b.length - a.length);
  const out: string[] = [];
  let rest = ` ${context} `;
  for (const code of codes) {
    const phrase = ` ${words(code)} `;
    if (rest.includes(phrase)) { out.push(code); rest = rest.split(phrase).join(" | "); }
  }
  return out;
}

export function contextVerdict(row: FertilizerRow, ctx: FertilizerSelectionContext): "conflict" | "match" | "neutral" {
  const context = words(row.cultivation_context);
  if (!context) return "neutral";
  const mine = new Set(ctx.methodCodes.map(norm).filter(Boolean));
  const methods = namedTerms(context, ctx.methodVocabulary);
  // "direct seeded dry" also contains "direct seeded": a named method conflicts only when
  // NONE of the named methods belongs to the farmer's own method lineage.
  if (methods.length && !methods.some((m) => mine.has(m))) return "conflict";
  const cycle = norm(ctx.cropCycle);
  const cycles = namedTerms(context, ctx.cycleVocabulary);
  if (cycles.length && cycle && cycle !== "universal" && !cycles.includes(cycle)) return "conflict";
  return methods.length || (cycles.length && cycles.includes(cycle)) ? "match" : "neutral";
}

export function selectFertilizerRow<R extends FertilizerRow>(
  rows: R[],
  ctx: FertilizerSelectionContext,
): FertilizerSelection<R> | null {
  const region = norm(ctx.regionCode);
  const landClass = normalizeFertilityClass(ctx.soilFertilityClass);
  const candidates = rows
    .filter((r) => !norm(r.region_code) || (!!region && norm(r.region_code) === region))
    .map((r) => ({ row: r, verdict: contextVerdict(r, ctx), rowClass: normalizeFertilityClass(r.soil_fertility_class), regimes: namedWaterRegimes(r), sowingClasses: namedSowingClasses(r), seasons: namedSeasons(r, ctx.seasonVocabulary), variety: norm(r.variety_id) }))
    .filter((c) => c.verdict !== "conflict");
  if (!candidates.length) return null;

  const regime = normalizeWaterRegime(ctx.waterRegime);
  const sowingClass = norm(ctx.sowingClass);
  const season = norm(ctx.season);
  const variety = norm(ctx.varietyId);
  const rank = (c: typeof candidates[number]) =>
    (landClass && c.rowClass === landClass ? 2048 : 0) +
    // A row written for the land's own water regime outranks a row that names none, which
    // outranks a row written for the other regime. With the regime unknown, the row that names
    // none is the general one.
    (regime ? (c.regimes.includes(regime) ? 1024 : c.regimes.length ? 0 : 512) : (c.regimes.length ? 0 : 1024)) +
    // The same three levels for the season, then for the variety.
    (season ? (c.seasons.includes(season) ? 256 : c.seasons.length ? 0 : 128) : (c.seasons.length ? 0 : 256)) +
    (variety ? (c.variety === variety ? 64 : c.variety ? 0 : 32) : (c.variety ? 0 : 64)) +
    // The same three levels for the class of the sowing date, one level below the water regime.
    (sowingClass ? (c.sowingClasses.includes(sowingClass) ? 16 : c.sowingClasses.length ? 0 : 8) : (c.sowingClasses.length ? 0 : 16)) +
    (c.verdict === "match" ? 4 : 0) +
    (norm(c.row.region_code) ? 2 : 0) +
    // 2026-12-24: among rows that fit the land's context equally, the land's own agricultural
    // university's row first, then a row written for the whole state, then another university's.
    // Below every context level above, so a programme of the wrong water regime, season or
    // variety is never preferred because of who published it.
    (universityTier(c.row, ctx.universityCode) === "own" ? 0.5 : universityTier(c.row, ctx.universityCode) === "shared" ? 0.25 : 0) +
    // With no class match, prefer the row with no class or the general (medium) row over a
    // low/high-specific row: a class-specific dose is never the default.
    (!c.rowClass || c.rowClass === "medium" ? 1 : 0);
  const ordered = [...candidates].sort((a, b) => rank(b) - rank(a) || String(a.row.id).localeCompare(String(b.row.id)));
  const best = ordered[0];
  const tied = ordered.filter((c) => rank(c) === rank(best));
  // Rows that fit the land's context equally, whoever published them (the university level is the
  // fraction of the rank): the two checks below are about the context, so the publisher of a row
  // never settles an unknown water regime or season.
  const contextTied = ordered.filter((c) => Math.floor(rank(c)) === Math.floor(rank(best)));
  // Regime unknown and the best rows are written for different regimes: the dose is not guessed.
  if (!regime && new Set(contextTied.map((c) => [...c.regimes].sort().join("+"))).size > 1) return null;
  // The same for the season: not known, and the best rows are written for different seasons.
  if (!season && new Set(contextTied.map((c) => [...c.seasons].sort().join("+"))).size > 1) return null;

  const gaps: string[] = [];
  if (regime && best.regimes.length && !best.regimes.includes(regime))
    gaps.push(`fertilizer_dose_written_for_other_water_regime:${best.regimes.join("+")}->${regime}`);
  if (sowingClass && best.sowingClasses.length && !best.sowingClasses.includes(sowingClass))
    gaps.push(`fertilizer_dose_written_for_other_sowing_class:${best.sowingClasses.join("+")}->${sowingClass}`);
  if (season && best.seasons.length && !best.seasons.includes(season))
    gaps.push(`fertilizer_dose_written_for_other_season:${best.seasons.join("+")}->${season}`);
  if (best.variety && best.variety !== variety)
    gaps.push(`fertilizer_dose_written_for_other_variety:${best.variety}`);
  const dose = (r: FertilizerRow) => [r.n_kg_ha, r.p2o5_kg_ha, r.k2o_kg_ha].map((v) => String(v ?? "")).join(":");
  if (new Set(tied.map((c) => dose(c.row))).size > 1) gaps.push(`fertilizer_rows_tied_selected_by_row_id:${tied.length}`);
  const classMatched = !!landClass && best.rowClass === landClass;
  // A row written for low or high fertility is not a general recommendation.
  if (!classMatched && best.rowClass && best.rowClass !== "medium") return null;
  if (!classMatched) {
    if (!ctx.soilFertilityClass) gaps.push("fertilizer_state_recommendation_no_soil_test");
    else if (!landClass) gaps.push(`fertilizer_soil_class_unrecognised:${norm(ctx.soilFertilityClass)}`);
    else gaps.push(`fertilizer_not_adjusted_for_soil_class:${landClass}`);
  }
  if (best.verdict === "neutral" && words(best.row.cultivation_context))
    gaps.push(`fertilizer_context_unstructured:${words(best.row.cultivation_context)}`);
  return { row: best.row, basis: classMatched ? "soil_test_class_matched" : "state_recommended_dose", gaps };
}
