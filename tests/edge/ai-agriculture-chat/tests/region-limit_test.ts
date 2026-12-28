// decision/spray-gate.ts: a state's own pest limit replaces the rule's limit only on land in that state.
import { strictEqual } from 'node:assert/strict';
import { withRegionLimit } from '../../../../supabase/functions/ai-agriculture-chat/decision/spray-gate.ts';

const row = { rule_id: 'R1', etl_threshold: '10% dead hearts', etl_value_min: 10 };
const limits = { 'IN-MH': { R1: '5% dead hearts' } };
for (const [name, region, l, want] of [
  ['the state has its own limit', 'IN-MH', limits, '5% dead hearts'], ['small letters', 'in-mh', limits, '5% dead hearts'],
  ['another state', 'IN-PB', limits, '10% dead hearts'], ['region unknown', null, limits, '10% dead hearts'], ['nothing stored', 'IN-MH', null, '10% dead hearts'],
] as [string, string | null, unknown, string][]) Deno.test(name, () => strictEqual(withRegionLimit(row, region, l).etl_threshold, want));
Deno.test('the old number goes with the old limit', () => strictEqual(withRegionLimit(row, 'IN-MH', limits).etl_value_min, null));
