/**
 * CHANGE LOG
 * 2026-12-14 — resolveCropStageName(): the crop's own name for a stage (an 'alias' row → the stage its
 *   canonical_stage_id points to; any other row → its own name; no row → null). Read by
 *   stage-normalizer.normalizeStageForDB so a stage is no longer renamed by one fixed map for every crop.
 * 2026-12-12 — OPEN OPERATIONS + STAGE POINTERS (active only when system_config.stage_operation_policy.enabled
 *   is true; a missing row keeps the previous behaviour): (1) request-scoped open operations
 *   (enterOpenOperations / currentOpenOperations) so a rule that names an operation (sowing, harvest ...)
 *   can match while that operation's window is open; (2) an 'alias' row is equivalent to the stage its
 *   crop_stage_master.canonical_stage_id points to, without needing a crop_stage_graph edge.
 * 2026-08-29 — FIX 2 (StageGate): stageAdjacency is built from equivalence
 *   edges only (CONCURRENT_WITH). STAGE_PRECEDES/TRIGGERS/ENABLES no longer
 *   make neighbouring stages equivalent, so a rule whose stage_applicable
 *   names the previous stage cannot pass the gate on the current one.
 * 2026-08-08 00:00 UTC — FIX 4: deterministic stage resolution. crop_stage_master
 *   is now loaded with is_active=true and a stable server-side ORDER BY, and
 *   2026-08-07 17:50 UTC — GAP C: rank axis 5 now tests stage_node_type
 *     'biological' (real DB enum) and 'alias' picks resolve to their
 *     canonical_stage_id row via the new masterById index.
 *   getStageByDAS ranks overlapping windows by a total order (lane → cycle →
 *   das_reference → non-concurrent → canonical node → narrowest span → das_min
 *   → stage_code). Emits [STAGE_RESOLUTION_DETERMINISTIC] when >1 candidate.
 * 2026-07-29 10:20 UTC — FIX C1-b: request-scoped cultivation lane via
 *   AsyncLocalStorage (`runWithCultivationLane` / `enterCultivationLane` /
 *   `currentLane`). All lookups resolve the lane from the explicit arg first,
 *   then the request store. `byCropStage` is now lane-keyed (rice DSR vs
 *   transplanted no longer collide), `getStageByDAS` lost its "first hit"
 *   branch (deterministic: exact lane → 'any' → lowest das_min, logged as
 *   [STAGE_LANE_UNKNOWN]), and `laneMatches` degrades NULL row methods to
 *   'any' so the 134 NULL-lane crop_stage_graph edges stay visible.
 * 2026-07-28 04:45 UTC — FIX C1: deleted module-scope `activeCultivationMethod`
 *   (cross-request contamination hazard). Setter/getter are deprecated stubs;
 *   stage lookups default to lane-agnostic when no explicit method is passed.
 * ═══════════════════════════════════════════════════════════════════════════

 * STAGE KNOWLEDGE CACHE — Phase E SSOT
 * ═══════════════════════════════════════════════════════════════════════════
 * Single runtime source for crop growth-stage data. Loads:
 *   - public.crop_stage_master    (DAS → stage_code, stage_category)
 *   - public.crop_stage_knowledge (per-stage agronomic knowledge)
 *
 * Replaces the hardcoded SEEDLING/VEGETATIVE/REPRODUCTIVE/MATURITY lists in
 * utils/stage-normalizer.ts. Those lists now act as a last-resort fallback
 * only when the DB rows are missing for a given crop.
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { AsyncLocalStorage } from 'node:async_hooks';



export interface StageMasterRow {
  crop_code: string;
  growth_stage: string;
  das_min?: number | null;
  das_max?: number | null;
  stage_description?: string | null;
  // v6 — cultivation_method dimension (e.g. 'direct_seeded', 'transplanted',
  cultivation_method?: string | null;
  // FIX 4 — deterministic stage resolution dimensions (DB-backed)
  crop_cycle?: string | null;
  das_reference?: string | null;
  stage_node_type?: string | null;
  is_concurrent_window?: boolean | null;
  canonical_stage_id?: string | null;
  stage_code?: string | null;
  id?: string | null;
  is_active?: boolean | null;
}


export interface StageKnowledgeRow {
  crop_code: string;
  growth_stage: string;
  critical_actions?: string[] | null;
  pest_watch?: string[] | null;
  disease_watch?: string[] | null;
  [k: string]: unknown;
}

interface StageGraphEdge {
  crop_code: string;
  from_stage: string;
  to_stage: string;
  edge_type: string;
}

interface Cache {
  loadedAt: number;
  master: StageMasterRow[];
  knowledge: StageKnowledgeRow[];
  byCropStage: Map<string, StageMasterRow>; // `${crop}|${stage}` → row
  knowledgeByCropStage: Map<string, StageKnowledgeRow>;
  // Adjacency list built from public.crop_stage_graph — SSOT for stage
  stageAdjacency: Map<string, Set<string>>;
  /** GAP C — crop_stage_master.id → row, for alias → canonical resolution. */
  masterById: Map<string, StageMasterRow>;
  /** 2026-12-12 — system_config.stage_operation_policy.enabled (missing row = false). */
  operationPolicyEnabled: boolean;
}

