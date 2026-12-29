// The land's own room: what is recorded, "no crop now", and the next crop. No network, no database.
import { deepStrictEqual as eq, ok } from 'node:assert/strict';
import { chooseNextCrops, emptyLines, landLines, type LandRecord, nextOccurrence, readLandAsk, type Sequence, type Settings, type Window } from '../../../../supabase/functions/ai-agriculture-chat/decision/land-room.ts';

const s: Settings = { legumes: ['green_gram', 'groundnut', 'soybean', 'chickpea'], groups: { wheat: 'grass', bajra: 'grass', tomato: 'solanaceous', onion: 'bulb' }, zone_of_university: {}, season_months: { summer: [1, 3], kharif: [6, 7], rabi: [10, 11] },
  soon_days: 75, max_options: 3, max_days: 240, ratoon_until: [2, 15], crop_alias: {}, next_crop_types: [], source_names: {} };
const w = (crop: string, season: string, from: [number, number], to: [number, number], regime = 'any', event = 'sowing'): Window => ({ crop, season, regime, event, from, to, page: '1' });
const windows = [w('groundnut', 'summer', [1, 15], [2, 15], 'irrigated'), w('groundnut', 'kharif', [6, 15], [7, 15]), w('bajra', 'summer', [1, 1], [2, 15], 'irrigated'), w('sugarcane', 'suru', [12, 15], [2, 15]),
  w('chickpea', 'rabi', [10, 20], [11, 10], 'irrigated'), w('chickpea', 'rabi', [9, 20], [10, 10], 'rainfed'), w('onion', 'rabi', [12, 1], [1, 7], 'any', 'transplanting'), w('tomato', 'summer', [2, 1], [3, 31], 'irrigated', 'transplanting')];
const seq = (x: Partial<Sequence>): Sequence => ({ after: ['wheat'], crop: 'green_gram', seasons: ['summer'], regimes: ['irrigated'], zones: [], region: null, source: 'ICAR', rule_id: 'R', soil_n_max: null, ...x });
const pick = (x: any = {}) => chooseNextCrops({ prev: 'wheat', free: '2026-12-29', today: '2026-12-29', soil_n: null, nursery: new Map([['onion', 55], ['tomato', 30]]), irrigated: true, zone: null, region: 'IN-MH', windows, sequences: [seq({})], avoid: new Map(), s, ...x });
const crops = (x: any = {}) => pick(x).map((o) => o.crop);

Deno.test('a window over the new year: open now, and its end is next year', () => {
  eq(nextOccurrence(windows[3], '2026-12-29'), { from: '2026-12-15', to: '2027-02-15' }); eq(nextOccurrence(windows[3], '2027-01-10'), { from: '2026-12-15', to: '2027-02-15' });
  eq(nextOccurrence(windows[4], '2026-12-29'), { from: '2027-10-20', to: '2027-11-10' });
});
Deno.test('after wheat on 29 December: the listed rotation first, never gram (its time has passed), never the same crop', () => {
  eq(crops(), ['green_gram', 'groundnut', 'sugarcane']); ok(!crops().includes('chickpea')); ok(!crops({ prev: 'groundnut', sequences: [] }).includes('groundnut'));
});
Deno.test('a crop whose seedlings cannot be ready in time is left out', () => { ok(!crops({ prev: 'groundnut', sequences: [] }).includes('onion')); ok(crops({ prev: 'groundnut', sequences: [], s: { ...s, max_options: 9 } }).includes('tomato')); });
Deno.test('rainfed land gets no summer or irrigated crop', () => { const got = pick({ irrigated: false, sequences: [] }); ok(got.every((o) => o.season !== 'summer')); });
Deno.test('a rule for another zone, another region or a low-nitrogen soil without a real soil test is not used', () => {
  for (const x of [{ zones: ['vidarbha'] }, { region: 'IN-PB' }, { soil_n_max: 180 }]) ok(!pick({ sequences: [seq(x)] }).some((o) => o.listed));
  ok(pick({ sequences: [seq({ soil_n_max: 180 })], soil_n: 150 }).some((o) => o.listed)); ok(pick({ sequences: [seq({ zones: ['vidarbha'] })], zone: 'vidarbha' }).some((o) => o.listed));
});
Deno.test('a crop that must not follow the last crop is left out', () => { ok(!crops({ prev: 'brinjal', sequences: [], avoid: new Map([['tomato', ['brinjal']]]), s: { ...s, max_options: 9 } }).includes('tomato')); });
const t: any = { no_crop: 'NO CROP', last_harvested: 'LAST {crop} {date}', last_unconfirmed: 'OPEN {crop}', last_no_date: 'LABEL {crop}', last_none: 'NONE', crop_now: 'NOW {crop}', variety: 'V {variety}', variety_none: 'V?', sown: 'S {date} {days}', stage: 'ST {stage}', stages: { tillering: 'फुटवे' },
  area: 'A {area}', soil: 'SO {soil}', soils: { black: 'काळी' }, soil_test_none: 'NOTEST', months: Array(12).fill('M') };
const land: LandRecord = { land_id: 'L', area: 1.5, soil: 'black', water: null, irrigated: null, region: null, zone: null, crop: null, last: { crop: 'wheat', sown: null, ended: '2026-04-25', harvested: true }, label: 'rice', soil_test: null, ndvi: null };
const id = (c: string) => c;
Deno.test('a land without a crop says so, with the last season; the label is used only when no season is recorded', () => {
  eq(landLines(land, ['variety'], t, id), ['NO CROP', 'LAST wheat 25 M 2026']); eq(emptyLines({ ...land, last: null }, t, id), ['NO CROP', 'LABEL rice']); eq(emptyLines({ ...land, last: null, label: null }, t, id), ['NO CROP', 'NONE']);
  eq(emptyLines({ ...land, last: { ...land.last!, harvested: false } }, t, id)[1], 'OPEN wheat');
});
Deno.test('a land with a crop gives its own variety and only what was asked', () => {
  const r = { ...land, crop: { code: 'wheat', variety: 'HI-1544', sown: '2026-11-30', das: 29, stage: 'tillering', free_from: null, cycle: null } };
  eq(landLines(r, ['variety'], t, id), ['NOW wheat', 'V HI-1544']); eq(landLines(r, ['crop'], t, id), ['NOW wheat', 'V HI-1544', 'S 30 M 2026 29', 'ST फुटवे']); eq(landLines(r, ['area', 'soil'], t, id), ['A 1.5', 'SO काळी', 'NOTEST']);
});
Deno.test('what the AI read: a crop only in his own words, facts only from the list', () => {
  const c = new Set(['wheat']), ty = new Set(['MARKET_PRICE_QUERY']);
  eq(readLandAsk({ ask: 'advice', crop: 'wheat', crop_words: 'गहू', type: 'market_price_query' }, 'भाव काय?', c, ty), { ask: 'advice', facts: [], crop: null, type: 'MARKET_PRICE_QUERY' });
  eq(readLandAsk({ ask: 'land', facts: ['variety', 'owner'] }, 'x', c, ty).facts, ['variety']); eq(readLandAsk({ ask: 'whatever' }, 'x', c, ty).ask, 'problem');
});
