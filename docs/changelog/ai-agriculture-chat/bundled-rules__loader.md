# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/bundled-rules/loader.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-09-26 21:00 UTC — Type-only fixes: annotated map callback return as BundledRule, cast normalizeActionType() result to BundledRule['action_type'], removed duplicate ExecutableRule re-export (already exported via its own `export interface`).
 *   2026-08-02 18:02 UTC — decision-rule loading remains delegated exclusively
 *       to rule-repository; the client import is retained for alias loading.
 *   2026-07-17 08:55 UTC — filterRulesByIntent: forensic fix. `rule_intent`
 *       (action type: recommendation/command/block/education/warning) was
 *       being compared to farmer diagnostic intent codes, guaranteeing
 *       kept=0 and collapsing the rule graph. Gate now applies
 *       INTENT_INCOMPATIBLE against `category`, preserves _genericPenalty
 *       for rule_intent=null, and no longer drops rules on intent mismatch.
 *       LEAKAGE_GUARD block removed (premise no longer represented).
 *   2026-07-06 — PR-6 header stamping.
```
