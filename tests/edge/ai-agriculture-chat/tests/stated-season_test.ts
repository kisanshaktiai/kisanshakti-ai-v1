// A field without a running season: reading the farmer's crop, date and method, and what follows from it.
import { deepStrictEqual as assertEquals } from 'node:assert/strict';
import { type CropOption, nextSeasonStep, readSeasonAnswer, type StatedSeason } from '../../../../supabase/functions/ai-agriculture-chat/decision/stated-season.ts';
import { timingOf } from '../../../../supabase/functions/ai-agriculture-chat/decision/question-lane.ts';

const m = (code: string, last_day: number, nursery_days: number | null = null, cycle = 'universal') => ({ code, cycle, names: [code], last_day, nursery_days });
const crops: CropOption[] = [
  { crop_code: 'sugarcane', names: ['Sugarcane', 'ऊस'], methods: [m('sett_planted', 390, null, 'plant'), m('ratoon', 365, null, 'ratoon')] },
  { crop_code: 'chilli', names: ['Chilli', 'मिरची'], methods: [m('transplanted', 200, 30)] },
  { crop_code: 'wheat', names: ['Wheat', 'गहू'], methods: [m('direct_seeded', 160)] },
];
const today = '2026-12-29', types = new Set(['VARIETY_SELECTION_QUERY']);
const read = (raw: any, msg: string) => readSeasonAnswer(raw, msg, crops, types, today);
const step = (raw: any, message: string, prev: StatedSeason | null = null, recorded: string | null = null) =>
  nextSeasonStep({ prev, read: read(raw, message), message, landId: 'L', recorded, photoId: null, crops, today });

Deno.test('a crop or date that is not in his own words is not taken', () => {
  const r = read({ crop: 'wheat', crop_words: 'गहू', date: '2026-11-10', date_words: '10 नोव्हेंबर', asks: true }, 'पाने पिवळी पडली');
  assertEquals([r.crop, r.date], [null, null]);
  assertEquals(read({ crop: 'mango', crop_words: 'आंबा' }, 'आंबा').crop, null);
});
Deno.test('a date in the future is read as last year\'s day', () => {
  assertEquals(read({ date: '2026-12-31', date_words: '31 डिसेंबर' }, '31 डिसेंबर').date, '2025-12-31');
});
Deno.test('a problem without a season asks for crop and date, then goes on with the first question', () => {
  const a = step({ asks: true, needs_standing_crop: true }, 'पाने पिवळी पडली');
  assertEquals(a.kind === 'ask' && a.missing, ['crop', 'date']);
  const b = step({ crop: 'wheat', crop_words: 'गहू', date: '2026-11-10', date_words: '10 नोव्हेंबर', asks: false }, 'गहू, 10 नोव्हेंबर', a.state);
  assertEquals(b.kind, 'ready');
  assertEquals(b.kind === 'ready' && [b.question, b.state.sow_date, b.state.method, b.state.complete], ['पाने पिवळी पडली', '2026-11-10', 'direct_seeded', true]);
});
Deno.test('the recorded crop is offered, and a crop grown in more ways needs the way', () => {
  const a = step({ asks: true, date: '2026-07-10', date_words: '10 जुलै' }, '10 जुलैचा ऊस पिवळा पडला', null, 'sugarcane');
  assertEquals(a.kind === 'ask' && a.missing, ['method']);
  const b = step({ method: 'ratoon', method_words: 'खोडवा', asks: false }, 'खोडवा', a.state);
  assertEquals(b.kind === 'ready' && [b.state.cycle, b.state.sow_date], ['ratoon', '2026-07-10']);
});
Deno.test('another crop does not keep the first crop\'s date', () => {
  const a = step({ asks: true, date: '2026-07-10', date_words: '10 जुलै' }, '10 जुलै', null, 'sugarcane');
  const b = step({ crop: 'wheat', crop_words: 'गहू', asks: false }, 'गहू', a.state);
  assertEquals(b.kind === 'ask' && b.missing, ['date']);
});
Deno.test('a nursery crop: the second date follows from the nursery length', () => {
  const a = step({ crop: 'chilli', crop_words: 'मिरची', date: '2026-11-30', date_words: '30 नोव्हेंबर', date_is: 'transplanting', asks: true }, 'मिरची 30 नोव्हेंबर लावली, पाने गळतात');
  assertEquals(a.kind === 'ready' && [a.state.sow_date, a.state.transplant_date], ['2026-10-31', '2026-11-30']);
  const b = step({ crop: 'chilli', crop_words: 'मिरची', date: '2026-12-20', date_words: '20 डिसेंबर', asks: true }, 'मिरची 20 डिसेंबर पेरली');
  assertEquals(b.kind === 'ready' && b.state.transplant_date, null);
});
Deno.test('a date of an earlier season is asked again', () => {
  const a = step({ crop: 'wheat', crop_words: 'गहू', date: '2025-11-10', date_words: 'नोव्हेंबर 2025', asks: true }, 'गहू नोव्हेंबर 2025');
  assertEquals(a.kind === 'ask' && a.missing, ['date']);
});
Deno.test('a question that needs no standing crop is answered at once', () => {
  const a = step({ asks: true, needs_standing_crop: false, type: 'VARIETY_SELECTION_QUERY' }, 'कोणती जात चांगली?', null, 'wheat');
  assertEquals(a.kind === 'question' && [a.crop, a.type], ['wheat', 'VARIETY_SELECTION_QUERY']);
  assertEquals(step({ asks: true, needs_standing_crop: false, type: 'VARIETY_SELECTION_QUERY' }, 'कोणती जात चांगली?').kind, 'ask');
});
Deno.test('with no standing crop, work at sowing is for now and later work is later, never "the time has passed"', () => {
  const land = { stage: null, das: null, crop: 'wheat' };
  assertEquals(timingOf({ crop_age_days_min: 0, crop_age_days_max: 5 }, land, new Map()).when, 'now');
  assertEquals(timingOf({ crop_age_days_min: 30, crop_age_days_max: 45 }, land, new Map()), { when: 'later', from_day: 30 });
});
