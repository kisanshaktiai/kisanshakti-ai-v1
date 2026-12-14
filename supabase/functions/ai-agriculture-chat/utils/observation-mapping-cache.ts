/**
 * ═══════════════════════════════════════════════════════════════════════════
 * OBSERVATION MAPPING CACHE — DB-backed SSOT for intent → observations
 * ═══════════════════════════════════════════════════════════════════════════
 * CHANGE LOG
 *   2026-07-09 10:35 UTC — SCOPE-AWARE REFACTOR. The cache no longer collapses
 *     `intent_observation_mapping` down to `intent_code`. It now retains the
 *     full 4-dimensional row set (crop_code, growth_stage, das_min, das_max,
 *     assertion_strength, confidence_rank) and applies scope at lookup time.
 *
 *     Previously `getObservationsForIntent(intent)` returned the UNION of
 *     every crop / stage / DAS row for that intent, which put wrong-crop
 *     observation codes (brinjal, chilli, onion, cotton, sugarcane, …) on
 *     screen for a rice land at DAS=31 stage=transplanting.
 *
 *     Fail-closed: an out-of-scope lookup returns an empty entry. There is
 *     NO fallback to the unscoped union anywhere.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * SSOT: `public.intent_observation_mapping` joined against
 * `public.observation_master` for the modal `affected_plant_part` per intent.
 *
 * CONTRACT (2030 Neuro-Symbolic Brain):
 *  - Loaded ONCE per edge request boot by `orchestrator.ts` alongside
 *    `StageKnowledgeCache.loadStageKnowledge`.
 *  - Consumers call `getObservationsForIntent(intentCode, scope)` where
 *    `scope = { crop_code, growth_stage, das }` from the frozen
 *    BiologicalState / canonical land context.
 *  - Cache MISS or empty scope-filtered result → returns an empty entry —
 *    caller MUST log `[OBS_MAPPING_CACHE_MISS]` and produce NO observation
 *    codes. NEVER fall back to hardcoded agronomy or unscoped unions.
 *
 * FILTER POLICY:
 *  - Row filter:      `is_active=true`
 *  - Assertion order: LITERAL > STRONG_HYPOTHESIS > DIFFERENTIAL
 *  - Crop scope:      cropCode.toLowerCase() ∪ 'all' ∪ 'universal'
 *  - Stage scope:     normalizeStageForDB(stage) ∪ 'all'
 *  - DAS scope:       das === null OR das_min ≤ das ≤ das_max
 *  - Dedup by `observation_code` — keep row with best (lowest) rank
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { normalizeStageForDB } from './stage-normalizer.ts';
import { canonicalObsCode, canonicalCropCode } from './canonical-code.ts';

interface IOMRow {
  intent_code: string;
  crop_code: string | null;
  growth_stage: string | null;
  das_min: number | null;
  das_max: number | null;
  observation_code: string;
  assertion_strength: string | null;
  confidence_rank: number | null;
  cultivation_method?: string | null;
}

interface ObsMasterRow {
  observation_code: string;
  affected_plant_part: string | null;
}

import {
  loadObservationSource,
  observationMasterRows,
} from './db-ssot/observation-source.ts';
import { getObservationIntent, listActiveIntentCodes } from './db-ssot/observation-index.ts';

export interface IntentMappingScope {
  crop_code?: string | null;
  growth_stage?: string | null;
  das?: number | null;
  cultivation_method?: string | null;   // NEW — field lane from crop_schedules SSOT
}

export interface IntentMappingEntry {
  observation_codes: string[];       // deduped, ordered by assertion + rank
  modal_affected_part: string | null; // DB-derived from filtered subset
  source_rows: number;
}

interface Cache {
  loadedAt: number;
  /** intent_code → all curated rows for that intent (raw, 4-D). */
  rowsByIntent: Map<string, IOMRow[]>;
  /** observation_code → modal affected_plant_part (from observation_master). */
  partByObservationCode: Map<string, string>;
}

const EMPTY_ENTRY: IntentMappingEntry = Object.freeze({
  observation_codes: Object.freeze([]) as unknown as string[],
  modal_affected_part: null,
  source_rows: 0,
});

