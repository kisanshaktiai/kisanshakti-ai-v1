/**
 * EMERGENCE GATE — regression tests
 *
 * CHANGE LOG (newest first):
 *   2026-12-21 UTC — Initial. Live case: wheat on Devale Mala sown 2026-12-17, asked about yellow leaves on
 *     day 3 (trace_mxvwxapk_5hz3nt), got lower-leaf / upper-leaf yellowing cards.
 */

import { strictEqual, deepStrictEqual } from 'node:assert/strict';
import {
  decideEmergenceGate,
  evaluateEmergenceGate,
  intentOutsideGate,
  renderEmergenceMessage,
  formatAnchorDate,
  wholeDaysSince,
  type EmergenceGateConfig,
} from '../../../../supabase/functions/ai-agriculture-chat/decision/emergence-gate.ts';
import { preloadSystemConfig } from '../../../../supabase/functions/ai-agriculture-chat/utils/db-ssot/system-config-cache.ts';
import { loadCropNames } from '../../../../supabase/functions/ai-agriculture-chat/utils/crop-names-cache.ts';

const CONFIG: EmergenceGateConfig = {
  enabled: true,
  clarification_modes: ['SYMPTOM_DRIVEN', 'DIFFERENTIAL', 'AUTO'],
  exempt_intents: ['EMERGENCE_FAILURE', 'PEST_PRESENCE_VISIBLE', 'WEED_PROBLEM'],
  param_statuses: ['reviewed', 'approved'],
};

const WHEAT_ANY = { soil_texture: 'any', question_prompt_min_day: 6, question_prompt_max_day: 10, source_id: 'IJAS_WHEAT_SOWING_WATER_STRESS_IARI_2021', verification_status: 'reviewed' };

function gate(state: string, anchorDate: string, extra: Record<string, unknown> = {}) {
  return { state, crop: 'wheat', signal: { anchor: { anchor_type: 'sowing', anchor_date: anchorDate, reason: 'resolved', ...extra }, soil_texture: 'any' } };
}

const base = {
  config: CONFIG,
  intentCode: 'YELLOWING',
  clarificationMode: 'SYMPTOM_DRIVEN',
  cropCode: 'wheat',
  params: [WHEAT_ANY],
};

Deno.test('EMERGENCE_GATE · Devale Mala: wheat day 3, earliest day 6 → gate applies', () => {
  const r = decideEmergenceGate({ ...base, gate: gate('unconfigured', '2026-12-17'), now: new Date('2026-12-20T14:09:17Z') });
  strictEqual(r.applies, true);
  strictEqual(r.reason, 'before_earliest_emergence_day');
  strictEqual(r.das, 3);
  strictEqual(r.min_day, 6);
  strictEqual(r.params_source, 'IJAS_WHEAT_SOWING_WATER_STRESS_IARI_2021');
});

Deno.test('EMERGENCE_GATE · day equal to the earliest day → gate does not apply', () => {
  const r = decideEmergenceGate({ ...base, gate: gate('unconfigured', '2026-12-17'), now: new Date('2026-12-23T05:00:00Z') });
  strictEqual(r.applies, false);
  strictEqual(r.reason, 'past_earliest_emergence_day');
  strictEqual(r.das, 6);
});

Deno.test('EMERGENCE_GATE · Kodoli Mala: wheat day 21 → gate does not apply', () => {
  const r = decideEmergenceGate({ ...base, gate: gate('unconfigured', '2026-11-30'), now: new Date('2026-12-21T10:00:00Z') });
  strictEqual(r.applies, false);
  strictEqual(r.das, 21);
});

Deno.test('EMERGENCE_GATE · emergence recorded by the farmer → gate does not apply', () => {
  const r = decideEmergenceGate({ ...base, gate: gate('confirmed', '2026-12-17'), now: new Date('2026-12-19T00:00:00Z') });
  strictEqual(r.applies, false);
  strictEqual(r.reason, 'emergence_recorded');
});

Deno.test('EMERGENCE_GATE · farmer said nothing came up → gate does not apply (failure flow owns it)', () => {
  const r = decideEmergenceGate({ ...base, gate: gate('failure_suspected', '2026-12-17'), now: new Date('2026-12-19T00:00:00Z') });
  strictEqual(r.applies, false);
  strictEqual(r.reason, 'farmer_reported_no_emergence');
});

