// 2026-12-28 — decision/expert-answer.ts: what the AI may and may not say to the farmer.
import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { checkedSentences, EXPERT_DEFAULT, pesticideNames, refuseReason, type CheckContext } from '../../../../supabase/functions/ai-agriculture-chat/decision/expert-answer.ts';

const ctx: CheckContext = { settings: EXPERT_DEFAULT, pesticides: pesticideNames(['Carbendazim 12% + Mancozeb 63% WP', 'Copper oxychloride 50 WP', 'Endosulfan']),
  sources: 'Day 45 after sowing. Sow 4 to 6 cm deep. Pick every 3-5 days.', otherCauses: ['leaf curl'] };

Deno.test('names are split and cleaned', () => assertEquals(ctx.pesticides, ['carbendazim', 'mancozeb', 'copper oxychloride', 'endosulfan']));

for (const [text, want] of [
  ['Contact your nearest KVK for help.', 'SENDS_AWAY'],
  ['Show the plant to an agriculture officer.', 'SENDS_AWAY'],
  ['Ask a local expert before you act.', 'SENDS_AWAY'],
  ['Give 20 kg of urea to the crop.', 'DOSE'],
  ['Mix 2 ml per litre of water.', 'DOSE'],
  ['Keep the waiting period before harvest.', 'WAITING_PERIOD'],
  ['Spray mancozeb on the leaves.', 'PESTICIDE_NAME'],
  ['Imidacloprid works on sucking pests.', 'PESTICIDE_NAME'],
  ['Use a suitable fungicide.', 'PESTICIDE_ADVICE'],
  ['Repeat this after 12 days.', 'NUMBER_WITHOUT_SOURCE'],
  ['This is leaf curl.', 'NAMES_A_CAUSE'],
  ['I cannot give a number for the yield.', 'TALKS_ABOUT_ITSELF'],
  ['Do not spray a pesticide now.', null],
  ['Pick the fruit every 3 to 5 days.', null],
  ['Remove the damaged shoots and destroy them away from the field.', null],
  ['Nitrogen helps leaf growth, so do not give too much of it at flowering.', null],
] as [string, string | null][]) Deno.test(`check: ${text}`, () => assertEquals(refuseReason(text, ctx), want));

Deno.test('a bad sentence is removed and the good ones stay', () => {
  const r = checkedSentences({ answer: [{ text: 'Drain standing water. Spray carbendazim.', source: 1 }, { text: 'Remove rotten plants.', source: 0 }] }, ctx);
  assertEquals(r.kept.map((k) => k.text), ['Drain standing water.', 'Remove rotten plants.']);
  assertEquals(r.removed, ['PESTICIDE_NAME']);
});
Deno.test('without general knowledge only sourced sentences stay', () => {
  const r = checkedSentences({ answer: [{ text: 'Drain standing water.', source: 1 }, { text: 'Remove rotten plants.', source: 0 }] }, { ...ctx, settings: { ...EXPERT_DEFAULT, allow_general_knowledge: false } });
  assertEquals(r.kept.length, 1);
});
Deno.test('anything that is not the expected shape gives nothing', () => assertEquals(checkedSentences({ text: 'x' }, ctx).kept, []));
