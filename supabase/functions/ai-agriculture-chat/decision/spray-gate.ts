/**
 * CHANGE LOG (newest first)
 * 2026-12-27 UTC — New. A pesticide is not shown as ready to use before its checks are done.
 *
 * Checks for one rule, all from the rule's own row:
 *   threshold   the row says a threshold applies (etl_applicable) and the farmer's count is not known → held
 *               a pest rule that does not say whether a threshold applies (etl_applicable empty) is held the same way
 *   block rule  a block rule matched on the same turn → held
 * (The crop-age window of a product rule is checked earlier, in agents/layered-rule-evaluator.ts, on that rule's own day clock.)
 * Held = product, dose and every other chemical detail are left out; the farmer is told the threshold and asked to count.
 * Settings: system_config `spray_threshold_gate`; sentence: `spray_threshold_text_<lang>` ({threshold}).
 */
import { getConfigRaw } from '../utils/db-ssot/system-config-cache.ts';

export interface SprayGateSettings { enabled: boolean; input_classes: string[]; hold_when_class_missing: boolean;
  /** rule categories whose product waits when the rule does not say whether a threshold applies */
  threshold_needed_categories: string[] }
export const SPRAY_GATE_DEFAULT: SprayGateSettings = { enabled: true, input_classes: ['synthetic', 'mixed_synthetic'], hold_when_class_missing: true,
  threshold_needed_categories: ['pest', 'proactive_pest'] };

export interface RuleGateRow {
  rule_id: string; category?: string | null; action_text?: string | null; active_ingredient?: string | null; input_class?: string | null;
  etl_applicable?: boolean | null; etl_threshold?: string | null; etl_value_min?: number | null; etl_value_max?: number | null;
  etl_unit_type?: string | null; etl_unit?: string | null;
}
export type SprayHoldReason = 'THRESHOLD_NOT_CHECKED' | 'BLOCK_RULE';

export function parseSprayGate(raw: unknown): SprayGateSettings {
  const r = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw as Record<string, unknown> : {};
  return {
    enabled: typeof r.enabled === 'boolean' ? r.enabled : SPRAY_GATE_DEFAULT.enabled,
    input_classes: Array.isArray(r.input_classes)
      ? r.input_classes.map((c) => String(c ?? '').trim().toLowerCase()).filter(Boolean) : SPRAY_GATE_DEFAULT.input_classes,
    hold_when_class_missing: typeof r.hold_when_class_missing === 'boolean' ? r.hold_when_class_missing : SPRAY_GATE_DEFAULT.hold_when_class_missing,
    threshold_needed_categories: Array.isArray(r.threshold_needed_categories)
      ? r.threshold_needed_categories.map((c) => String(c ?? '').trim().toLowerCase()).filter(Boolean) : SPRAY_GATE_DEFAULT.threshold_needed_categories,
  };
}
export const readSprayGate = (): SprayGateSettings => parseSprayGate(getConfigRaw<unknown>('spray_threshold_gate', null));

export function isChemicalRow(row: RuleGateRow | null | undefined, s: SprayGateSettings): boolean {
  if (!row) return false;
  const cls = String(row.input_class ?? '').trim().toLowerCase();
  // Some rows name their product only in the instruction text and leave the product column empty.
  if (!String(row.active_ingredient ?? '').trim()) {
    return hasFormulation(row.action_text) && (!cls || cls === 'none' || cls === 'unknown' || s.input_classes.includes(cls));
  }
  if (!cls || cls === 'unknown') return s.hold_when_class_missing;
  return s.input_classes.includes(cls);
}

/** Pure. The reason a product is held back, or null. */
export function sprayHoldReason(row: RuleGateRow | null | undefined, s: SprayGateSettings,
  turn: { blockRuleMatched?: boolean } = {}): SprayHoldReason | null {
  if (!s.enabled || !row || !isChemicalRow(row, s)) return null;
  if (turn.blockRuleMatched) return 'BLOCK_RULE';
  // No step of the chat can read a count from the farmer yet, so a rule with a threshold always waits for the count.
  if (row.etl_applicable === true) return 'THRESHOLD_NOT_CHECKED';
  // Pest rules that do not say whether a threshold applies: "not recorded" is not "checked". false releases the product.
  if (row.etl_applicable == null && s.threshold_needed_categories.includes(String(row.category ?? '').trim().toLowerCase())) return 'THRESHOLD_NOT_CHECKED';
  return null;
}

