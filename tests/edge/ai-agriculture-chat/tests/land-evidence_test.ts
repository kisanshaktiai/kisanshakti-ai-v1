// Note: docs/changelog. Tests decision/land-evidence.ts: the "what this land shows" block is built from stored sentences only.
import { assertEquals, assert } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { landEvidenceText, summarizeWeather } from '../../../../supabase/functions/ai-agriculture-chat/decision/land-evidence.ts';

const TEXTS = {
  land_evidence_texts: { en: {
    title: 'What this land shows:', stage: 'Crop is {days} days old, in {stage} stage.', stage_only: 'Crop is in {stage} stage.',
    weather: 'In the last {days} days {values}.', tmean: 'mean temperature {v} degrees', trange: 'minimum {min} to maximum {max} degrees',
    rh: 'mean humidity {v} percent', rain: 'rain {v} mm',
    fit: 'This weather suits {cause}.', unfit: 'This weather does not suit {cause}.', partly: 'This weather partly suits {cause}.',
    dry: 'Soil moisture is low, the crop is under water stress.', moist: 'The soil has enough moisture.',
    greenness: 'Satellite greenness index {value} ({date}).',
  } },
  land_room_texts: { en: { stages: { grand_growth: 'grand growth' } } },
} as Record<string, any>;

const env = (days: number, over = {}, skipNewest = 0) => {
  const m = new Map<string, any>();
  for (let i = skipNewest; i < days + skipNewest; i++) {
    const d = new Date(Date.UTC(2026, 11, 29) - i * 864e5).toISOString().slice(0, 10);
    m.set(d, { tmean_c: 26, tmax_c: 31, tmin_c: 18, rh_pct: 70, rain_mm: 2, depletion_ratio: 0.4, ...over });
  }
  return { land_id: 'L', as_of: '2026-12-29', days: m, soil: null } as any;
};

Deno.test('seven recorded days give mean, range, humidity and rain', () => {
  const w = summarizeWeather(env(7))!;
  assertEquals([w.tmean, w.tmax, w.tmin, w.rh, w.rain], [26, 31, 18, 70, 14]);
});

Deno.test('fewer than five recorded days give no value', () => {
  const w = summarizeWeather(env(4))!;
  assertEquals([w.tmean, w.rh, w.rain], [null, null, null]);
});

Deno.test('block carries stage, weather, cause fit, water and greenness', () => {
  const out = landEvidenceText({
    language: 'en', das: 172, stage: 'grand_growth', env: env(7), cause: 'Pokkah Boeng',
    fit: { passed: 2, failed: 0, no_data: [], checks: [], ruled_out: null } as any,
    ndvi: { value: 0.3123, date: '2026-12-24' },
  }, TEXTS)!;
  assertEquals(out.title, 'What this land shows:');
  assert(out.text.includes('172 days old, in grand growth stage'), out.text);
  assert(out.text.includes('mean temperature 26 degrees'), out.text);
  assert(out.text.includes('This weather suits Pokkah Boeng.'), out.text);
  assert(out.text.includes('enough moisture'), out.text);
  assert(out.text.includes('0.31 (24-12-2026)'), out.text);
});

Deno.test('a record three days old is not told as current', () => {
  assertEquals(summarizeWeather(env(7, {}, 3)), null);
  assertEquals(summarizeWeather(env(7, {}, 2))!.tmean, 26);
});

Deno.test('a cause the weather opposes, and a dry soil, are said so', () => {
  const out = landEvidenceText({
    language: 'en', das: null, stage: null, env: env(7, { depletion_ratio: 1.2 }), cause: 'Yellow Rust',
    fit: { passed: 0, failed: 2, no_data: [], checks: [], ruled_out: null } as any, ndvi: null,
  }, TEXTS)!;
  assert(out.text.includes('does not suit Yellow Rust'), out.text);
  assert(out.text.includes('under water stress'), out.text);
});

Deno.test('no stored sentence in this language → no block', () => {
  assertEquals(landEvidenceText({ language: 'mr', das: 10, stage: 'tillering', env: env(7), cause: 'X', fit: null, ndvi: null }, TEXTS), null);
});

Deno.test('nothing known → no block', () => {
  assertEquals(landEvidenceText({ language: 'en', das: null, stage: null, env: null, cause: null, fit: null, ndvi: null }, TEXTS), null);
});
