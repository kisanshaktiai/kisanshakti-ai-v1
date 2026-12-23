/**
 * CHANGE LOG
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/agents__biological-state.md; no code changed.
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { resolvePath, comparePredicate } from '../decision/hypothesis-evaluator.ts';

export interface BiologicalState {
  readonly is_locked: true;
  readonly version: 'v1';
  readonly built_at: string;                // ISO timestamp

  readonly land_id: string;
  readonly crop_code: string | null;
  readonly crop_variety: string | null;
  // v6 — cultivation_method carried through from `crop_schedules` via
  readonly cultivation_method: string | null;

  readonly growth_stage: string | null;     // canonical label (e.g. TILLERING)
  readonly stage_code:   string | null;     // ontology code
  readonly stage_uuid:   string | null;
  // v6 — resolved_stage is an alias for `growth_stage` exposed under the
  readonly resolved_stage: string | null;
  // v6 — stage_source labels the authority behind the stage decision. Mirror
  readonly stage_source: string;

  readonly das: number | null;              // days after sowing (authoritative)
  // days AFTER TRANSPLANT — distinct clock from DAS (differs by nursery age).
  readonly dat: number | null;
  readonly gdd_accumulated: number | null;
  readonly sowing_date: string | null;      // ISO yyyy-mm-dd

  readonly confidence: number;              // 0..1
  readonly source: string;                  // 'phenology_ssot' | ...
  readonly resolver_version: string | null;

  // PATCH v4-P1 — Predicted-stage confidence (0..1). Starts at `confidence`
  readonly predicted_stage_confidence: number;

  // PATCH v4-P1 — Biological CONSTRAINTS (not stages).
  readonly biological_constraints: ReadonlyArray<BiologicalConstraint>;

  // v8 (2026-08-30) — evidence contract. `authority` ranks the SOURCE CLASS behind the
  // stage (morphology > farmer_observation > sensor > thermal_model > calendar);
  // `confidence` above stays the source's OWN value. `confirmation` is the field-truth
  // status: only validated photos / farmer events can make a stage OBSERVED, and only the
  // ledger's photo contract can make it CONFIRMED. Consumers narrating the stage MUST
  // hedge anything that is not CONFIRMED.
  readonly authority: string;
  readonly confirmation: 'ESTIMATED' | 'OBSERVED' | 'CONFIRMED' | 'UNKNOWN';
  readonly evidence_conflicts: ReadonlyArray<Readonly<Record<string, unknown>>>;
  readonly evidence_sources: ReadonlyArray<string>;

  readonly raw: Readonly<Record<string, unknown>>;
}


// PATCH v4-P1 — Biological constraint DTO. `code` and `source` are opaque
export interface BiologicalConstraint {
  readonly code: string;                                     // e.g. EMERGENCE_NOT_CONFIRMED
  readonly severity: 'INFO' | 'WARN' | 'BLOCK';
  readonly evidence: Readonly<Record<string, unknown>>;
  readonly source: string;                                   // DB rule id
}

/** Graph-math weights for severity — NOT agronomy. */
const SEVERITY_WEIGHTS: Readonly<Record<'INFO' | 'WARN' | 'BLOCK', number>> = Object.freeze({
  INFO: 0,
  WARN: 0.2,
  BLOCK: 0.6,
});

function decayConfidence(base: number, cs: ReadonlyArray<BiologicalConstraint>): number {
  if (!Array.isArray(cs) || cs.length === 0) return base;
  const decay = cs.reduce((s, c) => s + (SEVERITY_WEIGHTS[c.severity as keyof typeof SEVERITY_WEIGHTS] ?? 0), 0);
  return Math.max(0, Math.min(1, base * Math.max(0, 1 - decay)));
}

export interface RawPhenologyRow {
  crop_code?: string | null;
  crop_variety?: string | null;
  /** v6 — cultivation_method from resolve_crop_phenology (crop_schedules). */
  cultivation_method?: string | null;
  growth_stage?: string | null;
  stage_code?: string | null;
  stage_uuid?: string | null;
  current_das?: number | null;
  current_dat?: number | null;
  gdd_accumulated?: number | null;
  /** v8 — resolve_crop_phenology column name for accumulated GDD (numeric; PostgREST may send a string). */
  current_gdd?: number | string | null;
  sowing_date?: string | null;
  confidence?: number | null;
  source?: string | null;
  resolver_version?: string | null;
  /** v8 — set by the phenology reconciler (v12) or parsed from resolver v10 tags. */
  authority?: string | null;
  confirmation?: string | null;
  evidence_conflicts?: ReadonlyArray<Record<string, unknown>> | null;
  evidence_sources?: ReadonlyArray<string> | null;
  [k: string]: unknown;
}


