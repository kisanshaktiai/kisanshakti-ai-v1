import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  litresForDepth, REASON_EMITTER_COUNT_UNKNOWN, REASON_NO_EQUIPMENT, REASON_PUMP_BELOW_SYSTEM,
  REASON_PUMP_ESTIMATE_NOT_AVAILABLE, runTime, systemOutput,
} from "../../../supabase/functions/_shared/irrigation-system-output.ts";

Deno.test("no equipment entered -> no flow, no run time, reason given", () => {
  const o = systemOutput({}, 1);
  assertEquals(o.flowLph, null);
  assertEquals(o.reasons, [REASON_NO_EQUIPMENT]);
  assertEquals(runTime(40000, o), null);
});

Deno.test("pump power alone is never turned into a discharge", () => {
  const o = systemOutput({ pump_power_hp: 5 }, 1);
  assertEquals(o.flowLph, null);
  assertEquals(o.reasons, [REASON_PUMP_ESTIMATE_NOT_AVAILABLE]);
});

Deno.test("drip: emitters from land area and the two spacings", () => {
  // 1 acre, laterals 1.5 m apart, drippers 0.5 m apart, 4 L/h each
  const o = systemOutput({ emitter_discharge_lph: 4, emitter_spacing_m: 0.5, lateral_spacing_m: 1.5 }, 1);
  assertEquals(o.emitterCount, 5395); // floor(4046.8564224 / 0.75)
  assertEquals(o.flowLph, 21580);
  assertEquals(o.basis, "emitter_rated");
});

Deno.test("drip: entered count wins over spacing; lateral length wins over area", () => {
  assertEquals(systemOutput({ emitter_discharge_lph: 2, emitter_count: 1000, emitter_spacing_m: 0.5, lateral_spacing_m: 1.5 }, 1).flowLph, 2000);
  assertEquals(systemOutput({ emitter_discharge_lph: 2, lateral_total_length_m: 600, emitter_spacing_m: 0.4, lateral_spacing_m: 1.5 }, 1).emitterCount, 1500);
});

Deno.test("emitter rate without any way to count emitters -> reason, no flow", () => {
  const o = systemOutput({ emitter_discharge_lph: 4 }, 1);
  assertEquals(o.flowLph, null);
  assertEquals(o.reasons, [REASON_EMITTER_COUNT_UNKNOWN]);
});

Deno.test("sprinkler: nozzle count times nozzle rate", () => {
  const o = systemOutput({ emitter_discharge_lph: 1200, emitter_count: 8 }, 2);
  assertEquals(o.flowLph, 9600);
});

Deno.test("rain pipe: discharge per metre times pipe length", () => {
  const o = systemOutput({ pipe_discharge_lph_per_m: 50, lateral_total_length_m: 200 }, 1);
  assertEquals(o.flowLph, 10000);
  assertEquals(o.basis, "rain_pipe_rated");
});

Deno.test("pump: drum test, direct measurement and nameplate, in that order of trust", () => {
  assertEquals(systemOutput({ measured_fill_volume_l: 200, measured_fill_seconds: 40 }, 1).flowLph, 18000);
  assertEquals(systemOutput({ measured_discharge_lph: 15000, measured_fill_volume_l: 200, measured_fill_seconds: 40, pump_rated_discharge_lps: 9 }, 1).flowLph, 15000);
  const plate = systemOutput({ pump_rated_discharge_lps: 6 }, 1);
  assertEquals(plate.flowLph, 21600);
  assertEquals(plate.basis, "pump_nameplate");
});

Deno.test("a pump smaller than the system demand limits the flow and is flagged", () => {
  const o = systemOutput({ emitter_discharge_lph: 4, emitter_count: 5000, measured_discharge_lph: 12000 }, 1);
  assertEquals(o.flowLph, 12000);
  assertEquals(o.basis, "pump_measured");
  assertEquals(o.reasons, [REASON_PUMP_BELOW_SYSTEM]);
});

Deno.test("sections: flow is one section's flow; total time is the sum of the sections", () => {
  const setup = { emitter_discharge_lph: 4, emitter_count: 6000, section_count: 3 };
  const o = systemOutput(setup, 1);
  assertEquals(o.flowLph, 8000);
  const t = runTime(24000, o, setup)!;
  assertEquals(t.totalMinutes, 180);
  assertEquals(t.minutesPerSection, 60);
});

Deno.test("litres for a depth: 1 mm on 1 acre is about 4047 litres", () => {
  assertEquals(Math.round(litresForDepth(1, 1)), 4047);
  assertEquals(Math.round(litresForDepth(10, 2.5)), 101171);
});

Deno.test("electricity hours split a long irrigation over days", () => {
  const setup = { measured_discharge_lph: 10000, power_hours_per_day: 8 };
  const t = runTime(200000, systemOutput(setup, 5), setup)!;
  assertEquals(t.totalMinutes, 1200);
  assertEquals(t.days, 3);
});

Deno.test("zero, negative and text values are ignored, never used", () => {
  assertEquals(systemOutput({ measured_discharge_lph: 0, pump_rated_discharge_lps: -3, emitter_discharge_lph: "abc" }, 1).flowLph, null);
  assertEquals(systemOutput({ measured_discharge_lph: "12000" }, 1).flowLph, 12000);
});