let cache: Cache | null = null;
const TTL_MS = 10 * 60 * 1000;

function k(crop: string, stage: string) {
  return `${(crop || '').toLowerCase()}|${(stage || '').toLowerCase()}`;
}

// FIX 2 (2026-08-29) — the ONLY crop_stage_graph edge types that assert two
// stages are biologically interchangeable for rule `stage_applicable`
// gating. Everything else in the table is ordering/causation, not identity.
const STAGE_EQUIVALENCE_EDGE_TYPES: ReadonlySet<string> = new Set(['CONCURRENT_WITH']);

/** Adjacency key — cultivation_method is part of the identity so that
 *  direct-seeded and transplanted timelines never merge into one path. */
function ak(crop: string, method: string, stage: string) {
  return `${(crop || '').toLowerCase()}|${(method || 'any').toLowerCase()}|${(stage || '').toLowerCase()}`;
}

// FIX C1 (2026-07-28): Deleted `activeCultivationMethod` module-scope state.
export function setActiveCultivationMethod(method: string | null | undefined): void {
  // Deprecated no-op — retained for API compatibility only.
  const raw = method ? String(method).toLowerCase().trim() : null;
  console.warn(
    `[STAGE_LANE_DEPRECATED] setActiveCultivationMethod called with method=${raw ?? 'null'}; ` +
    `module-scope state was removed to prevent cross-request contamination. ` +
    `Use runWithCultivationLane()/enterCultivationLane() or pass cultivationMethod ` +
    `explicitly to getStageRow/getStageByDAS/getStageFamilyFromDB instead.`,
  );
}

export function getActiveCultivationMethod(): string | null {
  // FIX C1-b: now backed by the REQUEST-SCOPED store (AsyncLocalStorage), not
  // by module-scope mutable state. Safe under concurrency.
  return currentLane();
}

// FIX C1-b (2026-07-29) — REQUEST-SCOPED CULTIVATION LANE

interface LaneStore {
  lane: string | null;
  warned: Set<string>;
}

const laneALS = new AsyncLocalStorage<LaneStore>();

function normLane(method: string | null | undefined): string | null {
  const raw = method ? String(method).trim().toLowerCase() : '';
  return raw ? raw : null;
}

/** Run `fn` with `method` as the active cultivation lane for this request. */
export function runWithCultivationLane<T>(
  method: string | null | undefined,
  fn: () => T,
): T {
  return laneALS.run({ lane: normLane(method), warned: new Set<string>() }, fn);
}

// Set the lane for the CURRENT async context onward (no callback wrapping).
export function enterCultivationLane(method: string | null | undefined): void {
  const lane = normLane(method);
  try {
    laneALS.enterWith({ lane, warned: new Set<string>() });
  } catch (e) {
    console.warn(
      `[STAGE_LANE_ENTER_FAILED] method=${lane ?? 'null'} err=${(e as Error).message} ` +
      `→ lookups fall back to lane-agnostic`,
    );
  }
}

