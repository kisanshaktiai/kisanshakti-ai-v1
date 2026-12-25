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
export const SERVABILITY_OR = 'is_farmer_servable.eq.true,rule_intent.eq.block,is_safety_block.eq.true';

/** The two waiting-period statuses that always pass: verified on the label, or not applicable. */
export const PHI_PASS_STATUSES: readonly string[] = ['PHI_REQUIRED_VERIFIED', 'PHI_NOT_APPLICABLE'];

/** PostgREST `or` filter 2, the invariant: no product, or a waiting period that is verified / not applicable. */
export const PHI_INVARIANT_OR = `active_ingredient.is.null,phi_status.in.(${PHI_PASS_STATUSES.join(',')})`;

/** system_config key of the warning gate. */
export const PHI_WARNING_GATE_KEY = 'phi_warning_gate';

export interface PhiWarningGate { statuses: string[]; warning: string }

/** A closed gate: nothing beyond the invariant passes. */
export const CLOSED_PHI_WARNING_GATE: PhiWarningGate = { statuses: [], warning: '' };

/** The warning gate from the raw system_config value. A status opens only together with its warning
 *  sentence: an absent or malformed row, or a row without the sentence, gives a closed gate. */
export function parsePhiWarningGate(raw: unknown): PhiWarningGate {
  const o = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw as Record<string, unknown> : {};
  const warning = typeof o.warning === 'string' ? o.warning.trim() : '';
  if (!warning) return { statuses: [], warning: '' };
  const statuses = Array.isArray(o.statuses)
    ? Array.from(new Set(o.statuses.map((x) => String(x ?? '').trim()).filter((x) => /^[A-Z][A-Z_]{2,60}$/.test(x))))
    : [];
  return { statuses, warning };
}

/** PostgREST `or` filter 2 with the warning gate applied: the invariant, plus the statuses the gate opens. */
export function phiInvariantOrFor(gate: PhiWarningGate): string {
  if (!gate || gate.statuses.length === 0) return PHI_INVARIANT_OR;
  return `${PHI_INVARIANT_OR},phi_status.in.(${gate.statuses.join(',')})`;
}

/** The same waiting-period filter for a row already in memory. The row must have been read with
 *  active_ingredient and phi_status. With no gate given, only the invariant passes. */
export function passesWaitingPeriodGate(
  row: { active_ingredient?: unknown; phi_status?: unknown } | null | undefined,
  gate: PhiWarningGate = CLOSED_PHI_WARNING_GATE,
): boolean {
  if (row?.active_ingredient == null) return true;
  const status = String(row?.phi_status ?? '');
  return PHI_PASS_STATUSES.includes(status) || gate.statuses.includes(status);
}
