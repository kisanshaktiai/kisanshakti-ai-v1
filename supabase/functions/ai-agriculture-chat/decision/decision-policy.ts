// CHANGE LOG (newest first)
// 2026-12-26 (2) — A decisive sign: when the top cause is matched on a sign that the graph marks as identifying it alone
//   (hypothesis_conditions.is_discriminator), one sign is enough (setting allow_on_decisive_sign, on when absent).
// 2026-12-26 — New. The single place that says when the Decision Brain may answer and when it must ask.
//   Owner's design, steps 4 and 7: with enough evidence the brain goes on to the validated recommendation
//   (ALLOW); without it the brain asks the farmer for the sign that separates the remaining causes (ASK).
//   BLOCK stays with the safety, regulatory and rule gates that already exist.
//   Every number is a setting in system_config (key `decision_policy`); the values below are only what the
//   code uses when that row is absent. Nothing here names a crop, a sign, a cause or a language.
//   Pure functions: no database, no model, no clock.

import { getConfigJson } from '../utils/db-ssot/system-config-cache.ts';

export interface DecisionPolicy {
  /** A sign the farmer stated is accepted as evidence at or above this confidence of the understanding step. */
  readonly sign_accept_confidence: number;
  /** Between this value and sign_accept_confidence the farmer is asked to confirm the sign. Below it the sign is dropped. */
  readonly sign_confirm_confidence: number;
  /** The top surviving cause may be answered only at or above this graph confidence. */
  readonly allow_min_confidence: number;
  /** ... and only when it is at least this far ahead of the second surviving cause. */
  readonly allow_min_lead: number;
  /** ... and only when at least this many of its signs are matched. */
  readonly allow_min_matched_signs: number;
  /** ... or, when true, on one matched sign that the graph marks as identifying the cause alone. */
  readonly allow_on_decisive_sign: boolean;
}

/** Values used when system_config has no `decision_policy` row. */
export const DECISION_POLICY_FALLBACK: DecisionPolicy = Object.freeze({
  sign_accept_confidence: 0.8,
  sign_confirm_confidence: 0.5,
  allow_min_confidence: 0.7,
  allow_min_lead: 0.15,
  // One matching sign alone is not enough to answer (owner's design, step 5); the brain asks for a second.
  allow_min_matched_signs: 2,
  // A sign such as rust pustules or the insect itself identifies its cause without a second sign.
  allow_on_decisive_sign: true,
});

const num = (v: unknown, fallback: number): number => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/** The policy in force: the system_config row `decision_policy`, field by field over the fallback. */
export function loadDecisionPolicy(): DecisionPolicy {
  const row = getConfigJson<Record<string, unknown>>('decision_policy', {});
  const f = DECISION_POLICY_FALLBACK;
  return Object.freeze({
    sign_accept_confidence: num(row.sign_accept_confidence, f.sign_accept_confidence),
    sign_confirm_confidence: num(row.sign_confirm_confidence, f.sign_confirm_confidence),
    allow_min_confidence: num(row.allow_min_confidence, f.allow_min_confidence),
    allow_min_lead: num(row.allow_min_lead, f.allow_min_lead),
    allow_min_matched_signs: num(row.allow_min_matched_signs, f.allow_min_matched_signs),
    allow_on_decisive_sign: typeof row.allow_on_decisive_sign === 'boolean' ? row.allow_on_decisive_sign : f.allow_on_decisive_sign,
  });
}

export type SignBand = 'ACCEPT' | 'CONFIRM' | 'DROP';

/** Where a sign read from the farmer's message falls: evidence, a question back to the farmer, or nothing. */
export function signBand(confidence: number, policy: DecisionPolicy): SignBand {
  const c = num(confidence, 0);
  if (c >= policy.sign_accept_confidence) return 'ACCEPT';
  if (c >= policy.sign_confirm_confidence) return 'CONFIRM';
  return 'DROP';
}

export interface DecisionCandidate {
  readonly hypothesis_id: string;
  /** Graph confidence of the cause, 0..1. */
  readonly confidence: number;
  /** How many of the cause's signs the farmer's evidence matched. */
  readonly matched_signs: number;
  /** How many of those matched signs the graph marks as identifying this cause alone (absent = none). */
  readonly decisive_signs?: number;
}

export type DecisionOutcome = 'ALLOW' | 'ASK';

export interface BrainDecision {
  readonly outcome: DecisionOutcome;
  readonly reason:
    | 'TOP_CAUSE_CLEAR'
    | 'NO_SURVIVING_CAUSE'
    | 'TOP_CAUSE_BELOW_CONFIDENCE'
    | 'SECOND_CAUSE_TOO_CLOSE'
    | 'TOO_FEW_MATCHED_SIGNS';
  readonly top_hypothesis_id: string | null;
  readonly top_confidence: number;
  readonly lead: number | null;
  /** True when the top cause alone clears the confidence bar (used when nothing more can be asked). */
  readonly top_meets_confidence: boolean;
}

/**
 * The decision for one set of surviving causes, already sorted or not.
 * ALLOW: the top cause is confident enough, far enough ahead, and matched on enough signs.
 * ASK: anything else — the caller asks for the sign that separates the remaining causes.
 */
export function decideOutcome(candidates: ReadonlyArray<DecisionCandidate>, policy: DecisionPolicy): BrainDecision {
  const sorted = [...candidates]
    .filter((c) => c && typeof c.hypothesis_id === 'string' && c.hypothesis_id.length > 0)
    .sort((a, b) => num(b.confidence, 0) - num(a.confidence, 0));
  if (sorted.length === 0) {
    return { outcome: 'ASK', reason: 'NO_SURVIVING_CAUSE', top_hypothesis_id: null, top_confidence: 0, lead: null, top_meets_confidence: false };
  }
  const top = sorted[0];
  const topConfidence = num(top.confidence, 0);
  const lead = sorted.length > 1 ? topConfidence - num(sorted[1].confidence, 0) : null;
  const meets = topConfidence >= policy.allow_min_confidence;
  const base = { top_hypothesis_id: top.hypothesis_id, top_confidence: topConfidence, lead, top_meets_confidence: meets };
  if (!meets) return { outcome: 'ASK', reason: 'TOP_CAUSE_BELOW_CONFIDENCE', ...base };
  const enoughSigns = num(top.matched_signs, 0) >= policy.allow_min_matched_signs ||
    (policy.allow_on_decisive_sign === true && num(top.decisive_signs, 0) >= 1);
  if (!enoughSigns) return { outcome: 'ASK', reason: 'TOO_FEW_MATCHED_SIGNS', ...base };
  if (lead !== null && lead < policy.allow_min_lead) return { outcome: 'ASK', reason: 'SECOND_CAUSE_TOO_CLOSE', ...base };
  return { outcome: 'ALLOW', reason: 'TOP_CAUSE_CLEAR', ...base };
}

/** One log line for the turn's decision. */
export function describeDecision(d: BrainDecision, policy: DecisionPolicy): string {
  return `outcome=${d.outcome} reason=${d.reason} top=${d.top_hypothesis_id ?? 'none'} ` +
    `confidence=${d.top_confidence.toFixed(2)} lead=${d.lead === null ? 'only_cause' : d.lead.toFixed(2)} ` +
    `policy(min_confidence=${policy.allow_min_confidence},min_lead=${policy.allow_min_lead},min_signs=${policy.allow_min_matched_signs},decisive_sign=${policy.allow_on_decisive_sign})`;
}
