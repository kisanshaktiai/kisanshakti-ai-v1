// Note: docs/changelog. utils/soil-rows.ts — a row that only fills the table never stands for the land.
import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { isPlaceholderSoil, isSoilTest, pickSoilRow } from '../../../../supabase/functions/ai-agriculture-chat/utils/soil-rows.ts';

const ph = { test_date: '2026-12-01', source: 'manual', data_quality_flags: ['SEEDED_PLACEHOLDER'] };
const grid = { test_date: '2026-06-01', source: 'soilgrid', data_quality_flags: { estimated: true } };
const lab = { test_date: '2026-03-01', source: 'soil_test', data_quality_flags: null };

Deno.test('a placeholder row is recognised in both flag shapes', () => {
  assertEquals(isPlaceholderSoil(ph), true);
  assertEquals(isPlaceholderSoil({ data_quality_flags: { note: 'SEEDED_PLACEHOLDER' } }), true);
  assertEquals(isPlaceholderSoil(grid), false);
});

Deno.test('only a real test counts as a soil test', () => {
  assertEquals([isSoilTest(lab), isSoilTest(grid), isSoilTest(ph), isSoilTest(null)], [true, false, false, false]);
});

Deno.test('the newest real test wins over a newer map estimate and over placeholders', () => {
  assertEquals(pickSoilRow([ph, grid, lab]), lab);
  assertEquals(pickSoilRow([ph, grid]), grid);
  assertEquals(pickSoilRow([ph]), null);
  assertEquals(pickSoilRow(lab), lab);
  assertEquals(pickSoilRow(null), null);
});
