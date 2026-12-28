// Question lane: timing of a rule, the AI's picks, and the text shown. No network, no database.
import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict';
import { readPicks, ruleBlock, type RuleOption, timingOf } from '../../../../supabase/functions/ai-agriculture-chat/decision/question-lane.ts';

const land = { stage: 'tillering', das: 37, crop: 'wheat' };
const start = new Map([['sowing', 0], ['tillering', 25], ['jointing', 50], ['harvest', 145]]);
const opt = (rule_id: string, when: RuleOption['when'] = 'now', x: Partial<RuleOption> = {}): RuleOption =>
  ({ rule_id, category: 'nutrition', text: `text ${rule_id}`, when, from_day: 60, priority: 1, treats: [], about: '', ...x });

Deno.test('a rule is now, later, earlier or any time by its own stage and age window', () => {
  deepStrictEqual(timingOf({ stage_applicable: ['tillering'] }, land, start), { when: 'now', from_day: 25 });
  deepStrictEqual(timingOf({ stage_applicable: ['harvest'] }, land, start), { when: 'later', from_day: 145 });
  strictEqual(timingOf({ stage_applicable: ['sowing'] }, land, start).when, 'earlier');
  strictEqual(timingOf({ stage_applicable: ['all'] }, land, start).when, 'any_time');
  strictEqual(timingOf({ stage_applicable: ['all'], crop_age_days_min: 0, crop_age_days_max: 30 }, land, start).when, 'earlier');
  strictEqual(timingOf({ stage_applicable: ['all'], crop_age_days_min: 40, crop_age_days_max: 45 }, land, start).when, 'later');
});
Deno.test('the AI can only pick from the list, with enough fit, at most three', () => {
  const o = ['A', 'B', 'C', 'D'].map((x) => opt(x));
  deepStrictEqual(readPicks({ answers: [{ n: 9, fit: 1 }, { n: 2, fit: 0.9 }, { n: 1, fit: 0.4 }, { n: 2, fit: 0.9 }] }, o, 0.8).map((r) => r.rule_id), ['B']);
  strictEqual(readPicks({ answers: [1, 2, 3, 4].map((n) => ({ n, fit: 1 })) }, o, 0.8).length, 3);
  deepStrictEqual(readPicks('no idea', o, 0.8), []);
});
Deno.test('the timing and the condition are said before the advice', () => {
  ok(ruleBlock(opt('A', 'later'), 37).startsWith('Not now. This is for later, from about day 60, in about 23 days'));
  ok(ruleBlock(opt('A', 'earlier'), 37).startsWith('The time for this has passed'));
  ok(ruleBlock(opt('A', 'now', { treats: ['Nitrogen deficiency'] }), 37).startsWith('Only when your crop has Nitrogen deficiency'));
  strictEqual(ruleBlock(opt('A'), 37), 'text A');
});
