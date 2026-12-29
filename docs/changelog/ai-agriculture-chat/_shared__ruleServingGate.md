# Archived comments - `supabase/functions/_shared/ruleServingGate.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 1, above: `export const SERVABILITY_OR = 'is_farmer_servable.eq.true,rule_intent.eq.block,is_safety_block.eq.true';`

```text
/**
 * ruleServingGate.ts — THE RULE-SERVING GATE, one definition for every edge function.
 *
 * CHANGE LOG (newest first)
 * 2026-12-25 UTC — created. Before this the two gate filters were typed separately in ai-agriculture-chat
 *   (data/rule-repository.ts, decision/context-rule-selector.ts, decision/symbolic-reasoner.ts) and
 *   ai-smart-schedule had no waiting-period gate at all, so the lanes did not agree on which product
 *   rule may reach a farmer.
 *
 * WHAT THE GATE IS
 *   A decision_rules row may be served to a farmer only when it passes BOTH filters:
 *   1. SERVABILITY — decision_rules.is_farmer_servable (a generated column), or the row is a block rule.
 *   2. WAITING PERIOD — the row carries no product (active_ingredient is null), or its waiting-period
 *      status (decision_rules.phi_status) says the waiting period is verified on the label or does not
 *      apply.
 *
 * THE WARNING GATE (crop-agnostic, data-driven)
 *   Some sprays are recommended for a crop by a published source while the Government label list
 *   states no waiting period for that crop. Such a rule is shown with a warning line instead of
 *   staying hidden. Which statuses are open, and the warning sentence, live in the system_config row
 *   `phi_warning_gate` = { "statuses": [...], "warning": "..." }. A rule receives such a status only
 *   after it was reviewed; that review result on the rule is the only switch. No crop, status to open,
 *   or sentence is listed in code. No row, or no sentence → nothing extra opens.
 *
 * This module is pure (no database client, no cache): each function reads the row its own way and
 * hands the value to parsePhiWarningGate().
 */

/** PostgREST `or` filter 1: farmer-servable rows, plus block rows (a banned-chemical block is
 *  non-servable by construction and must still be able to block). */
```
