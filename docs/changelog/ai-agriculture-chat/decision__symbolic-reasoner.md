# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/decision/symbolic-reasoner.ts`

Moved out of the source file on 2026-12-12, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-09-04 — P0 F14 PRECONDITION FIX (live-trace verified, ai_decision_log land
 *     30197c15: HYP_RICE_LODGING_001 served RICE_STRESS_CYCLONE_RECOVERY_001 whose
 *     conditions_json.trigger='cyclone_passed' was stripped as metadata):
 *     (a) `trigger` / `context` are no longer METADATA_KEYS. A value that is a
 *         registered observation_master code is evaluated exactly like an
 *         `observations:` any-of (evidence → context token → FAIL). An unregistered
 *         value (909/962 rows live, e.g. 'cyclone_passed', 'spray_request') keeps
 *         today's behaviour but is reported in `unresolved_preconditions` and logged
 *         `[TRIGGER_UNREGISTERED]`.
 *     (b) decision_rules.uncertainty_handling_mode (DB-owned, previously read by no
 *         runtime file) is honoured when a rule matched with unresolved
 *         preconditions: block_action / request_more_data ⇒ withheld (reported in
 *         `precondition_blocked`); monitor_only / allow_with_warning / NULL ⇒ fires
 *         with `unresolved_preconditions` attached. No default policy invented.
 *     (c) 2026-09-05 correction: block gates (rule_intent='block', is_safety_block, action_type
 *         'block') are never withheld — under uncertainty the block is the safe outcome.
 *   2026-09-03 — SERVABILITY GATE (live-DB verified): loadAuthorizedRules
 *     previously filtered decision_rules on is_active + deprecated_at only;
 *     254 active-but-not-farmer-servable rows (chemical rules missing dose /
 *     PHI / expert approval, restricted/banned products) were reachable via
 *     hypothesis_rule_mapping and the function runs on the service role, so
 *     RLS never applied. Query now requires is_farmer_servable=true OR
 *     rule_intent='block' OR is_safety_block=true. No agronomy added — the
 *     predicate is the DB's own generated column.
 *   2026-08-27 — P0 FINAL PRODUCTION FIX: graph-authorized execution only.
 *     (1) AUTHORITY: `executeRules()` no longer loads/evaluates the full crop
 *         `decision_rules` corpus. It evaluates ONLY rule_ids explicitly
 *         authorized by the surviving hypothesis→rule graph passed in
 *         `options.graph_authorization` (hypothesis_rule_mapping edges of
 *         surviving hypotheses). No graph edge ⇒ rule cannot fire. Stage,
 *         DAS, NDVI, weather, soil, IOM candidate space and similarity never
 *         authorize a rule. `loadRulesForContext`, the tiered
 *         `applyObservationLayerFilter` widening (tier 0→5, "never collapse to
 *         zero"), observation-metadata DiagBoost and the 5-min crop rule
 *         cache are REMOVED.
 *     (2) EVIDENCE GATE: `facts.all_observations` is rebuilt from
 *         `options.evidence` = CONFIRMED ∪ trusted PERCEIVED codes only.
 *         IOM/CANDIDATE/INFERRED/SYNTHETIC codes, `primary_symptom` and
 *         `user_query` are never evidence. Evidence count 0 ⇒ no rule, no
 *         diagnosis, `clarification_only=true`.
 *     (3) FUZZY DISABLED: `allowFuzzyMatch` is forced false for final rule
 *         execution; `urgencyOverride` never enables fuzzy matching.
 *         `evaluatePartialMatch` is REMOVED.
 *     (4) CONDITION SEMANTICS: `all` = every condition passes; `any` = at
 *         least one; observation = exact canonical evidence match (no token /
 *         substring / query matching); numeric threshold = exact operator;
 *         unknown / non-evaluable condition = FAIL; empty or non-symbolic
 *         conditions = NO MATCH. The `metConditions/totalConditions >= 0.6`
 *         scoring is REMOVED. Soft-pass contextual keys (`no_*`, `normal_*`,
 *         `context`, `stress`, `irrigation_system`, ...) no longer pass
 *         silently.
 *         A rule additionally FIRES ONLY IF at least one satisfied condition is
 *         an exact evidence match (`evidence_anchored`); context-only rules
 *         (stage/DAS/NDVI/weather/soil) never fire even when graph-authorized.
 *     (5) `mapToSymbolicFact` no longer derives NDVI bands, soil sufficiency
 *         thresholds, soil moisture from rainfall, or critical stage from a
 *         hardcoded stage list; it reads `landState.derived.*` SSOT values or
 *         returns UNKNOWN.
 *     (9) 2.4.0 — EVIDENCE CLASS FROM observation_master ONTOLOGY (live-DB verified
 *         2026-08-27: 2,576 rows; is_farmer_observable=false on 332 rows such as
 *         fertilizer_schedule / irrigation_planning / crop_management which are
 *         intent-mapped context tokens; is_diagnostic is a confidence flag, NOT an
 *         evidence flag — e.g. stem_rot_present is is_diagnostic=false yet
 *         is_farmer_observable=true).
 *         • Every observation code referenced by a rule condition is resolved
 *           against observation_master (utils/db-ssot/observation-index cache):
 *             is_farmer_observable=false  ⇒ CONTEXT_TOKEN  — can never be farmer
 *               evidence; satisfied ONLY by the turn's intent-derived context
 *               tokens (`options.context_tokens`, CANDIDATE authority, filtered
 *               to observable=false here).
 *             is_farmer_observable=true|null, or code unknown / index cold
 *                                         ⇒ FARMER_EVIDENCE — satisfied ONLY by
 *               trusted evidence (CONFIRMED / PERCEIVED). Fail-closed.
 *           `can_generate_question` is never consulted for execution.
 *         • `classifyRuleEvidenceRequirement()` now returns `evidence_class`
 *           (FARMER_EVIDENCE | CONTEXT_TOKEN | NONE). A rule whose observation
 *           conditions reference only context tokens is not skipped when
 *           trusted evidence=0; it fires iff the token is present for the turn
 *           and all other exact conditions pass, under graph authorization.
 *         • Result reports `observation_index` (ACTIVE|UNAVAILABLE) and
 *           `context_token_count`.
 *     (8) 2.3.0 — OBSERVATION IS OPTIONAL (route by DB rule contract):
 *         • The unconditional `evidence=0 ⇒ no decision` gate and the
 *           unconditional `!evidence_anchored ⇒ refuse` gate are REMOVED.
 *         • `classifyRuleEvidenceRequirement(rule)` (exported, generic,
 *           data-driven — no crop/category/intent strings):
 *             a) required_observation_category non-empty  ⇒ OBSERVATION_REQUIRED
 *             b) conditions_json has an explicit observation key
 *                (observations/observation/symptom/primary_symptom/
 *                required_symptoms) or a boolean/string observation
 *                assertion                                    ⇒ OBSERVATION_REQUIRED
 *             c) otherwise                                   ⇒ CONTEXT_SUFFICIENT
 *         • OBSERVATION_REQUIRED rules fire only with an exact trusted-evidence
 *           anchor; with evidence=0 they are SKIPPED (counted in
 *           `observation_required_skipped`) and `clarification_only` stays true
 *           when nothing else fired. CONTEXT_SUFFICIENT rules fire on exact
 *           context conditions alone, still ONLY under graph authorization.
 *         • New exact context conditions (schema field mapping, not agronomy):
 *           `cultivation_method` (string|array, vs landState.crop
 *           .cultivation_method), `das_range {min,max}`, `das_min`, `das_max`,
 *           `weather {temp_min,temp_max,humidity_min,humidity_max}`. Any other
 *           sub-key ⇒ FAIL. `context` joins `trigger` as authoring metadata
 *           (live DB: 64/168 rice rules carry free-text `context`).
 *     (7) 2.2.0 — post-review hardening:
 *         • `deriveTrustedEvidence()` is now the single exported contract for
 *           what may become rule evidence: CONFIRMED (any source) + EXTRACTED
 *           ONLY when its provenance is a deterministic farmer-text extractor
 *           (allowlist DB-overridable via system_config
 *           `trusted_perceived_sources`). LLM-sourced EXTRACTED, INFERRED,
 *           SYNTHETIC and CANDIDATE never enter evidence.
 *         • FiredRule carries `hypothesis_ids[]` (all surviving hypotheses
 *           that map to the rule), not just the first edge seen.
 *         • Result reports `taxonomy_guard` = ACTIVE | UNAVAILABLE so a cold
 *           DB-taxonomy cache is visible instead of silently degrading.
 *         • Confidence aggregation / tie-break numbers are declared as
 *           ENGINE policy (not agronomy) and are DB-overridable via
 *           system_config `symbolic_reasoner_engine_policy`.
 *     (6) ZERO AGRONOMIC CONSTANTS IN CODE (2.1.0): removed the in-code
 *         humidity/temperature/soil-moisture flag thresholds, the hardcoded
 *         CATEGORY_PRIORITY authority ordering (now decision_rules
 *         .data_authority_rank DESC, priority DESC), the NDVIGuard intent
 *         list, the 'nutrition' category exclusion and the nutrition
 *         arbitration gates (in-code marker sets). Boolean weather/soil flag
 *         keys are NON-EVALUABLE ⇒ FAIL; rules express thresholds numerically
 *         in conditions_json (e.g. `humidity: ">80"`, `rainfall_24h_mm: ">5"`).
 *         The only remaining restriction gate is the DB-taxonomy BioticGuard.
 *   2026-07-29 10:55 UTC — PHASE 0′ STEP 4: removed hardcoded BIOTIC_OBS_KEYS
 *     and the inline abiotic-category list from the BioticGuard. Rule class now
 *     resolves via utils/db-driven-taxonomies.ts (decision_rules
 *     .biological_group) and observation class via observation_master
 *     .semantic_class after alias canonicalization (exact match, no substring).
 *     Guard degrades to NO FILTER when the taxonomy cache is unloaded.
 *
 * VERSION: 2.0.0 - Graph-Authorized Execution
 */
