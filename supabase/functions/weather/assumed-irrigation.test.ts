// Run: deno test supabase/functions/weather/assumed-irrigation.test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { assumedIrrigationForDay } from "./assumed-irrigation.ts";
import { waterStressKs } from "./water-demand.ts";

const base = { irrigated: true, depletionMm: 70, rawMm: 64, tawMm: 160, recordedEventsToday: 0, alreadyBookedToday: false };

Deno.test("FAO-56 scheduling: refill when depletion reaches RAW, net depth = depletion", () => {
  assertEquals(assumedIrrigationForDay(base), { netDepthMm: 70, basis: "fao56_refill_at_raw" });
  assertEquals(assumedIrrigationForDay({ ...base, depletionMm: 64 }), { netDepthMm: 64, basis: "fao56_refill_at_raw" });
  assertEquals(assumedIrrigationForDay({ ...base, depletionMm: 63.9 }), null);
});

Deno.test("a bucket that ran to the wilting point for want of any record is reset, and labelled as a reset", () => {
  assertEquals(assumedIrrigationForDay({ ...base, depletionMm: 160 }), { netDepthMm: 160, basis: "state_reset_no_irrigation_record" });
  assertEquals(assumedIrrigationForDay({ ...base, depletionMm: 175 })?.netDepthMm, 160);
});

Deno.test("nothing is assumed for a rainfed land, on a day with a recorded irrigation, or twice in a day", () => {
  assertEquals(assumedIrrigationForDay({ ...base, irrigated: false }), null);
  assertEquals(assumedIrrigationForDay({ ...base, recordedEventsToday: 1 }), null);
  assertEquals(assumedIrrigationForDay({ ...base, alreadyBookedToday: true }), null);
  assertEquals(assumedIrrigationForDay({ ...base, tawMm: 0 }), null);
  assertEquals(assumedIrrigationForDay({ ...base, depletionMm: NaN }), null);
});

Deno.test("60-day run, tomato of FAO-56 Example 37 (TAW 160, p 0.40, ETc 6 mm/day): the field is never stressed and is watered every 11 days", () => {
  const taw = 160, p = 0.40, raw = p * taw, etc = 6;
  let dr = 0, carry = 0, irrigations = 0, minKs = 1;
  const days: number[] = [];
  for (let d = 1; d <= 60; d++) {
    const afterIrrigation = Math.max(0, dr - carry);
    const ks = waterStressKs(afterIrrigation, taw, p);
    minKs = Math.min(minKs, ks);
    dr = afterIrrigation + etc * ks;
    carry = 0;
    const a = assumedIrrigationForDay({ irrigated: true, depletionMm: dr, rawMm: raw, tawMm: taw, recordedEventsToday: 0, alreadyBookedToday: false });
    if (a) { carry = a.netDepthMm; irrigations++; days.push(d); }
  }
  assertEquals(minKs, 1);
  assertEquals(days.slice(0, 3), [11, 22, 33]); // 64 mm RAW / 6 mm a day -> day 11 (66 mm), then every 11 days
  assertEquals(irrigations, 5);
});

import { seedbedIrrigationAtSeasonStart } from "./assumed-irrigation.ts";

const seedbedBase = { irrigated: true, cropNewToEngine: true, planted: true, plantedWithinLookback: true, irrigationSincePlanting: false, depletionMm: 38.7, tawMm: 38.7, recordedEventsToday: 0, alreadyBookedToday: false };

Deno.test("seedbed: a newly planted irrigated crop starts with the root zone refilled, once", () => {
  assertEquals(seedbedIrrigationAtSeasonStart(seedbedBase), { netDepthMm: 38.7, basis: "seedbed_moist_at_season_start" });
  // Below the readily available water too: the seedbed is moist whatever the empty field's state was.
  assertEquals(seedbedIrrigationAtSeasonStart({ ...seedbedBase, depletionMm: 12, tawMm: 40 })?.netDepthMm, 12);
});

Deno.test("seedbed: never for rainfed land, a crop already running, a future or long-past planting, or after any irrigation", () => {
  for (const change of [
    { irrigated: false }, { cropNewToEngine: false }, { planted: false }, { plantedWithinLookback: false },
    { irrigationSincePlanting: true }, { alreadyBookedToday: true }, { recordedEventsToday: 1 }, { depletionMm: 0 },
  ]) assertEquals(seedbedIrrigationAtSeasonStart({ ...seedbedBase, ...change }), null);
});