// Build an immutable BiologicalState from the phenology resolver row.
export function buildBiologicalState(
  landId: string,
  phenology: RawPhenologyRow | null | undefined,
  biologicalConstraints: ReadonlyArray<BiologicalConstraint> = [],
): BiologicalState | null {
  if (!phenology) return null;

  const baseConfidence = typeof phenology.confidence === 'number' ? phenology.confidence : 0;
  const constraints: ReadonlyArray<BiologicalConstraint> = Object.freeze(
    (biologicalConstraints ?? []).map((c) =>
      Object.freeze({
        code: String(c.code),
        severity: (c.severity === 'BLOCK' || c.severity === 'WARN' ? c.severity : 'INFO') as
          | 'INFO' | 'WARN' | 'BLOCK',
        evidence: Object.freeze({ ...(c.evidence ?? {}) }),
        source: String(c.source ?? 'db_rule'),
      }),
    ),
  );

  const stageSource = String(phenology.source ?? 'phenology_ssot');
  const cultivationMethod = phenology.cultivation_method
    ? String(phenology.cultivation_method).toLowerCase()
    : null;

  // FIX C1 (2026-07-28): removed setActiveCultivationMethod call —

  // v8 — evidence contract (reconciler value first, resolver v10 tags second, never a guess)
  const evidenceSources: ReadonlyArray<string> = Object.freeze(
    Array.isArray(phenology.evidence_sources)
      ? phenology.evidence_sources.map((t) => String(t))
      : [],
  );
  const tagValue = (prefix: string): string | null => {
    const hit = evidenceSources.find((t) => t.startsWith(prefix));
    return hit ? hit.slice(prefix.length) : null;
  };
  const authority = String(phenology.authority ?? tagValue('authority:') ?? 'unknown').toLowerCase();
  const confirmationRaw = String(phenology.confirmation ?? tagValue('confirmation:') ?? 'UNKNOWN').toUpperCase();
  const confirmation = (confirmationRaw === 'ESTIMATED' || confirmationRaw === 'OBSERVED' || confirmationRaw === 'CONFIRMED'
    ? confirmationRaw
    : 'UNKNOWN') as 'ESTIMATED' | 'OBSERVED' | 'CONFIRMED' | 'UNKNOWN';
  const evidenceConflicts: ReadonlyArray<Readonly<Record<string, unknown>>> = Object.freeze(
    (Array.isArray(phenology.evidence_conflicts) ? phenology.evidence_conflicts : []).map((c) =>
      Object.freeze({ ...(c ?? {}) })),
  );

  const state: BiologicalState = {
    is_locked: true,
    version: 'v1',
    built_at: new Date().toISOString(),

    land_id: landId,
    crop_code:    phenology.crop_code    ?? null,
    crop_variety: phenology.crop_variety ?? null,
    cultivation_method: cultivationMethod,

    growth_stage:  phenology.growth_stage ?? null,
    stage_code:    phenology.stage_code   ?? null,
    stage_uuid:    phenology.stage_uuid   ?? null,
    resolved_stage: phenology.growth_stage ?? null,
    stage_source:  stageSource,

    das: typeof phenology.current_das === 'number' ? phenology.current_das : null,
    dat: typeof phenology.current_dat === 'number' ? phenology.current_dat : null,
    // v8 wiring fix: the resolver row exposes GDD as `current_gdd`; `gdd_accumulated` only
    // exists on reconciler-shaped rows. Accept both so the locked state stops reporting null
    // GDD for every land that has one (orchestrator reads state.gdd_accumulated for GDD).
    gdd_accumulated:
      typeof phenology.gdd_accumulated === 'number' ? phenology.gdd_accumulated
      : (typeof phenology.current_gdd === 'number' ? phenology.current_gdd
      : (phenology.current_gdd !== null && phenology.current_gdd !== undefined && Number.isFinite(Number(phenology.current_gdd))
          ? Number(phenology.current_gdd) : null)),
    sowing_date: phenology.sowing_date ?? null,

    confidence: baseConfidence,
    source: stageSource,
    resolver_version: phenology.resolver_version ?? null,

    predicted_stage_confidence: decayConfidence(baseConfidence, constraints),
    biological_constraints: constraints,

    authority,
    confirmation,
    evidence_conflicts: evidenceConflicts,
    evidence_sources: evidenceSources,

    raw: Object.freeze({ ...phenology }),
  };

  // GRAPH_NODE_TRACE — BIO_STATE (single line at lock time)
  try {
    // eslint-disable-next-line no-console
    console.log(
      `[GRAPH_NODE_TRACE][bio-lock] node=BIO_STATE ` +
        JSON.stringify({
          crop: state.crop_code,
          variety: state.crop_variety,
          cultivation_method: state.cultivation_method,
          das: state.das,
          gdd: state.gdd_accumulated,
          biological_stage: state.growth_stage,
          resolved_stage: state.resolved_stage,
          stage_code: state.stage_code,
          stage_uuid: state.stage_uuid,
          stage_source: state.stage_source,
          source: state.source,
          resolver_version: state.resolver_version,
          confidence: state.confidence,
          predicted_stage_confidence: state.predicted_stage_confidence,
          authority: state.authority,
          confirmation: state.confirmation,
          evidence_conflicts: state.evidence_conflicts.length,
          constraints: constraints.map((c) => `${c.code}(${c.severity})`),
        }),
    );
  } catch {/* trace must not throw */}


  return Object.freeze(state);
}

