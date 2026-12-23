# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/utils/stage-normalizer.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-07-29 10:50 UTC — FIX C1-b: optional trailing `cultivationMethod` on
 *   areStagesCompatible / calculateStageRelevanceScore, forwarded to
 *   stagesEquivalent. Omitted → request-scoped lane (AsyncLocalStorage).
 * ═══════════════════════════════════════════════════════════════════════════

 * CENTRALIZED STAGE NORMALIZER (v2.0.0 — DB stage graph is the only authority)
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * SINGLE SOURCE OF TRUTH for growth stage normalization across:
 * - orchestrator.ts
 * - hypothesis-evaluator.ts
 * - canonical-state-builder.ts
 * - diagnosis-first-generator.ts
 * 
 * INVARIANTS:
 * - All stage normalization MUST go through this module
 * - DB stage format: lowercase with underscores (e.g., 'germination', 'grand_growth')
 * - Stage category / adjacency / compatibility come ONLY from
 *   crop_stage_master + crop_stage_graph (cultivation_method aware)
```
