// Note: docs/changelog.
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