```

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

```text
 * 2026-12-25 UTC — loadAuthorizedRules reads decision_rules through the same two filters as the other lanes (data/rule-repository.ts
 *   SERVABILITY_OR and phiInvariantOr). Before this the graph lane had no waiting-period filter, so a product rule withheld by the
 *   snapshot and by the direct lane could still be loaded here.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 1036, above: `if (PRECONDITION_TOKEN_KEYS.has(key)) {`

```text
      // PRECONDITION TOKEN KEYS (F14) — trigger/context. Registered observation codes are
      // evaluated exactly like `observations:` (any-of; evidence → context token → FAIL).
      // Unregistered values keep legacy metadata behaviour but are reported upstream.
```

### Line 1009, above: `const DIRECT_BOOLEAN_FACTS: Record<string, (f: SymbolicFact) => boolean | null> = {`

```text
    // Boolean facts that are directly measured/authoritative (no threshold in code).
    // Every other boolean weather/soil flag key (high_humidity, low_temperature,
    // soil_moisture_low, …) is NON-EVALUABLE ⇒ FAIL; express it numerically.
```

### Line 939, above: `let evidenceAnchored = false;`

```text
    // evidence_anchored: at least one satisfied condition was an EXACT match against
    // gated evidence (all_observations). Context-only matches (stage / DAS / NDVI /
    // weather / soil) never anchor a rule — spec P0 §1.
```

