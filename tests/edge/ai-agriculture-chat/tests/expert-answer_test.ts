// decision/expert-answer.ts: the AI picks stored facts by number; what it may and may not bring to the farmer.
import { deepStrictEqual, strictEqual } from 'node:assert/strict';
import { checkedAiText, EXPERT_DEFAULT, pesticideNames, pickedFacts, refuseReason, splitFacts, type CheckContext } from '../../../../supabase/functions/ai-agriculture-chat/decision/expert-answer.ts';

const ctx: CheckContext = { settings: EXPERT_DEFAULT, pesticides: pesticideNames(['Carbendazim 12% + Mancozeb 63% WP', 'Copper oxychloride 50 WP']), causes: ['leaf curl'], aiText: false };
const facts = ['Prune damaged shoots.', 'Keep steady irrigation.', 'Avoid heavy nitrogen.'].map((text) => ({ text, title: null }));

Deno.test('names are split and cleaned', () => deepStrictEqual(ctx.pesticides, ['carbendazim', 'mancozeb', 'copper oxychloride']));
Deno.test('only numbers of the list count, and only the stored text comes out', () => {
  const r = pickedFacts({ facts: [{ n: 2, fit: 0.9 }, { n: 9, fit: 1 }, { n: 2, fit: 0.9 }, { n: 3, fit: 0.2 }, { n: '1', fit: 1 }, { text: 'Give 20 kg urea', fit: 1 }] }, facts, EXPERT_DEFAULT);
  deepStrictEqual(r.map((f) => f.text), ['Keep steady irrigation.']);
});
Deno.test('an answer of another shape gives nothing', () => deepStrictEqual(pickedFacts({ answer: 'Spray it' }, facts, EXPERT_DEFAULT), []));
Deno.test('a stored text is split and its dose, pesticide and limit are left out', () => deepStrictEqual(
  splitFacts('Larvae bore into the shoots. ETL: 1 larva per plant. Spray mancozeb early. Give 20 kg N per acre. Irrigate every 7-10 days..', ctx),
  ['Larvae bore into the shoots.', 'Irrigate every 7-10 days.']));

Deno.test('a note stored as a code is checked and shown as words', () => deepStrictEqual(
  [splitFacts('apply_carbendazim_2g_per_kg_seed_treatment', ctx), splitFacts('pre_soak_seed_before_sowing', ctx)], [[], ['pre soak seed before sowing']]));

for (const [text, want] of [
  ['Contact your nearest KVK for help.', 'SENDS_AWAY'], ['Ask a local expert before you act.', 'SENDS_AWAY'],
  ['Mix 2 ml per litre of water.', 'DOSE'], ['Keep the waiting period before harvest.', 'WAITING_PERIOD'], ['Treat above the ETL.', 'TREATMENT_LIMIT'],
  ['Imidacloprid works on sucking pests.', 'PESTICIDE_NAME'], ['Use a suitable fungicide.', 'PESTICIDE_ADVICE'],
  ['Do not spray a pesticide now.', null], ['Irrigate every 7-10 days.', null],
] as [string, string | null][]) Deno.test(`stored fact: ${text}`, () => strictEqual(refuseReason(text, ctx), want));

for (const [text, want] of [
  ['Repeat this after 12 days.', 'NUMBER'], ['Repeat this after १२ days.', 'NUMBER'], ['Nitrogen helps leaf growth.', 'BELONGS_TO_RULES'], ['This is leaf curl.', 'BELONGS_TO_RULES'],
  ['I cannot give a number.', 'TALKS_ABOUT_ITSELF'], ['Write down every expense on the day you pay it.', null],
] as [string, string | null][]) Deno.test(`AI text: ${text}`, () => strictEqual(refuseReason(text, { ...ctx, aiText: true }), want));
Deno.test('AI text keeps only the sentences that pass', () => deepStrictEqual(
  checkedAiText({ answer: [{ text: 'Write down every expense. Add 5 percent for risk.' }] }, ctx), ['Write down every expense.']));
Deno.test('without a setting the AI may write for no question type', () => deepStrictEqual(EXPERT_DEFAULT.ai_text_intents, []));
