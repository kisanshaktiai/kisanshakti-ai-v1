// ai-smart-schedule/db/rule-schedule-settings.ts — how a decision rule is used by the crop schedule.
//
// 2026-12-28 — Typed settings on decision_rules, read only by the schedule (the chat does not use them):
//   irrigation_method_applicable  the irrigation methods the rule is written for (existing column);
//   schedule_replaces_rule_ids    rules this rule stands in for: when this one applies to the farmer's
//                                 land, the listed ones are not placed (a state university's own
//                                 recommendation in place of the nationwide one on the same subject);
//   schedule_excluded_reason      the rule answers a question the farmer has already answered in the
//                                 schedule form (variety, season, method, water system), or is not a
//                                 field operation; it stays available everywhere else;
//   schedule_days_before_harvest  the work is done this many days before the harvest day (2026-12-29), for
//                                 example the last irrigation; the card moves with the harvest card;
//   irrigation_depth_mm_min/max   depth of ONE irrigation as the source prints it for the rule's stage.
// Which rule replaces which is data, written after reading both texts. Nothing is guessed from
// categories or crop names. Read tolerantly: without the columns every rule is used as before.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.57.2";

export interface RuleScheduleSetting {
  rule_id: string;
  irrigationMethods: string[];
  replaces: string[];
  excludedReason: string | null;
  depthMm: { min: number; max: number } | null;
  daysBeforeHarvest?: number | null;
}
type Row = Record<string, unknown>;
const list = (v: unknown): string[] => (Array.isArray(v) ? v : []).map((x) => String(x).trim()).filter(Boolean);

export function ruleScheduleSetting(r: Row): RuleScheduleSetting {
  const lo = Number(r.irrigation_depth_mm_min ?? NaN), hi = Number(r.irrigation_depth_mm_max ?? r.irrigation_depth_mm_min ?? NaN);
  const before = r.schedule_days_before_harvest != null ? Number(r.schedule_days_before_harvest) : NaN;
  return {
    rule_id: String(r.rule_id),
    irrigationMethods: list(r.irrigation_method_applicable).map((x) => x.toLowerCase()),
    replaces: list(r.schedule_replaces_rule_ids),
    excludedReason: String(r.schedule_excluded_reason ?? "").trim() || null,
    depthMm: Number.isFinite(lo) && Number.isFinite(hi) && lo > 0 && hi >= lo ? { min: lo, max: hi } : null,
    daysBeforeHarvest: Number.isFinite(before) && before > 0 ? before : null,
  };
}

export async function getRuleScheduleSettings(supabase: SupabaseClient, ruleIds: string[]): Promise<Map<string, RuleScheduleSetting>> {
  const ids = [...new Set(ruleIds.filter(Boolean))], out = new Map<string, RuleScheduleSetting>();
  const CHUNK = 80;
  for (let i = 0; i < ids.length; i += CHUNK) {
    const part = ids.slice(i, i + CHUNK);
    try {
      const typed = "rule_id, irrigation_method_applicable, schedule_replaces_rule_ids, schedule_excluded_reason, irrigation_depth_mm_min, irrigation_depth_mm_max";
      let { data, error } = await supabase.from("decision_rules").select(`${typed}, schedule_days_before_harvest`).in("rule_id", part) as { data: unknown; error: unknown };
      // A database without the newest column still gives every older setting.
      if (error) ({ data, error } = await supabase.from("decision_rules").select(typed).in("rule_id", part) as never);
      if (error) ({ data, error } = await supabase.from("decision_rules").select("rule_id, irrigation_method_applicable").in("rule_id", part) as never);
      if (error) continue;
      for (const r of (data ?? []) as Row[]) { const s = ruleScheduleSetting(r); out.set(s.rule_id, s); }
    } catch { /* tolerant by design */ }
  }
  return out;
}

const EVERY_METHOD = new Set(["all", "any"]);

/** The rules the schedule places for this land (pure). Every rule left out is named in `gaps`. */
export function rulesForSchedule<T extends { rule_id: string }>(rules: T[], settings: ReadonlyMap<string, RuleScheduleSetting>, irrigationType: string | null): { rules: T[]; gaps: string[]; leftOut: string[] } {
  const gaps: string[] = [];
  const mine = String(irrigationType ?? "").trim().toLowerCase();
  let kept = rules.filter((r) => {
    const s = settings.get(r.rule_id);
    if (!s) return true;
    if (s.excludedReason) { gaps.push(`rule_not_a_schedule_operation:${r.rule_id}:${s.excludedReason}`); return false; }
    // An unknown irrigation method never hides a rule.
    if (mine && s.irrigationMethods.length && !s.irrigationMethods.some((m) => EVERY_METHOD.has(m) || m === mine)) {
      gaps.push(`rule_written_for_other_irrigation_method:${r.rule_id}:${mine}`);
      return false;
    }
    return true;
  });
  const replacedBy = new Map<string, string>();
  for (const r of kept) for (const id of settings.get(r.rule_id)?.replaces ?? []) if (id !== r.rule_id) replacedBy.set(id, r.rule_id);
  kept = kept.filter((r) => {
    const by = replacedBy.get(r.rule_id);
    if (by) gaps.push(`rule_replaced_by_nearer_recommendation:${r.rule_id}->${by}`);
    return !by;
  });
  const keptIds = new Set(kept.map((r) => r.rule_id));
  return { rules: kept, gaps, leftOut: rules.map((r) => r.rule_id).filter((id) => !keptIds.has(id)) };
}
