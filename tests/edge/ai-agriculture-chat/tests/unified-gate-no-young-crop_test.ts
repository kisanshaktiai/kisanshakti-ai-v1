/**
 * UNIFIED DECISION GATE — the young-crop gate is gone
 *
 * CHANGE LOG (newest first):
 *   2026-12-22 UTC — Initial. Live trace_mxz0ez87_keft0q: wheat day 22, the graph confirmed a cause and a rule
 *     matched, and the gate's hardcoded day table replaced the decision with a monitoring text.
 */

import { strictEqual, ok } from 'node:assert/strict';
import { evaluateUnifiedGate, UNIFIED_GATE_VERSION } from '../../../../supabase/functions/ai-agriculture-chat/decision/unified-decision-gate.ts';

const authority = { authority: 'CROP', authority_status: 'CONFIRMED', treatments_allowed: true, reason: 'test' } as any;
// A rule decision as the option-selected path builds it: no target.pest_code / disease_code / nutrient_deficiency.
const ruleDecision = (over: Record<string, unknown> = {}) => ({
  decision_brain_source: true,
  status: 'DIAGNOSIS_COMPLETE',
  primary_decision: {
    rule_id: 'RULE_TEST_001',
    action_type: 'APPLY_PESTICIDE', // an action type the gate's own list treats as a treatment
    application_details: { product_name: 'test product', dosage_per_acre: '1 kg' },
  },
  actions_returned: [{ action_type: 'APPLY_PESTICIDE', product_name: 'test product', dosage: '1 kg' }],
  ...over,
}) as any;
const gate = (over: Record<string, unknown> = {}) => evaluateUnifiedGate({
  authority_decision: authority,
  symbolic_decision: ruleDecision(),
  crop_name: 'testcrop',
  growth_stage: 'early_stage',
  days_since_sowing: 5,
  stage_source: 'CONFIRMED',
  symptom_keys: ['some_sign'],
  decision_confidence: 70,
  ...over,
} as any);

Deno.test('a rule decision on a 5-day-old crop passes (no young-crop gate)', () => {
  const r = gate();
  strictEqual(r.treatments_allowed, true);
  strictEqual(r.response_mode, 'TREATMENT');
});

Deno.test('the result does not depend on the crop name or on the crop age', () => {
  const modes = new Set<string>();
  for (const crop of ['wheat', 'sugarcane', 'cotton', 'any_other_crop', '']) {
    for (const das of [0, 5, 22, 25, 26, 45, 46, 200]) {
      for (const stage of ['germination', 'seedling', 'vegetative', 'tillering', 'flowering']) {
        modes.add(String(gate({ crop_name: crop, days_since_sowing: das, growth_stage: stage }).response_mode));
      }
    }
  }
  strictEqual(modes.size, 1);
  ok(modes.has('TREATMENT'));
});

Deno.test('the other gates still hold: treatment without product or dose, unsafe weather, pending clarification, authority block', () => {
  const noProduct = gate({ symbolic_decision: ruleDecision({ primary_decision: { rule_id: 'R', action_type: 'APPLY_PESTICIDE' }, actions_returned: [{ action_type: 'APPLY_PESTICIDE' }] }) });
  strictEqual(noProduct.treatments_allowed, false);
  const weather = gate({ weather_safety: { safe_to_spray: false, blocking_factors: ['rain'] } });
  strictEqual(weather.treatments_allowed, false);
  const clar = gate({ pending_clarification: true });
  strictEqual(clar.response_mode, 'CLARIFICATION');
  const land = gate({ authority_decision: { authority: 'LAND', authority_status: 'CONFIRMED', treatments_allowed: false, reason: 'test' } });
  strictEqual(land.treatments_allowed, false);
});

Deno.test('no symbolic decision is still not a treatment', () => {
  strictEqual(gate({ symbolic_decision: { decision_brain_source: false } }).treatments_allowed, false);
});

Deno.test('gate version is bumped', () => { strictEqual(UNIFIED_GATE_VERSION, '2.2.0'); });

Deno.test('no crop-specific or young-crop table is left in the two gate files', async () => {
  for (const f of ['unified-decision-gate.ts', 'prescription-gate-enforcer.ts']) {
    const src = await Deno.readTextFile(new URL(`../../../../supabase/functions/ai-agriculture-chat/decision/${f}`, import.meta.url));
    ok(!/YOUNG_CROP|checkIfYoungCrop|generateYoungCropMonitoringResponse\s*\(/.test(src), f);
    ok(!/'(SUGARCANE|COTTON|RICE|WHEAT|MAIZE|SOYBEAN|GROUNDNUT|TUR|GRAM|ONION|TOMATO|CHILLI)'\s*:\s*\d+/.test(src), f);
  }
});