### Line 931, above: `evaluateConditionsJson(`

```text
  // ─────────────────────────────────────────────────────────────────────────
  // (4) CONDITION SEMANTICS — exact, fail-closed
  // ─────────────────────────────────────────────────────────────────────────
```

### Line 891, above: `.or(SERVABILITY_OR)`

```text
        // SERVABILITY GATE (2026-09-03): the DB computes is_farmer_servable
        // (active ∧ not deprecated ∧ not banned/restricted ∧ chemical rows
        // need dose + PHI + expert_approved). Only servable rows may become a
        // recommendation; block rows (rule_intent='block' / is_safety_block)
        // stay loaded because a banned-chemical block is non-servable by
        // construction and must still be able to block.
```

### Line 757, above: `const isBlockGate = rule.rule_intent === 'block' || rule.is_safety_block === true`

```text
          // Block gates (rule_intent='block' / is_safety_block / action_type='block') are the fail-safe
          // side of uncertainty: withholding them would REMOVE a spray/PHI/re-entry block, which inverts
          // block_action. They fire as before, flagged. Live 2026-09-05: 75 of 105 withheld rules were gates.
```

### Line 748, above: `const unresolvedPre: string[] = match.unresolved_preconditions ?? [];`

```text
        // UNCERTAINTY POLICY (F14) — decision_rules.uncertainty_handling_mode is the rule's own
        // instruction for unproven context. Applied only when the match left a precondition
        // token unresolved. No mode / other modes ⇒ fire, flagged.
```