/** The rule's threshold as words: its own text when that has words, otherwise the number with the row's unit. '' when none is stored. */
export function thresholdWords(row: RuleGateRow | null | undefined): string {
  if (!row) return '';
  const own = String(row.etl_threshold ?? '').trim();
  if (/\p{L}/u.test(own)) return own;
  const num = own || (row.etl_value_min != null ? String(row.etl_value_min) : '');
  const unit = String(row.etl_unit ?? row.etl_unit_type ?? '').trim().replace(/_/g, ' ');
  if (!num || !unit || /^(percentage|count)$/i.test(unit)) return '';
  return /^percent /i.test(unit) ? `${num}% ${unit.slice(8)}` : `${num} ${unit}`;
}

/** True when a text names a formulated product ("50 WP", "17.8% SL"). Pure. */
export function hasFormulation(text: unknown): boolean {
  return /\d\s*%?\s*(?:SC|EC|WP|SL|WG|WDG|SP|SG|GR|DC|OD|WS|FS|CG)\b/.test(String(text ?? ''));
}

/** True when a text carries a product strength or a dose ("50 WP", "1 g/L", "240 g/acre"). Pure. */
export function hasDoseWords(text: unknown): boolean {
  const s = String(text ?? '');
  return hasFormulation(s)
    || /\d\s*(?:g|gm|kg|ml|l|litres?|liters?)\s*(?:\/|per\b)/i.test(s);
}

/** The rows of these rules; empty map when the read fails (the caller then holds the product). */
export async function loadRuleGateRows(supabase: any, ruleIds: ReadonlyArray<unknown>): Promise<Map<string, RuleGateRow>> {
  const out = new Map<string, RuleGateRow>();
  const ids = Array.from(new Set((ruleIds ?? []).map((x) => String(x ?? '').trim()).filter(Boolean)));
  if (!supabase || ids.length === 0) return out;
  try {
    const { data, error } = await supabase.from('decision_rules')
      .select('rule_id, category, action_text, active_ingredient, input_class, etl_applicable, etl_threshold, etl_value_min, etl_value_max, etl_unit_type, etl_unit')
      .in('rule_id', Array.from(new Set(ids.flatMap((i) => [i, i.toUpperCase()]))));
    if (error) throw new Error(error.message);
    for (const r of (Array.isArray(data) ? data : [])) out.set(String((r as any).rule_id).toUpperCase(), r as RuleGateRow);
  } catch (e) {
    console.error(`[SPRAY_GATE] rule rows lookup failed err=${(e as Error).message}`);
  }
  return out;
}

/**
 * The notes of other rules leave the decision before any text is written when their own checks do not pass, so the reply
 * text, the card and the structured data agree. The matched rules stay in the decision record; only the notes go.
 */
export async function holdUncheckedNotes(supabase: any, decision: any, traceId?: string | null): Promise<string[]> {
  const s = readSprayGate();
  const primary = decision?.primary_decision;
  if (!s.enabled || !primary) return [];
  const primaryId = String(primary.rule_id ?? primary.application_details?.rule_id ?? '').toUpperCase();
  const idsOf = (list: unknown): string[] => (Array.isArray(list) ? list : []).map((r: any) => String(r?.rule_id ?? '')).filter(Boolean);
  const ids = Array.from(new Set([...idsOf(decision.secondary_decisions), ...idsOf(decision.matched_responses)]))
    .filter((id) => id.toUpperCase() !== primaryId);
  if (ids.length === 0) return [];
  const rows = await loadRuleGateRows(supabase, ids);
  // beside a "do not" advice no pesticide note is shown
  const doNot = /BLOCK|AVOID/.test(String(primary.action_type ?? '').toUpperCase()) ||
    String(primary.application_details?.rule_intent ?? '').toLowerCase() === 'block';
  const held = ids.filter((id) => {
    const row = rows.get(id.toUpperCase());
    return !row || sprayHoldReason(row, s, { blockRuleMatched: doNot }) !== null;
  });
  if (held.length === 0) return [];
  decision.held_note_rule_ids = held;
  if (Array.isArray(decision.secondary_decisions)) {
    decision.secondary_decisions = decision.secondary_decisions.filter((r: any) => !held.includes(String(r?.rule_id ?? '')));
  }
  console.log(`[NOTES_HELD] trace=${traceId ?? 'n/a'} count=${held.length} ids=${held.join(',')}`);
  return held;
}