Deno.test('EMERGENCE_GATE · contradictory nursery / transplant dates → gate does not apply', () => {
  const r = decideEmergenceGate({ ...base, gate: gate('unconfigured', '2026-12-17', { needs_farmer_clarification: true }), now: new Date('2026-12-19T00:00:00Z') });
  strictEqual(r.applies, false);
  strictEqual(r.reason, 'anchor_needs_clarification');
});

Deno.test('EMERGENCE_GATE · no crop on the land → gate does not apply', () => {
  const r = decideEmergenceGate({ ...base, gate: { state: 'not_applicable', reason: 'no_crop' }, now: new Date('2026-12-19T00:00:00Z') });
  strictEqual(r.applies, false);
  strictEqual(r.reason, 'gate_not_applicable:no_crop');
});

Deno.test('EMERGENCE_GATE · intents: exempt, direct-mode and missing are outside the gate', () => {
  strictEqual(intentOutsideGate(CONFIG, 'EMERGENCE_FAILURE', 'SYMPTOM_DRIVEN'), 'intent_exempt:EMERGENCE_FAILURE');
  strictEqual(intentOutsideGate(CONFIG, 'pest_presence_visible', 'symptom_driven'), 'intent_exempt:PEST_PRESENCE_VISIBLE');
  strictEqual(intentOutsideGate(CONFIG, 'IRRIGATION_SCHEDULING_QUERY', 'DIRECT'), 'mode_not_gated:DIRECT');
  strictEqual(intentOutsideGate(CONFIG, 'YELLOWING', null), 'mode_not_gated:none');
  strictEqual(intentOutsideGate(CONFIG, '', 'SYMPTOM_DRIVEN'), 'no_intent');
  strictEqual(intentOutsideGate(CONFIG, 'YELLOWING', 'SYMPTOM_DRIVEN'), null);
  strictEqual(intentOutsideGate({ ...CONFIG, enabled: false }, 'YELLOWING', 'SYMPTOM_DRIVEN'), 'gate_disabled');
  strictEqual(intentOutsideGate({}, 'YELLOWING', 'SYMPTOM_DRIVEN'), 'gate_disabled');
});

Deno.test('EMERGENCE_GATE · draft parameter rows and rows without a day are not used', () => {
  const draft = { ...WHEAT_ANY, verification_status: 'draft' };
  const noDay = { ...WHEAT_ANY, question_prompt_min_day: null };
  const r = decideEmergenceGate({ ...base, params: [draft, noDay], gate: gate('unconfigured', '2026-12-17'), now: new Date('2026-12-19T00:00:00Z') });
  strictEqual(r.applies, false);
  strictEqual(r.reason, 'no_published_emergence_day');
});

Deno.test('EMERGENCE_GATE · the land soil texture row wins over the any row', () => {
  const clay = { ...WHEAT_ANY, soil_texture: 'clay', question_prompt_min_day: 8 };
  const g = { ...gate('unconfigured', '2026-12-17'), signal: { anchor: { anchor_date: '2026-12-17' }, soil_texture: 'clay' } };
  const r = decideEmergenceGate({ ...base, params: [WHEAT_ANY, clay], gate: g, now: new Date('2026-12-24T00:00:00Z') });
  strictEqual(r.das, 7);
  strictEqual(r.min_day, 8);
  strictEqual(r.applies, true);
});

Deno.test('EMERGENCE_GATE · anchor in the future → gate does not apply', () => {
  const r = decideEmergenceGate({ ...base, gate: gate('unconfigured', '2026-12-30'), now: new Date('2026-12-21T00:00:00Z') });
  strictEqual(r.applies, false);
  strictEqual(r.reason, 'anchor_in_future_or_unreadable');
});

Deno.test('EMERGENCE_GATE · helpers', () => {
  strictEqual(wholeDaysSince('2026-12-17', new Date('2026-12-20T23:59:00Z')), 3);
  strictEqual(wholeDaysSince('bad', new Date()), null);
  strictEqual(formatAnchorDate('2026-12-17'), '17-12-2026');
});

