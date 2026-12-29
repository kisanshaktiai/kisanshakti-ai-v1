# Archived comments - `supabase/functions/_shared/ragRetrieval.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 578, above: `export interface CitationRefs {`

```text
/**
 * Structured form of buildCitationLines (added 2026-09-04) for the chat UI's
 * collapsible references card. Same selection rules (one entry per document,
 * cited pages only, servable only, max 3). `label`/`pageWord` come from the
 * CITE_LABEL table so the app renders the farmer's language without any UI
 * string of its own; `items` carry stable ids for future deep-links.
 */
```

### Line 551, above: `export function buildCitationLines(evidence: Evidence[], language: string, used: number[] = []): string {`

```text
/**
 * Citation lines: ONE line per document, listing the pages actually cited.
 * `used` = 1-based evidence indexes referenced in the answer; when empty, all
 * evidence is listed. Only servable evidence is ever cited.
 * RESTORED 2026-09-04: the 2026-09-04 gap-gate rewrite dropped this export while
 * ai-general-chat/index.ts still imports it — the function failed at worker boot
 * ("does not provide an export named 'buildCitationLines'"), taking General chat
 * fully offline. Body is byte-identical to the pre-rewrite version (c5fe778).
 */
```

### Line 444, above: `const belowThreshold = cut.length === 0;`

```text
    // A candidate that passes the explicit gates is evidence. Do not apply a second
    // global cosine floor after this point: that previously turned valid evidence
    // into NO_EVIDENCE whenever bestSem was just below gap_semantic_score.
```

### Line 421, above: `const topLex = Math.max(0, ...candidates.map((c) => c.lex ?? 0));`

```text
    // ── Gates. Front matter never serves. With a rerank score, that score is
    //    the gate; otherwise the semantic floor or the relative lexical floor,
    //    and an identifier phrase hit always clears the lexical floor.
```

### Line 248, above: `function applyDiversity(sorted: Candidate[], maxEvidence: number, compare: (a: Candidate, b: Candidate) => num`

```text
/**
 * Per-document diversity: at most MAX_PER_DOCUMENT from any one document in
 * the cut. When that leaves the cut short, the skipped candidates fill it in
 * score order — diversity never makes the answer thinner than the corpus can
 * support.
 */
```

### Line 229, above: `function compareCandidates(a: Candidate, b: Candidate, tieBreak: boolean): number {`

```text
/**
 * Score first; when two RERANK scores are within RELATIVE_TIE, the higher
 * authority tier first. The tie rule applies only to rerank scores, which are
 * relevance in [0, 1]: RRF scores are rank-derived and adjacent ranks always
 * differ by under 2 % (1/61 vs 1/62), so on a fused order the same rule would
 * let authority swap every neighbouring pair.
 */
```

### Line 191, above: `export function queryTerms(q: string): string[] {`

```text
/**
 * Query terms for the BM25 leg. The RPC tokenises with the language-neutral
 * 'simple' configuration and weights every term by its inverse document
 * frequency, so no stop-word list is needed here: a word that appears in
 * most chunks earns almost nothing. Only the count is bounded.
 * \p{M} is part of a word: in Indic scripts the vowel signs are combining
 * marks, and splitting on them cuts every word into fragments.
 */
```

### Line 1, above: `import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.57.2';`

```text
/**
 * ragRetrieval.ts — the ONLY retrieval path for the RAG subsystem.
 *
 * Hybrid retrieval (master prompt §17, design v2 §4.3):
 *   BM25 with IDF on the query terms      (RPC rag_search_bm25)
 * + BM25 with IDF on identifiers only     (RPC rag_search_bm25, when the query names any)
 * + pgvector semantic                     (RPC rag_search_vector, only when provider available)
 * → Reciprocal Rank Fusion merge → cross-encoder rerank (when the caller asks for it)
 * → gates → per-document diversity → authority as tie-break → trust gate → evidence.
 *
 * FAILURE BEHAVIOR (§31, design v2 principle 7): a leg that fails degrades to
 * the legs that ran. If NO leg ran, or anything else throws, the result is
 * mode 'error' with evidence: [] and belowThreshold: true — the caller MUST
 * take the insufficient-evidence path in code, never let the LLM improvise.
 * ragRetrieve itself never throws.
 *
 * Every call is audit-logged to rag_retrieval_logs (§30), now including every
 * candidate considered (`candidates`), not only the survivors.
 *
 * CHANGE LOG
 * 2026-09-21 — RAG PHASE 0 (design v2 §5, defects R1–R5, S1, S4):
 *   R1  Lexical leg is BM25 with inverse document frequency (rag_search_bm25)
 *       instead of pgroonga's raw occurrence count; the in-process
 *       rerankLexical() heuristic and its stop-word list are gone with it.
 *   —   Identifiers are first-class: the caller's identifiers go to the RPC
 *       (phrase match earns their own IDF mass) and also run as a separate
 *       identifier-only leg so the identifier chunk always enters the pool.
 *   R2  No authority multiplier on the fused score. Authority is a tie-break:
 *       among candidates whose scores are within RELATIVE_TIE of each other,
 *       the higher tier wins; it never lifts a weaker match over a stronger.
 *   —   Per-document diversity: at most MAX_PER_DOCUMENT evidence per document
 *       in the cut, so one long document cannot crowd out the specific one.
 *   —   Cross-encoder reranker (rerankProvider.ts) over the top RERANK_POOL
 *       fused candidates when audit.rerank is true. The schedule path does not
 *       ask for it and keeps its latency budget. Rerank failure degrades to
 *       the fused order and is recorded in traceNote.
 *   R5  `candidates` logged: per-leg rank and score, rerank score, final score
 *       and the gate that admitted or dropped each one.
 *   S4  RagFilters.topicCodes → p_topics on every leg.
 *   S1  Errors surface as mode 'error' and are logged as such, so a database
 *       outage is never recorded as a corpus gap and the caller can tell the
 *       two apart. Candidate width is CANDIDATES_PER_LEG = 60 per leg and the
 *       evidence cut MAX_EVIDENCE = 8 (design §4: 8–10).
 * 2026-09-04 — RAG GAP GATE SURGICAL FIX: a valid candidate that passes the
 *   per-candidate semantic/lexical gates must not be discarded because the
 *   global best cosine is below a separate gap floor. The previous compound
 *   condition made valid schedule evidence disappear when best cosine was
 *   0.54 and the gap floor was 0.55. Corpus-gap status now depends on whether
 *   any candidate passes the explicit evidence gates. Query construction also
 *   includes the task description/instruction hints so schedule retrieval has
 *   enough agronomic vocabulary without changing facts.
 * 2026-08-27b — belowThreshold no longer forces a gap on a hybrid run whose semantic
 *   leg degraded to fulltext (bestSem===null); top_score logs bestSem only.
 * 2026-08-27 — corpus-gap gates use cosine and system_config.rag_retrieval floors.
 */
```
