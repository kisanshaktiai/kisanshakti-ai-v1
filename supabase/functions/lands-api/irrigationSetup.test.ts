import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { parseSetupPatch } from "./irrigationSetup.ts";

Deno.test("only known equipment fields are kept; tenant and farmer ids in the body are ignored", () => {
  const r = parseSetupPatch({ emitter_discharge_lph: "4", emitter_count: 5000, tenant_id: "x", farmer_id: "y", land_id: "z", junk: 1 });
  assertEquals(r, { patch: { emitter_discharge_lph: 4, emitter_count: 5000 } });
});
Deno.test("null or empty clears a field", () => {
  assertEquals(parseSetupPatch({ pump_power_hp: null, section_count: "" }), { patch: { section_count: null, pump_power_hp: null } });
});
Deno.test("zero, negative, text, fractional counts and more than 24 hours are refused", () => {
  assertEquals(parseSetupPatch({ emitter_discharge_lph: 0 }), { badField: "emitter_discharge_lph" });
  assertEquals(parseSetupPatch({ lateral_spacing_m: -1 }), { badField: "lateral_spacing_m" });
  assertEquals(parseSetupPatch({ pump_power_hp: "five" }), { badField: "pump_power_hp" });
  assertEquals(parseSetupPatch({ emitter_count: 10.5 }), { badField: "emitter_count" });
  assertEquals(parseSetupPatch({ power_hours_per_day: 25 }), { badField: "power_hours_per_day" });
});
Deno.test("water depth and pipe length may be zero", () => {
  assertEquals(parseSetupPatch({ water_depth_m: 0, delivery_pipe_length_m: 0 }), { patch: { water_depth_m: 0, delivery_pipe_length_m: 0 } });
});
Deno.test("method is stored lower-case; an empty body is an empty patch", () => {
  assertEquals(parseSetupPatch({ irrigation_method: " Drip " }), { patch: { irrigation_method: "drip" } });
  assertEquals(parseSetupPatch(null), { patch: {} });
});