const ASSERTION_PRIORITY: Record<string, number> = {
  LITERAL: 0,
  STRONG_HYPOTHESIS: 1,
  DIFFERENTIAL: 2,
};

let cache: Cache | null = null;
const TTL_MS = 10 * 60 * 1000;

// ── CULTIVATION LANE HIERARCHY (DB-SSOT) ─────────────────────────────────────
// `cultivation_method_master.parent_method_code` is the ONLY authority on lane
// ancestry (sri → transplanted, direct_seeded_dry → direct_seeded, …). Nothing
// about lanes is hardcoded here.
const laneParent = new Map<string, string | null>();
const laneWildcards = new Set<string>();
let laneLoadedAt = 0;

async function loadCultivationLanes(supabase: any): Promise<void> {
  if (laneLoadedAt && Date.now() - laneLoadedAt < TTL_MS) return;
  try {
    const { data, error } = await supabase
      .from('cultivation_method_master')
      .select('method_code, parent_method_code, is_wildcard');
    if (error) throw new Error(error.message);
    const rows = (data as any[] | null) ?? [];
    if (rows.length === 0) return;
    laneParent.clear();
    laneWildcards.clear();
    for (const r of rows) {
      const code = String(r?.method_code ?? '').trim().toLowerCase();
      if (!code) continue;
      const parent = r?.parent_method_code ? String(r.parent_method_code).trim().toLowerCase() : null;
      laneParent.set(code, parent);
      if (r?.is_wildcard === true) laneWildcards.add(code);
    }
    laneLoadedAt = Date.now();
    console.log(`[LANE_MASTER] loaded methods=${laneParent.size} wildcards=${laneWildcards.size}`);
  } catch (e) {
    console.warn('[LANE_MASTER] cultivation_method_master load failed', (e as Error).message);
  }
}

/** Lane + all its ancestors (via parent_method_code). Empty when no lane known. */
function resolveLaneChain(cultivationMethod?: string | null): Set<string> {
  const out = new Set<string>();
  let m: string | null = cultivationMethod ? String(cultivationMethod).trim().toLowerCase() : null;
  let guard = 0;
  while (m && !out.has(m) && guard++ < 16) {
    out.add(m);
    m = laneParent.get(m) ?? null;
  }
  return out;
}

/**
 * FIX 5 (2026-08-29) — shared cultivation-method eligibility test.
 * Semantics mirror decision/context-rule-selector.ts `cultivationMatches`
 * (FIX 6 fail-closed convention) and reuse the DB-SSOT lane hierarchy loaded
 * from cultivation_method_master, so sri → transplanted and
 * direct_seeded_dry → direct_seeded resolve without anything hardcoded.
 *
 *   empty / null list          → PASS (rule is universal)
 *   list has universal token   → PASS
 *   list has a DB wildcard     → PASS
 *   method unresolved          → BLOCK (fail-closed; the rule names methods)
 *   otherwise                  → PASS iff laneChain(method) intersects list
 */
const CULTIVATION_UNIVERSAL = ['universal', 'all', 'any', '*'];

export function cultivationLaneMatches(
  applicable: unknown,
  cultivationMethod?: string | null,
): boolean {
  const list = Array.isArray(applicable)
    ? applicable.map((m) => String(m ?? '').trim().toLowerCase()).filter(Boolean)
    : [];
  if (list.length === 0) return true;
  if (list.some((m) => CULTIVATION_UNIVERSAL.includes(m) || laneWildcards.has(m))) return true;
  const method = cultivationMethod ? String(cultivationMethod).trim().toLowerCase() : '';
  if (!method) return false;
  const chain = resolveLaneChain(method);
  return list.some((m) => chain.has(m));
}

