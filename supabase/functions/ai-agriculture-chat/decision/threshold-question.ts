/**
 * CHANGE LOG (newest first)
 * 2026-12-28 UTC (2) — "Not counted yet" keeps the two answer cards open (waiting), so the farmer can come back with the count.
 * 2026-12-28 UTC — New. When the cause is clear and its treatment is a pesticide with a threshold, the one missing fact is
 * the farmer's count. The brain asks for it instead of ending with "count first", and decides on the answer:
 *   at or above the limit → the rule's product is released;  below → no pesticide now;  not counted → held, as before.
 *
 * The three answer cards carry context codes (context_ = not a crop sign, see runtime/evidence-classifier.ts), so an
 * answer never enters the cause graph. The rule asked about travels on the card (hypothesis_condition_id) and the answer
 * counts only for that rule. A typed number is compared with the stored limit when that limit is one number.
 * Sentences: system_config threshold_question_<lang>, threshold_option_{reached|below|not_counted}_<lang>,
 * threshold_below_text_<lang>; unit words: threshold_unit_words. Without them nothing is asked.
 */
import { getConfigJson } from '../utils/db-ssot/system-config-cache.ts';
import { readConfigText } from './config-reply-text.ts';
import { loadRuleGateRows, readSprayGate, sprayHoldReason, thresholdWords, type RuleGateRow } from './spray-gate.ts';

export const COUNT_CODES = { reached: 'context_count_reached', below: 'context_count_below', not_counted: 'context_count_not_done' } as const;
export type CountAnswer = 'REACHED' | 'BELOW' | 'NOT_COUNTED';
const ANSWER_OF: Record<string, CountAnswer> = {
  [COUNT_CODES.reached]: 'REACHED', [COUNT_CODES.below]: 'BELOW', [COUNT_CODES.not_counted]: 'NOT_COUNTED',
};

/**
 * The threshold in the farmer's language; the English words when no translation is stored. '' = none stored.
 * reviewedOnly: '' also when threshold_unit_words has no entry, because some stored limits are not a count ("preventive treatment").
 */
export function thresholdInLanguage(row: RuleGateRow | null | undefined, language: string, options: { reviewedOnly?: boolean } = {}): string {
  const english = thresholdWords(row);
  const words = getConfigJson<Record<string, Record<string, string>>>('threshold_unit_words', {});
  const lang = String(language || 'en').toLowerCase().split('-')[0];
  const own = String(row?.etl_threshold ?? '').trim();
  const isNumber = /^[\d.]+(?:\s*-\s*[\d.]+)?$/.test(own);
  const unit = String(row?.etl_unit ?? row?.etl_unit_type ?? '').trim();
  const entry = isNumber ? words?.[unit] : words?.[own];
  const pattern = entry?.[lang] ?? entry?.en;
  if (options.reviewedOnly && !pattern) return '';
  return pattern ? pattern.split('{n}').join(own) : english;
}

/** The answer in this turn's codes, only when the card was asked for this rule. Pure. */
export function countAnswerFor(ruleId: string, codes: ReadonlyArray<unknown>, askedRuleId: string | null): CountAnswer | null {
  if (!askedRuleId || askedRuleId.toUpperCase() !== String(ruleId).toUpperCase()) return null;
  for (const c of codes) { const a = ANSWER_OF[String(c ?? '').trim().toLowerCase()]; if (a) return a; }
  return null;
}

/** The rule the open count cards ask about; null when the open cards are not count cards. Pure. */
export function openCountQuestionRule(cards: unknown): string | null {
  for (const c of Array.isArray(cards) ? cards : []) {
    if (ANSWER_OF[String((c as any)?.observation_key ?? '').toLowerCase()]) {
      const id = String((c as any)?.hypothesis_condition_id ?? '').trim();
      return id && id !== 'N/A' ? id : null;
    }
  }
  return null;
}

/** A reply that is only a number ("7", "१०", "12 %"), as a number; null for anything else. Pure. */
export function numberOnlyReply(message: string): number | null {
  const s = String(message ?? '').trim().replace(/\p{Nd}/gu, (d) => {
    // every Unicode digit block starts at a code point whose value is its zero
    let z = d.codePointAt(0)!; while (/\p{Nd}/u.test(String.fromCodePoint(z - 1)) && d.codePointAt(0)! - z < 9) z--;
    return String(d.codePointAt(0)! - z);
  });
  const m = /^(\d+(?:\.\d+)?)\s*%?$/.exec(s);
  return m ? Number(m[1]) : null;
}

/** A typed count against the rule's limit; null when the limit is not one number. */
export async function readTypedCount(supabase: any, ruleId: string, count: number, region?: string | null): Promise<string | null> {
  const row = (await loadRuleGateRows(supabase, [ruleId], region)).get(ruleId.toUpperCase());
  const own = String(row?.etl_threshold ?? '').trim();
  const limit = /^[\d.]+$/.test(own) ? Number(own) : (!own && row?.etl_value_min != null ? Number(row.etl_value_min) : NaN);
  if (!Number.isFinite(limit)) return null;
  return count >= limit ? COUNT_CODES.reached : COUNT_CODES.below;
}

/** The question with its cards, or null when this rule needs none (no limit stored, texts missing, gate off). */
export async function buildCountQuestion(a: {
  supabase: any; ruleId: string; hypothesisId: string; causeName: string; language: string; traceId: string;
  /** the farmer has said he has not counted yet: how to count, and the two answers stay open */
  waiting?: boolean;
  /** the land's region, for a state's own limit */
  region?: string | null;
}): Promise<{ text: string; options: any[] } | null> {
  const gate = readSprayGate();
  const row = (await loadRuleGateRows(a.supabase, [a.ruleId], a.region)).get(a.ruleId.toUpperCase());
  if (sprayHoldReason(row, gate) !== 'THRESHOLD_NOT_CHECKED') return null;
  const limit = thresholdInLanguage(row, a.language, { reviewedOnly: true });
  const q = readConfigText(a.waiting ? 'spray_threshold_text' : 'threshold_question', a.language, a.traceId);
  if (!limit || !q || !a.causeName) return null;
  const options: any[] = [];
  for (const k of ['reached', 'below', 'not_counted'] as const) {
    if (a.waiting && k === 'not_counted') continue;
    const label = readConfigText(`threshold_option_${k}`, a.language, a.traceId)?.text;
    if (!label) return null;
    options.push({
      label, value: COUNT_CODES[k], observation_key: COUNT_CODES[k], observation_id: COUNT_CODES[k], observation_code: COUNT_CODES[k],
      hypothesis_id: a.hypothesisId, hypothesis_condition_id: a.ruleId, graph_version: 'hypothesis_graph_v1', source: 'hypothesis_graph',
    });
  }
  console.log(`[COUNT_QUESTION] trace=${a.traceId} rule=${a.ruleId} limit="${limit}"`);
  return { text: q.text.split('{cause}').join(a.causeName).split('{threshold}').join(limit), options };
}