/** The lane bound to the current request context, or null when unknown. */
export function currentLane(): string | null {
  return laneALS.getStore()?.lane ?? null;
}

// 2026-12-12 — OPEN OPERATIONS (request-scoped, same mechanism as the cultivation lane).
// An operation (sowing, transplanting, harvest ...) is not a biological stage. The database function
// public.resolve_open_operations_for_land returns the operation windows that are open on the land
// today; the orchestrator binds their names here and the rule StageGate reads them.
const openOpsALS = new AsyncLocalStorage<{ names: readonly string[] }>();

/** Bind the open operation names for the CURRENT async context onward. */
export function enterOpenOperations(names: readonly unknown[] | null | undefined): void {
  const list = Array.isArray(names)
    ? Array.from(new Set(
        names.map((n) => String(n ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_')).filter(Boolean),
      ))
    : [];
  try {
    openOpsALS.enterWith({ names: list });
  } catch (e) {
    console.warn(`[OPEN_OPERATIONS_ENTER_FAILED] err=${(e as Error).message} → no operation is treated as open`);
  }
}

/** Operation names open for the current request (empty when none or not bound). */
export function currentOpenOperations(): readonly string[] {
  return openOpsALS.getStore()?.names ?? [];
}

/** True when system_config.stage_operation_policy.enabled is true (missing row = false). */
export function isStageOperationPolicyEnabled(): boolean {
  return cache?.operationPolicyEnabled === true;
}

/** Explicit arg wins (including an explicit null); otherwise the request store. */
function resolveLane(cultivationMethod: string | null | undefined): string | null {
  if (cultivationMethod === undefined) return currentLane();
  return normLane(cultivationMethod);
}

/** Log a lane-ambiguity warning at most once per request context. */
function warnOnce(key: string, message: string): void {
  const store = laneALS.getStore();
  if (store) {
    if (store.warned.has(key)) return;
    store.warned.add(key);
  }
  console.warn(message);
}

// A stage-graph / stage-master row belongs to the requested lane when its own
function laneMatches(rowMethod: unknown, lane: string | null): boolean {
  const m = rowMethod ? String(rowMethod).toLowerCase() : 'any';
  if (!lane) return true;
  return m === lane || m === 'any';
}


export async function loadStageKnowledge(supabase: any): Promise<void> {
  const now = Date.now();
  if (cache && now - cache.loadedAt < TTL_MS) return;

  const master: StageMasterRow[] = [];
  const knowledge: StageKnowledgeRow[] = [];

  try {
    const { data, error } = await supabase
      .from('crop_stage_master')
      .select('id, crop_code, growth_stage, stage_code, stage_description, das_min, das_max, cultivation_method, crop_cycle, das_reference, stage_node_type, is_concurrent_window, canonical_stage_id, is_active')
      .eq('is_active', true)
      .order('crop_code')
      .order('das_min')
      .order('das_max')
      .order('stage_code')
      .limit(5000);

    if (error) {
      console.warn('[STAGE_KNOWLEDGE] crop_stage_master select error:', error.message);
    } else if (Array.isArray(data)) {
      master.push(...data);
    }
  } catch (e) {
    console.warn('[STAGE_KNOWLEDGE] crop_stage_master load failed', e);
  }

  try {
    const { data, error } = await supabase
      .from('crop_stage_knowledge')
      .select('*')
      .limit(5000);
    if (error) {
      console.warn('[STAGE_KNOWLEDGE] crop_stage_knowledge select error:', error.message);
    } else if (Array.isArray(data)) {
      knowledge.push(...data);
    }
  } catch (e) {
    console.warn('[STAGE_KNOWLEDGE] crop_stage_knowledge load failed', e);
  }

  // ── crop_stage_graph → adjacency (SSOT for stage families) ───────────
  // Joined against crop_stage_master to resolve UUIDs → growth_stage names.
  const stageAdjacency = new Map<string, Set<string>>();
  try {
    // Build a UUID→stage_name map first from the master rows we already have.
    const idToStage = new Map<string, { crop: string; stage: string }>();
    const { data: masterFull, error: masterErr } = await supabase
      .from('crop_stage_master')
      .select('id, crop_code, growth_stage')
      .limit(10000);
    if (masterErr) {
      console.warn('[STAGE_KNOWLEDGE] crop_stage_master id-map error:', masterErr.message);
    } else if (Array.isArray(masterFull)) {
      for (const r of masterFull) {
        if (r?.id) idToStage.set(String(r.id), {
          crop: String(r.crop_code || '').toLowerCase(),
          stage: String(r.growth_stage || '').toLowerCase(),
        });
      }
    }

    const { data: edges, error: edgeErr } = await supabase
      .from('crop_stage_graph')
      .select('crop_code, from_stage_id, to_stage_id, edge_type, cultivation_method')
      .limit(5000);
    if (edgeErr) {
      console.warn('[STAGE_KNOWLEDGE] crop_stage_graph select error:', edgeErr.message);
    } else if (Array.isArray(edges)) {
      let edgeCount = 0;
      let orderingEdgesSkipped = 0;
      for (const e of edges) {
        const crop = String(e.crop_code || '').toLowerCase();
        const from = idToStage.get(String(e.from_stage_id))?.stage;
        const to   = idToStage.get(String(e.to_stage_id))?.stage;
        if (!crop || !from || !to) continue;
        // FIX 2 (2026-08-29) — STAGE_GATE: `stageAdjacency` feeds
        // getStageFamilyFromDB / stagesEquivalentFromDB, which the rule
        // StageGate treats as *biological equivalence*. Previously EVERY edge
        // type was folded in, so an ordering edge (STAGE_PRECEDES:
        // panicle_initiation → booting) made booting ≡ panicle_initiation and
        // a rule scoped to [tillering, panicle_initiation] fired on a booting
        // crop (trace_mte7pl6m_krkiyr, RICE_NUTR_N_DEFICIT_001). Only
        // equivalence-class edges may widen a family now. Ordering/causal
        // edges (STAGE_PRECEDES, TRIGGERS, ENABLES) are still curated in the
        // DB for sequencing consumers; they simply no longer relax the gate.
        if (!STAGE_EQUIVALENCE_EDGE_TYPES.has(String(e.edge_type || '').toUpperCase())) {
          orderingEdgesSkipped++;
          continue;
        }
        const edgeMethod = e.cultivation_method
          ? String(e.cultivation_method).toLowerCase()
          : 'any';
        const keyF = ak(crop, edgeMethod, from);
        const keyT = ak(crop, edgeMethod, to);
        if (!stageAdjacency.has(keyF)) stageAdjacency.set(keyF, new Set([from]));
        if (!stageAdjacency.has(keyT)) stageAdjacency.set(keyT, new Set([to]));
        stageAdjacency.get(keyF)!.add(to);
        stageAdjacency.get(keyT)!.add(from);
        edgeCount++;
      }
      console.log(
        `[STAGE_KNOWLEDGE] crop_stage_graph equivalence_edges=${edgeCount} ` +
        `ordering_edges_skipped=${orderingEdgesSkipped} adjacency_keys=${stageAdjacency.size}`,
      );
    }
  } catch (e) {
    console.warn('[STAGE_KNOWLEDGE] crop_stage_graph load failed', e);
  }

  // 2026-12-12 — stage_operation_policy switch (missing row / read error = off = previous behaviour).
  let operationPolicyEnabled = false;
  try {
    const { data: polRow } = await supabase
      .from('system_config')
      .select('config_value')
      .eq('config_key', 'stage_operation_policy')
      .maybeSingle();
    operationPolicyEnabled = (polRow?.config_value as any)?.enabled === true;
  } catch (e) {
    console.warn('[STAGE_KNOWLEDGE] stage_operation_policy read failed', e);
  }

  // 2026-12-12 — an 'alias' row is another name of the stage it points to
  // (crop_stage_master.canonical_stage_id). The pointer is the equivalence; no crop_stage_graph edge
  // is needed. Operation rows are NOT made equivalent to anything: they match through open operations.
  if (operationPolicyEnabled) {
    const rowById = new Map<string, StageMasterRow>();
    for (const r of master) if (r?.id) rowById.set(String(r.id), r);
    let pointerPairs = 0;
    for (const r of master) {
      if (String(r.stage_node_type ?? '').toLowerCase() !== 'alias' || !r.canonical_stage_id) continue;
      const canon = rowById.get(String(r.canonical_stage_id));
      const crop = String(r.crop_code || '').toLowerCase();
      const a = String(r.growth_stage || '').toLowerCase();
      const b = String(canon?.growth_stage || '').toLowerCase();
      if (!crop || !a || !b || a === b) continue;
      const m = r.cultivation_method ? String(r.cultivation_method).toLowerCase() : 'any';
      const keyA = ak(crop, m, a);
      const keyB = ak(crop, m, b);
      if (!stageAdjacency.has(keyA)) stageAdjacency.set(keyA, new Set([a]));
      if (!stageAdjacency.has(keyB)) stageAdjacency.set(keyB, new Set([b]));
      stageAdjacency.get(keyA)!.add(b);
      stageAdjacency.get(keyB)!.add(a);
      pointerPairs++;
    }
    console.log(`[STAGE_KNOWLEDGE] alias_pointer_pairs=${pointerPairs} adjacency_keys=${stageAdjacency.size}`);
  }

  // FIX C1-b: lane-keyed index (`crop|method|stage`). The previous
  const byCropStage = new Map<string, StageMasterRow>();
  for (const r of master) {
    const m = r.cultivation_method ? String(r.cultivation_method).toLowerCase() : 'any';
    byCropStage.set(ak(r.crop_code, m, r.growth_stage), r);
  }


  const knowledgeByCropStage = new Map<string, StageKnowledgeRow>();
  for (const r of knowledge) knowledgeByCropStage.set(k(r.crop_code, r.growth_stage), r);

  // GAP C — id index so an 'alias' node can be resolved to its canonical row.
  const masterById = new Map<string, StageMasterRow>();
  for (const r of master) if (r?.id) masterById.set(String(r.id), r);

  cache = { loadedAt: now, master, knowledge, byCropStage, knowledgeByCropStage, stageAdjacency, masterById, operationPolicyEnabled };
  console.log(
    `[STAGE_KNOWLEDGE] loaded master=${master.length} knowledge=${knowledge.length} adjacency=${stageAdjacency.size}`
  );
}


export function getStageRow(
  crop: string,
  stage: string,
  cultivationMethod?: string | null,
): StageMasterRow | null {
  if (!cache) return null;
  // FIX C1-b: explicit arg wins; otherwise the REQUEST-SCOPED lane.
  const lane = resolveLane(cultivationMethod);
  const cropKey = (crop || '').toLowerCase();
  const stageKey = (stage || '').toLowerCase();

  if (lane) {
    const exact = cache.byCropStage.get(ak(cropKey, lane, stageKey));
    if (exact) return exact;
    return cache.byCropStage.get(ak(cropKey, 'any', stageKey)) ?? null;
  }

  // Lane unknown → scan master deterministically ('any' first, then lowest
  // das_min). NEVER rely on a lane-agnostic map key (that was the collision).
  let anyRow: StageMasterRow | null = null;
  let best: StageMasterRow | null = null;
  for (const r of cache.master) {
    if (r.crop_code?.toLowerCase() !== cropKey) continue;
    if (r.growth_stage?.toLowerCase() !== stageKey) continue;
    const m = r.cultivation_method ? String(r.cultivation_method).toLowerCase() : 'any';
    if (m === 'any' && !anyRow) anyRow = r;
    if (!best || (r.das_min ?? Infinity) < (best.das_min ?? Infinity)) best = r;
  }
  const picked = anyRow ?? best;
  if (picked) {
    warnOnce(
      `row:${cropKey}:${stageKey}`,
      `[STAGE_LANE_UNKNOWN] crop=${cropKey} stage=${stageKey} ` +
      `picked=${picked.growth_stage} method=${picked.cultivation_method ?? 'any'}`,
    );
  }
  return picked;
}

/**
 * 2026-12-14 — The name this crop's own stage chain gives a stage. An 'alias' row (crop_stage_master.stage_node_type)
 * is another name of the stage its canonical_stage_id points to; any other row is a stage of its own. Null when the
 * crop has no row of that name, or the cache is not loaded — the caller keeps its previous behaviour.
 */
export function resolveCropStageName(
  crop: string,
  stage: string,
  cultivationMethod?: string | null,
): string | null {
  if (!cache || !crop || !stage) return null;
  const row = getStageRow(crop, stage, cultivationMethod);
  if (!row) return null;
  if (String(row.stage_node_type ?? '').toLowerCase() === 'alias' && row.canonical_stage_id) {
    const canonical = cache.masterById.get(String(row.canonical_stage_id));
    if (canonical?.growth_stage) return String(canonical.growth_stage).toLowerCase();
  }
  return String(row.growth_stage ?? '').toLowerCase() || null;
}

export function getStageKnowledge(crop: string, stage: string): StageKnowledgeRow | null {
  if (!cache) return null;
  return cache.knowledgeByCropStage.get(k(crop, stage)) ?? null;
}


// DB-first stage category lookup. Returns null when DB has no row.
export function getStageCategoryFromDB(
  crop: string,
  stage: string
): string | null {
  const row = getStageRow(crop, stage);
  return row?.growth_stage ? row.growth_stage.toUpperCase() : null;
}

// DB-first DAS → stage lookup.
// FIX 4 (2026-08-08) — DETERMINISTIC STAGE RESOLUTION.
// Overlapping DAS windows are the norm in crop_stage_master (concurrent
// windows, multiple cycles, multiple das_reference systems). "First hit"
// ordering made the same (crop, das) resolve to different stages between
// requests. Selection is now a total order:
//   1. lane match      (exact cultivation_method > 'any')
//   2. cycle match     (explicit crop_cycle > null)
//   3. reference match (explicit das_reference > null)
//   4. NOT is_concurrent_window (primary timeline beats overlay windows)
//   5. stage_node_type === 'biological' (DB enum is
//      'biological' | 'operational' | 'alias' | 'lifecycle_variant';
//      GAP C fixed axis 5, which previously tested a value that never occurs)
//   6. narrowest DAS window (das_max - das_min)
//   7. lowest das_min
//   8. stage_code ASC (final, stable tiebreak)
export function getStageByDAS(
  crop: string,
  das: number,
  cultivationMethod?: string | null,
  opts?: { cropCycle?: string | null; dasReference?: string | null },
): StageMasterRow | null {
  if (!cache) return null;
  const cropKey = (crop || '').toLowerCase();
  const method = resolveLane(cultivationMethod);
  const cycle = opts?.cropCycle ? String(opts.cropCycle).toLowerCase() : null;
  const ref = opts?.dasReference ? String(opts.dasReference).toLowerCase() : null;

  const candidates = cache.master.filter((r) => {
    if (r.crop_code?.toLowerCase() !== cropKey) return false;
    if (!((r.das_min ?? -Infinity) <= das && (r.das_max ?? Infinity) >= das)) return false;
    const rowMethod = r.cultivation_method ? String(r.cultivation_method).toLowerCase() : 'any';
    if (method && rowMethod !== method && rowMethod !== 'any') return false;
    if (cycle && r.crop_cycle && String(r.crop_cycle).toLowerCase() !== cycle) return false;
    if (ref && r.das_reference && String(r.das_reference).toLowerCase() !== ref) return false;
    return true;
  });

  if (candidates.length === 0) return null;

  const rank = (r: StageMasterRow): number[] => {
    const rowMethod = r.cultivation_method ? String(r.cultivation_method).toLowerCase() : 'any';
    const span = (r.das_max ?? Number.MAX_SAFE_INTEGER) - (r.das_min ?? 0);
    return [
      method && rowMethod === method ? 0 : 1,
      cycle && r.crop_cycle && String(r.crop_cycle).toLowerCase() === cycle ? 0 : 1,
      ref && r.das_reference && String(r.das_reference).toLowerCase() === ref ? 0 : 1,
      r.is_concurrent_window === true ? 1 : 0,
      String(r.stage_node_type ?? 'biological').toLowerCase() === 'biological' ? 0 : 1,
      span,
      r.das_min ?? 0,
    ];
  };

  const sorted = [...candidates].sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    for (let i = 0; i < ra.length; i++) {
      if (ra[i] !== rb[i]) return ra[i] - rb[i];
    }
    return String(a.stage_code ?? a.growth_stage ?? '')
      .localeCompare(String(b.stage_code ?? b.growth_stage ?? ''));
  });

  let picked = sorted[0];

  // GAP C — an 'alias' node is a pointer, not a stage. Resolve it to the
  // canonical master row so downstream consumers never see the alias name.
  if (picked && String(picked.stage_node_type ?? '').toLowerCase() === 'alias' && picked.canonical_stage_id) {
    const canonical = cache.masterById.get(String(picked.canonical_stage_id));
    if (canonical) {
      console.log(
        `[STAGE_ALIAS_RESOLVED] alias=${picked.growth_stage} canonical=${canonical.growth_stage}`,
      );
      picked = canonical;
    }
  }

  if (candidates.length > 1) {
    warnOnce(
      `das:${cropKey}:${das}:${method ?? 'any'}`,
      `[STAGE_RESOLUTION_DETERMINISTIC] crop=${cropKey} das=${das} lane=${method ?? 'any'} ` +
      `candidates=${candidates.length} picked=${picked.growth_stage} ` +
      `stage_code=${picked.stage_code ?? 'null'} method=${picked.cultivation_method ?? 'any'} ` +
      `concurrent=${picked.is_concurrent_window === true} span=${(picked.das_max ?? 0) - (picked.das_min ?? 0)}`,
    );
  }
  return picked;
}