export async function loadObservationMapping(supabase: any): Promise<void> {
  const now = Date.now();
  // Lane master is cheap and independently TTL-gated; keep it warm even when
  // the IOM cache is still fresh.
  await loadCultivationLanes(supabase);
  if (cache && now - cache.loadedAt < TTL_MS) return;

  // Paginate IOM to bypass the PostgREST 1000-row cap — 13k+ rows expected.
  // Pages are fetched CONCURRENTLY (bounded) after an exact count; ordering is
  // preserved by writing each page into its slot. Same rows, same order.
  const iom: IOMRow[] = [];
  const PAGE = 1000;
  const COLS = 'intent_code, crop_code, growth_stage, das_min, das_max, observation_code, assertion_strength, confidence_rank, cultivation_method';
  const base = () => supabase
    .from('intent_observation_mapping')
    .select(COLS)
    .eq('is_active', true)
    .order('intent_code', { ascending: true })
    .order('confidence_rank', { ascending: true, nullsFirst: false });
  try {
    let total = -1;
    try {
      const { count, error } = await supabase
        .from('intent_observation_mapping')
        .select(COLS, { count: 'exact', head: true })
        .eq('is_active', true);
      if (error) throw new Error(error.message);
      total = Number(count ?? 0);
    } catch (e) {
      console.warn('[OBS_MAPPING_CACHE] count failed — serial fallback', (e as Error).message);
    }

    const fetchPage = async (offset: number): Promise<IOMRow[] | null> => {
      const { data, error } = await base().range(offset, offset + PAGE - 1);
      if (error) {
        console.warn(`[OBS_MAPPING_CACHE] intent_observation_mapping paged select error @${offset}:`, error.message);
        return null;
      }
      return (data as IOMRow[] | null) ?? [];
    };

    if (total < 0) {
      for (let offset = 0; ; offset += PAGE) {
        const rows = await fetchPage(offset);
        if (rows === null) break;
        iom.push(...rows);
        if (rows.length < PAGE) break;
      }
    } else {
      const offsets: number[] = [];
      for (let o = 0; o < total; o += PAGE) offsets.push(o);
      const pages: (IOMRow[] | null)[] = new Array(offsets.length).fill(null);
      let next = 0;
      const worker = async () => {
        for (;;) {
          const i = next++;
          if (i >= offsets.length) return;
          pages[i] = await fetchPage(offsets[i]);
        }
      };
      await Promise.all(Array.from({ length: Math.min(6, offsets.length) }, worker));
      for (const p of pages) if (p) iom.push(...p);
    }
  } catch (e) {
    console.warn('[OBS_MAPPING_CACHE] IOM load failed', e);
  }

  // P0-A.1: affected_plant_part now comes from the shared single-read
  // observation_master source instead of chunked `.in()` re-reads.
  const partByCode = new Map<string, string>();
  try {
    await loadObservationSource(supabase);
    for (const r of observationMasterRows()) {
      if (r?.observation_code && r.affected_plant_part) {
        partByCode.set(String(r.observation_code).toLowerCase(), r.affected_plant_part);
      }
    }
  } catch (e) {
    console.warn('[OBS_MAPPING_CACHE] observation_master enrichment failed', e);
  }

  // Group rows by intent (raw — no scope collapse).
  const rowsByIntent = new Map<string, IOMRow[]>();
  for (const r of iom) {
    const key = String(r.intent_code || '').toUpperCase();
    if (!key || !r.observation_code) continue;
    let bucket = rowsByIntent.get(key);
    if (!bucket) {
      bucket = [];
      rowsByIntent.set(key, bucket);
    }
    bucket.push(r);
  }

  cache = {
    loadedAt: now,
    rowsByIntent,
    partByObservationCode: partByCode,
  };
  console.log(
    `[OBS_MAPPING_CACHE] loaded iom_rows=${iom.length} intents=${rowsByIntent.size} obs_with_part=${partByCode.size}`
  );
}

