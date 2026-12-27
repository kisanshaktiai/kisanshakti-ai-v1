/**
 * STEP 0 SAFETY FIXES — regression tests (docs/decision-brain/audit-v2/PLAN.md, Step 0)
 *
 * CHANGE LOG (newest first):
 *   2026-12-27 UTC — Initial. Poisoning check, pesticide gate, card matcher, plain replies.
 *
 * The first-aid word list is read from the SQL file the owner runs, so the test checks the real list.
 */
import { strictEqual, ok, deepStrictEqual } from 'node:assert/strict';
import { matchEmergency, parseEmergencyGate } from '../../../../supabase/functions/ai-agriculture-chat/decision/emergency-gate.ts';
import { hasDoseWords, parseSprayGate, sprayHoldReason, thresholdWords, holdUncheckedNotes } from '../../../../supabase/functions/ai-agriculture-chat/decision/spray-gate.ts';
import { matchFarmerResponseToOption } from '../../../../supabase/functions/ai-agriculture-chat/agents/clarification-generator.ts';
import { getUiString } from '../../../../supabase/functions/ai-agriculture-chat/i18n/ui-strings.ts';

const MIG = new URL('../../../../supabase/migrations/', import.meta.url);
function gateFromSql() {
  const sql = Deno.readTextFileSync(new URL('STAGED_20261228111000_step0_3_first_aid_NEEDS_OWNER_APPROVAL.sql', MIG));
  const m = sql.match(/\('emergency_first_aid_gate', '(.*?)'::jsonb/s);
  ok(m, 'gate row found in the SQL file');
  return parseEmergencyGate(JSON.parse(m[1].replace(/''/g, "'")));
}
const gate = gateFromSql();

const POISONING = [
  'फवारणी करताना औषध पोटात गेले, उलटी होत आहे',
  'माझ्या भावाने कीटकनाशक प्यायले',
  'फवारणी केल्यावर चक्कर येत आहे',
  'औषध डोळ्यात गेले',
  'त्याला विषबाधा झाली आहे',
  'कीटनाशक आँख में चला गया',
  'दवा पी ली, उल्टी हो रही है',
  'He swallowed pesticide',
  'I feel dizzy after spraying',
];
const NOT_POISONING = [
  'गव्हाच्या पाण्याविषयी माहिती द्या',
  'सर्व पाने पिवळी पडली, कोणते औषध फवारावे',
  'किडीने पान खाल्ले, औषध सांगा',
  'पाने उलटी होत आहेत',
  'औषध फवारणी कधी करावी',
  'पत्ते उल्टे मुड़ रहे हैं, दवा बताएँ',
  'नमस्कार',
  '',
  'Which insecticide should I spray?',
];
for (const t of POISONING) Deno.test(`first aid comes first: ${t}`, () => ok(matchEmergency(t, gate)));
for (const t of NOT_POISONING) Deno.test(`no false alarm: ${t || '(empty)'}`, () => strictEqual(matchEmergency(t, gate), null));
Deno.test('no gate row or a switched-off gate never matches', () => {
  strictEqual(matchEmergency(POISONING[0], null), null);
  strictEqual(matchEmergency(POISONING[0], { ...gate!, enabled: false }), null);
  strictEqual(parseEmergencyGate({ groups: { a: ['x'] }, rules: [['missing']] }), null);
});

const S = parseSprayGate(null);
const pesticide = { rule_id: 'R', active_ingredient: 'X 5% SC', input_class: 'synthetic' } as any;
Deno.test('a pesticide waits when its rule has a threshold', () => {
  strictEqual(sprayHoldReason({ ...pesticide, etl_applicable: true }, S), 'THRESHOLD_NOT_CHECKED');
  strictEqual(sprayHoldReason({ ...pesticide, etl_applicable: false }, S), null);
});
Deno.test('a pest rule that does not say if a threshold applies waits too; disease and weed rules do not', () => {
  strictEqual(sprayHoldReason({ ...pesticide, category: 'pest', etl_applicable: null }, S), 'THRESHOLD_NOT_CHECKED');
  strictEqual(sprayHoldReason({ ...pesticide, category: 'pest', etl_applicable: false }, S), null);
  strictEqual(sprayHoldReason({ ...pesticide, category: 'disease', etl_applicable: null }, S), null);
  strictEqual(sprayHoldReason({ ...pesticide, category: 'weed', etl_applicable: null }, S), null);
});
Deno.test('a product named only in the instruction text is seen too', () => {
  const r = { rule_id: 'R', active_ingredient: null, category: 'pest', etl_applicable: true } as any;
  strictEqual(sprayHoldReason({ ...r, input_class: 'mixed_synthetic', action_text: 'If severe: spray X 75 WP 2 g/L' }, S), 'THRESHOLD_NOT_CHECKED');
  strictEqual(sprayHoldReason({ ...r, input_class: 'none', action_text: 'spray X 17.8% SL' }, S), 'THRESHOLD_NOT_CHECKED');
  strictEqual(sprayHoldReason({ ...r, input_class: 'none', action_text: 'remove the lower leaves' }, S), null);
  strictEqual(sprayHoldReason({ ...r, input_class: 'biological', action_text: 'spray Y 1% WP' }, S), null);
});
Deno.test('a matched block rule holds the pesticide', () => {
  strictEqual(sprayHoldReason({ ...pesticide, etl_applicable: false }, S, { blockRuleMatched: true }), 'BLOCK_RULE');
});
Deno.test('biological products and rules without a product are not held by the spray gate', () => {
  strictEqual(sprayHoldReason({ ...pesticide, input_class: 'biological', etl_applicable: true }, S), null);
  strictEqual(sprayHoldReason({ ...pesticide, active_ingredient: null, etl_applicable: true }, S), null);
});
Deno.test('a product with no class is treated as a pesticide', () => {
  strictEqual(sprayHoldReason({ ...pesticide, input_class: null, etl_applicable: true }, S), 'THRESHOLD_NOT_CHECKED');
});
Deno.test('a bare number is never shown as a threshold', () => {
  strictEqual(thresholdWords({ ...pesticide, etl_threshold: '5' }), '');
  strictEqual(thresholdWords({ ...pesticide, etl_threshold: '5 nymphs per leaf' }), '5 nymphs per leaf');
});
Deno.test('dose words are seen, counts are not', () => {
  for (const t of ['spray Carbendazim 50 WP', 'use 1 g/L', '240 g/acre', '1 kg per acre']) ok(hasDoseWords(t), t);
  for (const t of ['less than 10 adults per leaf', 'remove the lower leaves', 'Do not apply any treatment at this stage.']) ok(!hasDoseWords(t), t);
});

const CARDS = ['वरची पाने पिवळी पडणे [obs_keys:upper]', 'खुजे फिकट फुटवे [obs_keys:stunted]'];
Deno.test('a typed "not ..." is never taken as a tap on the card', () => {
  for (const t of ['वरची पाने पिवळी नाहीत', 'वरची पाने पिवळी पडणे असे नाही', 'ऊपर की पत्तियाँ पीली नहीं हैं', 'पिवळी']) {
    strictEqual(matchFarmerResponseToOption(t, CARDS).matched, false, t);
  }
});
Deno.test('a real tap or a card number still matches', () => {
  strictEqual(matchFarmerResponseToOption(CARDS[1], CARDS).option_index, 1);
  strictEqual(matchFarmerResponseToOption('२', CARDS).option_index, 1);
});

Deno.test('the error sentence is a real sentence in every seeded language, never the key', () => {
  const texts = ['mr', 'hi', 'en', 'ta'].map((l) => getUiString('chat.error_retry', l));
  for (const t of texts) ok(t.length > 40 && !/ERROR.?RETRY/i.test(t), t);
  deepStrictEqual(texts[3], texts[2]);
});

Deno.test('a note of another rule leaves the decision when its own checks do not pass; the matched rules stay on record', async () => {
  const rows = [
    { rule_id: 'PEST_A', category: 'pest', active_ingredient: 'X 18.5% SC', input_class: 'synthetic', etl_applicable: true },
    { rule_id: 'CARE_B', category: 'nutrition', active_ingredient: null, input_class: 'none', etl_applicable: false, action_text: 'weed the field' },
  ];
  const db = { from: () => ({ select: () => ({ in: () => Promise.resolve({ data: rows, error: null }) }) }) };
  const d: any = { primary_decision: { rule_id: 'MAIN', action_type: 'treat' },
    secondary_decisions: [{ rule_id: 'PEST_A' }, { rule_id: 'CARE_B' }], matched_responses: [{ rule_id: 'MAIN' }, { rule_id: 'PEST_A' }, { rule_id: 'CARE_B' }] };
  deepStrictEqual(await holdUncheckedNotes(db, d), ['PEST_A']);
  deepStrictEqual(d.secondary_decisions, [{ rule_id: 'CARE_B' }]);
  strictEqual(d.matched_responses.length, 3);
});