### Line 737, above: `if (needsFarmerEvidence && !match.evidence_anchored) {`

```text
        // FARMER_EVIDENCE rules must be anchored to an exact trusted-evidence match;
        // CONTEXT_TOKEN rules must be anchored to an intent-derived context token;
        // CONTEXT_SUFFICIENT rules fire on exact context conditions alone.
```

### Line 609, above: `private gateEvidence(evidence: EvidenceInput | null | undefined): string[] {`

```text
  // ─────────────────────────────────────────────────────────────────────────
  // EVIDENCE GATE — CONFIRMED ∪ trusted PERCEIVED only
  // ─────────────────────────────────────────────────────────────────────────
```

### Line 566, above: `private resolveAuthorization(`

```text
  // ─────────────────────────────────────────────────────────────────────────
  // AUTHORIZATION — hypothesis→rule graph is the ONLY authority
  // ─────────────────────────────────────────────────────────────────────────
```

### Line 500, above: `export function deriveTrustedEvidence(`

```text
// ─────────────────────────────────────────────────────────────────────────────
// TRUSTED EVIDENCE CONTRACT — the ONLY way observations become rule evidence.
// Pure function; the orchestrator calls it after the observation bridge.
//   confirmed : CONFIRMED authority, any source (tap / photo / direct statement)
//   perceived : EXTRACTED authority whose `source` is in the trusted allowlist
//   never     : INFERRED, SYNTHETIC, CANDIDATE, or EXTRACTED from an LLM source
// Codes are returned post-bridge canonical and restricted to observation_master
// (`knownCanonical`) when that set is supplied.
// ─────────────────────────────────────────────────────────────────────────────
```

### Line 348, above: `let evidenceClass: RuleEvidenceClass = 'NONE';`

```text
  // Evidence class from observation_master: any FARMER_EVIDENCE / UNKNOWN code ⇒ farmer evidence
  // is mandatory (fail-closed). Only when EVERY referenced code is a context token is the
  // rule satisfiable by intent-derived context.
```

### Line 296, above: `export function resolveObservationCodeClass(code: unknown, lookup: ObservationLookup = DB_OBSERVATION_LOOKUP):`

```text
/**
 * Evidence class of ONE observation code, from observation_master ONLY.
 *   is_farmer_observable === false ⇒ CONTEXT_TOKEN (intent/context marker, never farmer evidence)
 *   true / null                    ⇒ FARMER_EVIDENCE
 *   index cold or code unknown     ⇒ UNKNOWN (callers treat as FARMER_EVIDENCE — fail-closed)
 */
```

### Line 76, above: `trusted_perceived_sources: ['OBSERVATION_KEYS_INDUCTION', 'LANGUAGE_INDUCTION', 'STATED_SIGN_GROUNDER'],`

```text
  // Deterministic farmer-text extractors only (see orchestrator authority tags).
  // LLM_SEMANTIC_EXTRACTOR / EVIDENCE_LOSS_RECOVERY / IOM_* are intentionally absent.
  // 2026-12-26 — STATED_SIGN_GROUNDER added: a sign the farmer's own message states. The model only
  // proposes it; agents/stated-sign-grounder.ts accepts it only when the code is one of the crop's own
  // sign nodes in the database and the quoted words are really in the farmer's message.
```

### Line 39, above: `export interface EnginePolicy {`

```text
// ─────────────────────────────────────────────────────────────────────────────
// ENGINE POLICY (NOT agronomic knowledge). These govern how the engine
// aggregates DB-owned rule confidence_score values and breaks ties. They are
// DB-overridable via system_config key `symbolic_reasoner_engine_policy`
// (JSON object with the same keys). Nothing here can authorize a rule.
// ─────────────────────────────────────────────────────────────────────────────
```