// DB-backed intent → observations lookup — SCOPE-AWARE.
export function getObservationsForIntent(
  intentCode: string,
  scope?: IntentMappingScope,
): IntentMappingEntry {
  if (!cache) return EMPTY_ENTRY;
  const key = String(intentCode || '').toUpperCase();
  if (!key) return EMPTY_ENTRY;

  const rows = cache.rowsByIntent.get(key);
  if (!rows || rows.length === 0) return EMPTY_ENTRY;

  const cropRaw = canonicalCropCode(scope?.crop_code);
  const cropAllowed = new Set<string>();
  if (cropRaw) cropAllowed.add(cropRaw);
  cropAllowed.add('all');
  cropAllowed.add('universal');

  const stageAllowed = new Set<string>(['all']);
  if (scope?.growth_stage) {
    // 2026-12-14 — read with the crop: the crop's own stage chain decides the name (fix 3).
    const s = normalizeStageForDB(String(scope.growth_stage), cropRaw || null, scope?.cultivation_method ?? null).toLowerCase();
    if (s) stageAllowed.add(s);
  }

  const das = typeof scope?.das === 'number' && isFinite(scope!.das!) ? scope!.das! : null;

  // Lane allow-set: the caller's lane plus every ancestor from the DB master.
  // Empty = no lane known → do not filter (fail-open, matching crop/stage).
  const laneAllowed = resolveLaneChain(scope?.cultivation_method);
  if (laneAllowed.size > 0) for (const w of laneWildcards) laneAllowed.add(w);

  // Dedup by observation_code; keep best row (lowest assertion priority, then
  // lowest confidence_rank).
  const bestByCode = new Map<string, IOMRow>();
  for (const r of rows) {
    const rowCrop = canonicalCropCode(r.crop_code);
    if (rowCrop && !cropAllowed.has(rowCrop)) continue;

    const rowStage = String(r.growth_stage || 'all').trim().toLowerCase();
    if (!stageAllowed.has(rowStage)) continue;

    if (das != null) {
      const lo = typeof r.das_min === 'number' ? r.das_min : 0;
      const hi = typeof r.das_max === 'number' ? r.das_max : 9999;
      if (das < lo || das > hi) continue;
    }

    // Lane scoping. NULL cultivation_method = applies to every lane.
    // If the caller supplied no lane we do NOT filter (fail-open), matching the
    // existing crop/stage behaviour.
    const rowLane = r.cultivation_method ? String(r.cultivation_method).toLowerCase() : null;
    if (rowLane && laneAllowed.size > 0 && !laneAllowed.has(rowLane)) continue;

    const code = canonicalObsCode(r.observation_code);
    if (!code) continue;

    const strength = String(r.assertion_strength || 'DIFFERENTIAL').toUpperCase();
    const rowPriority = ASSERTION_PRIORITY[strength] ?? 3;
    const rowRank = typeof r.confidence_rank === 'number' ? r.confidence_rank : 999;

    const prev = bestByCode.get(code);
    if (!prev) {
      bestByCode.set(code, r);
      continue;
    }
    const prevPriority = ASSERTION_PRIORITY[String(prev.assertion_strength || 'DIFFERENTIAL').toUpperCase()] ?? 3;
    const prevRank = typeof prev.confidence_rank === 'number' ? prev.confidence_rank : 999;
    if (rowPriority < prevPriority || (rowPriority === prevPriority && rowRank < prevRank)) {
      bestByCode.set(code, r);
    }
  }

  if (bestByCode.size === 0) {
    console.log(
      `[OBS_MAPPING_SCOPE] intent=${key} crop=${cropRaw || 'null'} ` +
      `stage=${scope?.growth_stage ?? 'null'} das=${das ?? 'null'} lane=${scope?.cultivation_method ?? 'null'} returned=0`
    );
    return EMPTY_ENTRY;
  }

  const ordered = Array.from(bestByCode.values()).sort((a, b) => {
    const pa = ASSERTION_PRIORITY[String(a.assertion_strength || 'DIFFERENTIAL').toUpperCase()] ?? 3;
    const pb = ASSERTION_PRIORITY[String(b.assertion_strength || 'DIFFERENTIAL').toUpperCase()] ?? 3;
    if (pa !== pb) return pa - pb;
    const ra = typeof a.confidence_rank === 'number' ? a.confidence_rank : 999;
    const rb = typeof b.confidence_rank === 'number' ? b.confidence_rank : 999;
    return ra - rb;
  });

  const observation_codes = ordered.map((r) => r.observation_code);

  // Modal affected_plant_part across the filtered subset only.
  const partCounts = new Map<string, number>();
  for (const code of observation_codes) {
    const part = cache.partByObservationCode.get(code.toLowerCase());
    if (part) partCounts.set(part, (partCounts.get(part) ?? 0) + 1);
  }
  let modal: string | null = null;
  let modalCount = 0;
  for (const [p, c] of partCounts) {
    if (c > modalCount) { modal = p; modalCount = c; }
  }

  console.log(
    `[OBS_MAPPING_SCOPE] intent=${key} crop=${cropRaw || 'null'} ` +
    `stage=${scope?.growth_stage ?? 'null'} das=${das ?? 'null'} lane=${scope?.cultivation_method ?? 'null'} returned=${observation_codes.length}`
  );

  return {
    observation_codes,
    modal_affected_part: modal,
    source_rows: observation_codes.length,
  };
}

