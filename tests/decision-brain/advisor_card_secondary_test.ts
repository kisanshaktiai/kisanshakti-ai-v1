// deno test --allow-read --allow-env --allow-net --no-lock --node-modules-dir=none --no-check advisor_card_secondary_test.ts
//
// 2026-12-12 — advisor card of the live turn of 2026-12-12 01:53 UTC (brinjal weed). The decision below is the
// stored metadata.decision_brain_data of that message, trimmed to the fields the card reads:
//   • secondary_decisions held BRINJAL_WEED_MANUAL_001 as a flat entry, and the card showed nothing of it;
//   • the card's "how" list showed a product line made of two words of the action text ("coriander 1").
import { assertEquals, assert } from './assert.ts';

const BASE = Deno.env.get('BRAIN_SRC') ?? '../../supabase/functions/ai-agriculture-chat';
const { buildAdvisorCard } = await import(`${BASE}/agents/advisor-card.ts`);

const PRIMARY_TEXT = 'Sow coriander 1 row between every 2 rows of brinjal at transplanting. Plant marigold (Tagetes erecta) on field borders for nematode suppression + thrips trap.';
const MANUAL_TEXT = 'Hand-hoe between plant rows at 25-30 DAT; second weeding at 50-60 DAT. Combine with earthing-up at second weeding to bury weeds + form ridges.';
const live = () => ({
  primary_decision: {
    action_type: 'RECOMMEND', rule_id: 'BRINJAL_WEED_INTERCROP_001',
    application_details: {
      rule_id: 'BRINJAL_WEED_INTERCROP_001', product_name: 'coriander 1', product_type: 'IPM', active_ingredient: null,
      action_text: PRIMARY_TEXT, reason_text: null,
      cause: 'Coriander/marigold intercrop reduces weed pressure 30-40 pct AND suppresses BFSB (TNAU David 2001 study).',
    },
  },
  secondary_decisions: [{
    rule_id: 'BRINJAL_WEED_MANUAL_001', action_type: 'RECOMMEND', priority: 1, confidence_score: 0.7,
    cause: 'Manual weeding at 25-30 DAT and 50-60 DAT — primary method especially for organic farms.',
    action_text: MANUAL_TEXT, reason_text: null, dosage_per_acre: null,
  }],
});
const card = (decision: any) => buildAdvisorCard({ decision, lang: 'en', supabase: null });

Deno.test('AC1 a flat secondary decision reaches the card extras', async () => {
  const c = await card(live());
  assert(c, 'card built');
  assert(c.extras.some((e: any) => e.text === MANUAL_TEXT), 'manual weeding must be listed in extras');
});

Deno.test('AC2 a rule-built decision with no active ingredient shows no product line', async () => {
  const c = await card(live());
  assert(!c.how_lines.some((l: string) => l.toLowerCase().includes('coriander 1')), `how_lines=${JSON.stringify(c.how_lines)}`);
});

Deno.test('AC3 a rule-built decision with an active ingredient still shows it with its dose', async () => {
  const d = live();
  d.primary_decision.application_details.active_ingredient = 'pendimethalin 30% EC' as any;
  (d.primary_decision.application_details as any).dosage_per_acre = '1.3 L/acre';
  const c = await card(d);
  assertEquals(c.how_lines[0], 'pendimethalin 30% EC — 1.3 L/acre');
});

Deno.test('AC4 a decision that is not rule-built keeps its product_name line (unchanged)', async () => {
  const c = await card({ primary_decision: { action_type: 'RECOMMEND', application_details: { product_name: 'Neem Oil 1%', action_text: 'Spray in the evening.' } } });
  assertEquals(c.how_lines[0], 'Neem Oil 1%');
});

Deno.test('AC5 the nested secondary shape is still read, and a secondary that repeats the primary action is not listed twice', async () => {
  const d = live();
  d.secondary_decisions = [
    { rule_id: 'X_NESTED', cause: 'nested', application_details: { action_text: 'Nested action text.' } } as any,
    { rule_id: 'X_SAME', cause: 'same', action_text: PRIMARY_TEXT } as any,
  ];
  const c = await card(d);
  assertEquals(c.extras.map((e: any) => e.text), ['Nested action text.']);
});
