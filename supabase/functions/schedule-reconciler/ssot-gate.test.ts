// 2026-12-24 — the SSOT gate knows a crop by its register code as well as by its display name.
// Live replay: jowar ("Jowar (Sorghum)") and brinjal ("Brinjal (Eggplant)") schedules failed closed
// as PHENOLOGY_SSOT_CONFLICT every night because the stage master names the crop by code.
import { assessSsotConflict, scheduleCropNamesOf } from "./index.ts";

const ok = (cond: unknown, msg: string) => { if (!cond) throw new Error(msg); };
const base = { scheduleMethod: "direct_seeded", scheduleCycle: "universal", landCropName: "Jowar (Sorghum)", resolvedStageCrop: "jowar", resolvedStageMethod: "direct_seeded", resolvedStageCycle: "universal", landStageCrop: "jowar" };

Deno.test("old behaviour reproduced: display name alone conflicts with the stage master's code", () => {
  ok(assessSsotConflict({ ...base, scheduleCropNames: ["Jowar (Sorghum)"] }) === "PHENOLOGY_SSOT_CONFLICT", "expected the live conflict");
});
Deno.test("a crop whose label differs from its code is coherent once the register row is used", () => {
  const names = scheduleCropNamesOf("Jowar (Sorghum)", { value: "jowar", label: "Jowar (Sorghum)" });
  ok(JSON.stringify(names) === JSON.stringify(["Jowar (Sorghum)", "jowar"]), `names ${names}`);
  ok(assessSsotConflict({ ...base, scheduleCropNames: names }) === null, "jowar must be coherent");
  const brinjal = scheduleCropNamesOf("Brinjal (Eggplant)", { value: "brinjal", label: "Brinjal (Eggplant)" });
  ok(assessSsotConflict({ ...base, scheduleMethod: "transplanted", resolvedStageMethod: "transplanted", landCropName: null, resolvedStageCrop: "brinjal", landStageCrop: "brinjal", scheduleCropNames: brinjal }) === null, "brinjal must be coherent");
});
Deno.test("a crop whose label is its code is unchanged, with or without a register row", () => {
  ok(assessSsotConflict({ ...base, landCropName: "Wheat", resolvedStageCrop: "wheat", landStageCrop: "wheat", scheduleCropNames: scheduleCropNamesOf("Wheat", null) }) === null, "wheat");
});
Deno.test("another crop's stage or land crop still fails closed", () => {
  const names = scheduleCropNamesOf("Jowar (Sorghum)", { value: "jowar", label: "Jowar (Sorghum)" });
  ok(assessSsotConflict({ ...base, resolvedStageCrop: "rice", scheduleCropNames: names }) === "PHENOLOGY_SSOT_CONFLICT", "foreign resolver stage");
  ok(assessSsotConflict({ ...base, landStageCrop: "sugarcane", scheduleCropNames: names }) === "PHENOLOGY_SSOT_CONFLICT", "foreign land stage");
  ok(assessSsotConflict({ ...base, landCropName: "Sugarcane", scheduleCropNames: names }) === "CROP_IDENTITY_CONFLICT", "foreign land crop");
  ok(assessSsotConflict({ ...base, resolvedStageMethod: "transplanted", scheduleCropNames: names }) === "PHENOLOGY_SSOT_CONFLICT", "method mismatch");
});