export function isObservationMappingLoaded(): boolean {
  return !!cache && cache.rowsByIntent.size > 0;
}

/** Test-only cache reset. */
export function __resetObservationMappingCache(): void {
  cache = null;
}

/**
 * P0-B.1 — DB-SSOT crop scope for intents.
 * Returns the set of intent codes that have at least one active
 * `intent_observation_mapping` row applicable to `cropCode`. Rows with a NULL
 * crop_code are crop-agnostic and therefore eligible for every crop.
 * Returns null when the cache is cold (caller must not filter in that case).
 */
export function getIntentCodesForCrop(cropCode?: string | null): Set<string> | null {
  // 2026-12-14 — the crop scope is observation_intent_master.applicable_crops (null or empty = every crop).
  // intent_observation_mapping only says which cards an intent shows; read as the crop authority it hid weeds
  // from 9 of 12 crops and let cotton-only intents through for wheat (audit 13 Dec, B1).
  const codes = listActiveIntentCodes();
  if (codes.length === 0) return null;   // observation-index cold → caller fails open
  const crop = String(cropCode || '').trim().toLowerCase();
  const out = new Set<string>();
  for (const intent of codes) {
    const row = getObservationIntent(intent);
    if (!row) continue;
    const crops = Array.isArray(row.applicable_crops)
      ? row.applicable_crops.map((c) => String(c ?? '').trim().toLowerCase()).filter(Boolean)
      : [];
    if (crops.length === 0 || (!!crop && crops.includes(crop))) out.add(intent);
  }
  return out.size > 0 ? out : null;
}

/**
 * 2026-12-07 — true when `intent_observation_mapping` holds at least one active row written for
 * this crop itself (not a crop-agnostic row). Returns null when the cache is cold.
 * A crop with no rows of its own is a crop the table has not been filled for yet; the crop-agnostic
 * rows alone must not be read as "these are the only question types that apply to this crop".
 */
export function hasCropSpecificIntentRows(cropCode?: string | null): boolean | null {
  if (!cache) return null;
  const crop = String(cropCode || '').trim().toLowerCase();
  if (!crop) return false;
  for (const [, rows] of cache.rowsByIntent) {
    for (const r of rows) {
      if (r.crop_code != null && String(r.crop_code).trim().toLowerCase() === crop) return true;
    }
  }
  return false;
}

/**
 * Intents eligible for a given cultivation lane.
 * Reads observation_intent_master.cultivation_method_applicable via the
 * observation-index cache. '{any}' (is_wildcard) is always eligible.
 * Returns null if the intent cache is cold, so callers can fail open.
 */
export function getIntentCodesForLane(cultivationMethod?: string | null): Set<string> | null {
  const laneChain = resolveLaneChain(cultivationMethod);
  if (laneChain.size === 0) return null;

  const out = new Set<string>();
  let sawIntentRow = false;
  // 2026-12-14 — every active intent, not only intents that have card-mapping rows (an intent with no rows,
  // such as fruit drop, was dropped whenever the land's lane was known; audit 13 Dec, B1).
  for (const intent of listActiveIntentCodes()) {
    const row = getObservationIntent(intent);
    if (!row) continue;
    sawIntentRow = true;
    const applicable = Array.isArray(row.cultivation_method_applicable)
      ? row.cultivation_method_applicable
      : null;
    // No curated array = unscoped intent, eligible everywhere.
    if (!applicable || applicable.length === 0) { out.add(intent); continue; }
    let eligible = false;
    for (const raw of applicable) {
      const v = String(raw ?? '').trim().toLowerCase();
      if (!v) continue;
      if (laneWildcards.has(v) || v === 'any' || laneChain.has(v)) { eligible = true; break; }
    }
    if (eligible) out.add(intent);
  }
  if (!sawIntentRow) return null;   // observation-index cold → fail open
  return out.size > 0 ? out : null;
}
