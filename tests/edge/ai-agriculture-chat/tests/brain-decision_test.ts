// The decision core: evidence against a cause, and the pest-count question. No network, no database.
import { deepStrictEqual, strictEqual } from 'node:assert/strict';
import { counterHits, type CounterRow } from '../../../../supabase/functions/ai-agriculture-chat/decision/counter-evidence.ts';
import { decideOutcome, DECISION_POLICY_FALLBACK as P } from '../../../../supabase/functions/ai-agriculture-chat/decision/decision-policy.ts';
import { COUNT_CODES, countAnswerFor, numberOnlyReply, openCountQuestionRule } from '../../../../supabase/functions/ai-agriculture-chat/decision/threshold-question.ts';
import { classifyEvidence } from '../../../../supabase/functions/ai-agriculture-chat/runtime/evidence-classifier.ts';

const row = (type: string, value: string): CounterRow => ({ hypothesis_id: 'H', contradiction_type: type, contradiction_value: value, explanation: null });
const turn = (seen: string[], own: string[] = [], stage: string | null = null) => ({
  observedKeys: new Set(seen), ownSignKeys: new Set(own), keyOf: (c: string) => c.toLowerCase(), stage, crop: 'wheat' });

Deno.test('a sign stored against the cause counts, and a sign the cause expects never does', () => {
  deepStrictEqual(counterHits([row('OBSERVATION', 'dark_pustules')], turn(['dark_pustules'])), [{ type: 'SIGN', value: 'dark_pustules' }]);
  deepStrictEqual(counterHits([row('OBSERVATION', 'dark_pustules')], turn(['other'])), []);
  deepStrictEqual(counterHits([row('OBSERVATION', 'upper_yellow')], turn(['upper_yellow'], ['upper_yellow'])), []);
});
Deno.test('a cause with evidence against it is asked about, never confirmed', () => {
  const c = { hypothesis_id: 'H', confidence: 0.95, matched_signs: 3, decisive_signs: 1 };
  strictEqual(decideOutcome([c], P).outcome, 'ALLOW');
  const d = decideOutcome([{ ...c, confirm_blocked: 'COUNTER_EVIDENCE' }], P);
  deepStrictEqual([d.outcome, d.reason, d.top_meets_confidence], ['ASK', 'EVIDENCE_AGAINST_TOP_CAUSE', false]);
});
Deno.test('a typed count is read in any digits; a sentence is not a count', () => {
  deepStrictEqual(['7', ' १० ', '12 %', '੩', '2.5'].map(numberOnlyReply), [7, 10, 12, 3, 2.5]);
  deepStrictEqual(['7 किडी', 'नाही', '', '1 2'].map(numberOnlyReply), [null, null, null, null]);
});
Deno.test('the count answer holds only for the rule that was asked about', () => {
  const cards = [{ observation_key: COUNT_CODES.reached, hypothesis_condition_id: 'RULE_1' }];
  strictEqual(openCountQuestionRule(cards), 'RULE_1');
  strictEqual(openCountQuestionRule([{ observation_key: 'leaf_yellowing', hypothesis_condition_id: 'RULE_1' }]), null);
  strictEqual(countAnswerFor('RULE_1', [COUNT_CODES.reached], 'RULE_1'), 'REACHED');
  strictEqual(countAnswerFor('RULE_2', [COUNT_CODES.reached], 'RULE_1'), null);
});
Deno.test('a count answer is never a crop sign', () => {
  deepStrictEqual(classifyEvidence(Object.values(COUNT_CODES)).real_codes, []);
});