// Returns true when the landContext carries a locked BiologicalState.
export function isBiologicalStateLocked(landContext: unknown): boolean {
  if (!landContext || typeof landContext !== 'object') return false;
  const bs = (landContext as Record<string, unknown>).biological_state as
    | BiologicalState
    | undefined;
  return !!(bs && bs.is_locked === true);
}

// Fail-fast guard for code paths that MUST run before the biological state
export function assertBiologicalStateUnlocked(landContext: unknown, site: string): void {
  if (isBiologicalStateLocked(landContext)) {
    throw new Error(
      `[BIO_STATE_INVARIANT] Attempted mutation at "${site}" after biological_state was locked. ` +
        `Only resolve_crop_phenology() may set growth_stage. Remove this write.`,
    );
  }
}

// Log-only helper used at competing writer sites (GDD engine, reconcilers,
export function blockStageWriteIfLocked(
  landContext: unknown,
  site: string,
  attemptedStage: string | null | undefined,
): boolean {
  if (!isBiologicalStateLocked(landContext)) return false;
  const bs = (landContext as Record<string, unknown>).biological_state as BiologicalState;
  console.warn(
    `[BIO_STATE_WRITE_BLOCKED] site=${site} attempted=${attemptedStage ?? 'null'} ` +
      `locked_stage=${bs.growth_stage} source=${bs.source} v=${bs.resolver_version}`,
  );
  return true;
}

// v5-P8 — Biological Constraint Producer (DB-driven, crop-agnostic)
export async function evaluateBiologicalConstraints(
  supabase: any,
  canonicalDraft: unknown,
  cropCode: string | null | undefined,
  traceId?: string | null,
): Promise<BiologicalConstraint[]> {
  const trace = traceId ?? `bio_${Date.now()}`;
  const emitted: BiologicalConstraint[] = [];
  const matchedRules: string[] = [];

  try {
    let q = supabase
      .from('decision_rules')
      .select('id, rule_id, crop_code, conditions_json')
      .eq('category', 'BIOLOGICAL_CONSTRAINT')
      .eq('is_active', true)
      .or('scope.eq.global,scope.is.null'); // FIX-7 (P1-8)
    if (cropCode) q = q.or(`crop_code.eq.${cropCode},crop_code.is.null`);
    else          q = q.is('crop_code', null);

    const { data: rows, error } = await q;
    if (error) {
      console.warn(`[BIO_CONSTRAINT_GRAPH] query_error trace=${trace} msg=${error.message}`);
      return [];
    }

    for (const r of (rows ?? [])) {
      const cj = r?.conditions_json ?? {};
      const code = cj.constraint_code ?? cj.code ?? null;
      const rawSev = String(cj.severity ?? 'INFO').toUpperCase();
      const severity: 'INFO' | 'WARN' | 'BLOCK' =
        rawSev === 'BLOCK' || rawSev === 'WARN' ? rawSev : 'INFO';
      const canonical = cj.canonical && typeof cj.canonical === 'object' ? cj.canonical : null;
      if (!code || !canonical) continue;

      const evidence: Record<string, unknown> = {};
      let allPass = true;
      for (const [path, expected] of Object.entries(canonical)) {
        const actual = resolvePath(canonicalDraft, path);
        const pass = comparePredicate(actual, expected);
        evidence[path] = actual;
        if (!pass) { allPass = false; break; }
      }
      if (!allPass) continue;

      const ruleId = String(r.rule_id ?? r.id ?? 'db_rule');
      matchedRules.push(ruleId);
      emitted.push({
        code: String(code),
        severity,
        evidence,
        source: ruleId,
      });
    }
  } catch (e) {
    console.warn(`[BIO_CONSTRAINT_GRAPH] threw trace=${trace} err=${(e as Error).message}`);
    return [];
  }

  console.log(
    `[BIO_CONSTRAINT_GRAPH] trace=${trace} crop=${cropCode ?? 'null'} ` +
      `constraints_count=${emitted.length} matched_rules=[${matchedRules.join(',')}]`,
  );

  return emitted;
}

