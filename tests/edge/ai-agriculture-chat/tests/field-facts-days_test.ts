// Spray days from the forecast, and a variety field that only repeats the crop's name.
import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { sprayDays } from '../../../../supabase/functions/ai-agriculture-chat/decision/field-facts.ts';
import { realVariety } from '../../../../supabase/functions/ai-agriculture-chat/decision/land-room.ts';

const d = (wind: number | null, rain: number | null) => ({ wind_speed_kmh: wind, rain_probability_percent: rain });

Deno.test('a day is suitable only when both wind and rain are known and within the stored limits', () => {
  const got = sprayDays([['2027-01-01', d(11.2, 0)], ['2027-01-02', d(5, 60)], ['2027-01-03', d(10, 30)], ['2027-01-04', d(null, 0)]], 10, 30)!;
  assertEquals(got.good.map(([x]) => x), ['2027-01-03']);
  assertEquals(got.bad, [{ date: '2027-01-01', why: 'wind 12 km/h' }, { date: '2027-01-02', why: 'rain chance 60%' }]);
});
Deno.test('no stored limit or no known day: nothing is said', () => {
  assertEquals(sprayDays([['2027-01-01', d(1, 0)]], null, 30), null);
  assertEquals(sprayDays([['2027-01-01', d(null, null)]], 10, 30), null);
});
Deno.test('the crop name in the variety field is not a variety', () => {
  assertEquals(realVariety('Sugarcane', 'sugarcane', 'Sugarcane'), null);
  assertEquals(realVariety('Co 86032', 'sugarcane'), 'Co 86032');
  assertEquals(realVariety('', 'wheat'), null);
});