export function isStageKnowledgeLoaded(): boolean {
  return !!cache && cache.master.length > 0;
}

// DB-first stage family lookup — SSOT is `public.crop_stage_graph`.
export function getStageFamilyFromDB(
  crop: string,
  stage: string,
  cultivationMethod?: string | null,
): string[] | null {
  if (!cache) return null;
  // FIX C1-b: explicit arg wins; otherwise the REQUEST-SCOPED lane. Rows whose
  // own method is NULL/'any' always match (134 non-rice edges live there).
  const lane = resolveLane(cultivationMethod);

  const cropKey = (crop || '').toLowerCase();
  const stageKey = (stage || '').toLowerCase();
  const out = new Set<string>();
  for (const [key, set] of cache.stageAdjacency) {
    const [c, m, st] = key.split('|');
    if (c !== cropKey || st !== stageKey) continue;
    if (!laneMatches(m, lane)) continue;
    for (const v of set) out.add(v);
  }
  if (out.size === 0) return null;
  return Array.from(out);
}

// DB-first symmetric equivalence — true iff `b` is in the DB-curated stage
export function stagesEquivalentFromDB(
  crop: string,
  a: string,
  b: string,
  cultivationMethod?: string | null,
): boolean | null {
  if (!cache) return null;
  const aNorm = String(a || '').toLowerCase();
  const bNorm = String(b || '').toLowerCase();
  if (!aNorm || !bNorm) return null;
  if (aNorm === bNorm) return true;
  const famA = getStageFamilyFromDB(crop, aNorm, cultivationMethod);
  if (famA && famA.includes(bNorm)) return true;
  const famB = getStageFamilyFromDB(crop, bNorm, cultivationMethod);
  if (famB && famB.includes(aNorm)) return true;
  if (!famA && !famB) return null; // no DB data for this lane — signal unknown
  return false;
}