function fakeSupabase(opts: { gate?: any; ctx?: any; params?: any[]; config?: any[]; crops?: any[]; rpcCalls?: string[] }) {
  return {
    rpc: (name: string) => {
      opts.rpcCalls?.push(name);
      if (name === 'check_germination_gate') return Promise.resolve({ data: opts.gate, error: null });
      if (name === 'resolve_crop_context') return Promise.resolve({ data: opts.ctx ?? [], error: null });
      return Promise.resolve({ data: null, error: { message: 'unknown rpc' } });
    },
    from: (table: string) => {
      const rows = table === 'germination_gate_params' ? (opts.params ?? [])
        : table === 'system_config' ? (opts.config ?? [])
        : table === 'crops' ? (opts.crops ?? []) : [];
      const q: any = {
        select: () => q, eq: () => q, in: () => q,
        range: () => Promise.resolve({ data: rows, error: null }),
        then: (res: any) => Promise.resolve({ data: rows, error: null }).then(res),
      };
      return q;
    },
  };
}

Deno.test('EMERGENCE_GATE · evaluate: a direct-mode turn makes no database call', async () => {
  const calls: string[] = [];
  const r = await evaluateEmergenceGate({
    supabase: fakeSupabase({ rpcCalls: calls }), landId: 'land-1', intentCode: 'IRRIGATION_QUERY', clarificationMode: 'DIRECT', config: CONFIG,
  });
  strictEqual(r.applies, false);
  deepStrictEqual(calls, []);
});

Deno.test('EMERGENCE_GATE · evaluate: crop read from resolve_crop_context when the gate result has none', async () => {
  const calls: string[] = [];
  const g = { state: 'waiting', signal: { anchor: { anchor_date: '2026-12-17' }, soil_texture: 'any' } };
  const r = await evaluateEmergenceGate({
    supabase: fakeSupabase({ gate: g, ctx: [{ crop_code: 'wheat' }], params: [WHEAT_ANY], rpcCalls: calls }),
    landId: 'land-1', intentCode: 'YELLOWING', clarificationMode: 'SYMPTOM_DRIVEN', config: CONFIG, now: new Date('2026-12-20T00:00:00Z'),
  });
  deepStrictEqual(calls, ['check_germination_gate', 'resolve_crop_context']);
  strictEqual(r.applies, true);
  strictEqual(r.crop_code, 'wheat');
});

Deno.test('EMERGENCE_GATE · evaluate: no land → gate does not apply', async () => {
  const r = await evaluateEmergenceGate({ supabase: fakeSupabase({}), landId: null, intentCode: 'YELLOWING', clarificationMode: 'SYMPTOM_DRIVEN', config: CONFIG });
  strictEqual(r.reason, 'no_land');
});

Deno.test('EMERGENCE_GATE · text: DB template, crop name in the farmer language, English fallback, none → null', async () => {
  const sb = fakeSupabase({
    config: [
      { config_key: 'emergence_pending_en', config_value: '{crop} sown {sow_date}, day {das}; up from day {min_day}.' },
      { config_key: 'emergence_pending_mr', config_value: '{crop} {sow_date} दिवस {das}, {min_day}' },
    ],
    crops: [{ value: 'wheat', label: 'Wheat', label_mr: 'गहू' }],
  });
  await preloadSystemConfig(sb, { force: true });
  await loadCropNames(sb);
  const res = { applies: true, reason: 'x', crop_code: 'wheat', anchor_date: '2026-12-17', das: 3, min_day: 6 };
  deepStrictEqual(renderEmergenceMessage(res, 'en'), { text: 'Wheat sown 17-12-2026, day 3; up from day 6.', lang_used: 'en' });
  deepStrictEqual(renderEmergenceMessage(res, 'mr'), { text: 'गहू 17-12-2026 दिवस 3, 6', lang_used: 'mr' });
  deepStrictEqual(renderEmergenceMessage(res, 'ta'), { text: 'Wheat sown 17-12-2026, day 3; up from day 6.', lang_used: 'en' });

  await preloadSystemConfig(fakeSupabase({ config: [{ config_key: 'other', config_value: 1 }] }), { force: true });
  strictEqual(renderEmergenceMessage(res, 'en'), null);
});
