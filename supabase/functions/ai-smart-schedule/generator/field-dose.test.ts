// Run: deno test supabase/functions/ai-smart-schedule/generator/field-dose.test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { DOSE_UNITS, expectedHarvestDay, fieldDose, parsePerAcreQuantity, saysPerAcre } from "./field-dose.ts";

Deno.test("one plain quantity per acre is multiplied by the field area, unit kept as written", () => {
  assertEquals(fieldDose("200 ml/acre", null, 2.5).line, "For your field of 2.5 acres: 500 ml of the product in total.");
  assertEquals(fieldDose("1 kg/acre", "200 L/acre", 1).line, "For your field of 1 acre: 1 kg of the product in total, in 200 L of water.");
  assertEquals(fieldDose("80-160 ml/acre (label 200-400 ml/ha in 500-1000 L/ha) in 200-400 L water", "200-400 L/acre", 0.75).line,
    "For your field of 0.75 acres: 60 to 120 ml of the product in total, in 150 to 300 L of water.");
  assertEquals(fieldDose("7.5 kg per acre (label 18.75 kg/ha)", "-", 3).line, "For your field of 3 acres: 22.5 kg of the product in total.");
  assertEquals(fieldDose("40–50 ml/acre in 200 L water", null, 2).line, "For your field of 2 acres: 80 to 100 ml of the product in total.");
});

Deno.test("anything that is not one plain quantity per acre is never multiplied", () => {
  for (const text of [
    "50 g",
    "Seed 20 g/kg; nursery bed 50 g per sq m; main field 2 kg/acre mixed in",
    "Kresoxim-methyl 44.3% SC 200 ml/acre OR Fluxapyroxad 167 g/l 120 ml/acre",
    "N/A - SAFETY_BLOCK: no treatment permitted at this crop stage",
    "2 ml/litre of water",
    "10 ml/kg seed",
    "5 traps/acre",
    "0 ml/acre",
    "200-100 ml/acre",
  ]) {
    const r = fieldDose(text, "200 L/acre", 2);
    assertEquals(r.line, null);
    assertEquals(r.gap, "rule_dose_not_one_per_acre_quantity_shown_as_written");
  }
  assertEquals(parsePerAcreQuantity("5 traps/acre", DOSE_UNITS), null);
});

Deno.test("no dose -> nothing; no field area -> per-acre text only, with the reason", () => {
  assertEquals(fieldDose(null, "200 L/acre", 2), { line: null, gap: null });
  assertEquals(fieldDose("  ", null, 2), { line: null, gap: null });
  assertEquals(fieldDose("200 ml/acre", null, null), { line: null, gap: "field_area_unknown_rule_dose_per_acre_only" });
  assertEquals(fieldDose("200 ml/acre", null, 0), { line: null, gap: "field_area_unknown_rule_dose_per_acre_only" });
});

Deno.test("spray water that is not a plain litres-per-acre figure is left out, the product is still given", () => {
  assertEquals(fieldDose("200 ml/acre", "as per label", 2).line, "For your field of 2 acres: 400 ml of the product in total.");
  assertEquals(fieldDose("200 ml/acre", "500 ml/acre", 2).line, "For your field of 2 acres: 400 ml of the product in total.");
});

Deno.test("per-acre wording is not doubled", () => {
  assertEquals(saysPerAcre("200 ml/acre"), true);
  assertEquals(saysPerAcre("2 kg per acre"), true);
  assertEquals(saysPerAcre("50 g"), false);
});

Deno.test("expected harvest day: verified variety duration, else the schedule's own harvest card, else none", () => {
  const tasks = [{ task_type: "sowing", days_from_sowing: 0 }, { task_type: "harvest", days_from_sowing: 102 }, { task_type: "harvest", days_from_sowing: 130 }];
  assertEquals(expectedHarvestDay(115, tasks), 115);
  assertEquals(expectedHarvestDay(null, tasks), 102);
  assertEquals(expectedHarvestDay(0, tasks), 102);
  assertEquals(expectedHarvestDay(null, [{ task_type: "sowing", days_from_sowing: 0 }]), null);
});

import { mainCropArea, sanitizeIntercrops, seedTreatmentDose } from "./field-dose.ts";
import { stageHoldingDayZero } from "./baseline-generator.ts";

Deno.test("intercrop: the main crop's area is the land less the intercrops' shares", () => {
  const one = sanitizeIntercrops([{ cropName: "Chickpea", areaPercent: 25 }]);
  assertEquals(mainCropArea(0.21, one), { areaAcres: 0.1575, intercropPercent: 25, gap: "main_crop_area_less_intercrop:25_percent" });
  const two = sanitizeIntercrops([{ cropName: "A", areaPercent: 20 }, { cropName: "B", areaPercent: "10" }]);
  assertEquals(mainCropArea(2, two).areaAcres, 1.4);
  assertEquals(mainCropArea(2, []), { areaAcres: 2, intercropPercent: 0, gap: null });
  assertEquals(mainCropArea(null, one), { areaAcres: null, intercropPercent: 25, gap: null });
});

Deno.test("intercrop: shares that leave the main crop no land are not applied, and the reason is recorded", () => {
  const all = sanitizeIntercrops([{ cropName: "A", areaPercent: 60 }, { cropName: "B", areaPercent: 40 }]);
  assertEquals(mainCropArea(2, all), { areaAcres: 2, intercropPercent: 0, gap: "intercrop_shares_leave_no_land_for_main_crop:100_percent_ignored" });
});

Deno.test("intercrop: unusable entries are dropped (no name, zero, negative, over 100, not a list, more than three)", () => {
  assertEquals(sanitizeIntercrops([{ cropName: "", areaPercent: 10 }, { cropName: "A", areaPercent: 0 }, { cropName: "B", areaPercent: -5 }, { cropName: "C", areaPercent: 101 }, null, "x"]), []);
  assertEquals(sanitizeIntercrops("chickpea"), []);
  assertEquals(sanitizeIntercrops([1, 2, 3, 4].map((n) => ({ cropName: `C${n}`, areaPercent: 5 }))).length, 3);
});

Deno.test("seed treatment: a dose per kg of seed is worked out for this field's seed; nothing else is", () => {
  assertEquals(seedTreatmentDose("3.0 g/kg seed (Carboxin 37.5% + Thiram 37.5% WS), with 10 ml water/kg seed", 7.97), "For the 7.97 kg of seed this field needs: 23.91 g of the product in total.");
  assertEquals(seedTreatmentDose("2 ml per kg of seed", 10), "For the 10 kg of seed this field needs: 20 ml of the product in total.");
  assertEquals(seedTreatmentDose("3.0 g/kg seed", null), null);
  assertEquals(seedTreatmentDose("200 ml/acre", 10), null);
  assertEquals(seedTreatmentDose("Seed: 10 ml/kg seed", 10), null);
});

Deno.test("sowing card stage: of two stages that start on day 0, the one that ends first", () => {
  const rows = [
    { stage: "pre_sowing", from: -30, to: 0 },
    { stage: "germination", from: 0, to: 9 },
    { stage: "sowing", from: 0, to: 7 },
    { stage: "seedling", from: 10, to: 17 },
  ];
  assertEquals(stageHoldingDayZero(rows), "sowing");
  assertEquals(stageHoldingDayZero([...rows].reverse()), "sowing");
  assertEquals(stageHoldingDayZero([{ stage: "land", from: -180, to: -15 }, { stage: "open", from: 0, to: null }, { stage: "sow", from: 0, to: 5 }]), "sow");
});

import { perAcreAmountsForField } from "./field-dose.ts";
import { isFaithful } from "./narrate.ts";

Deno.test("per-acre amounts inside a rule's sentence are worked out for the field", () => {
  const text = "At the time of field preparation apply farmyard manure at 4.0 tonnes per acre two to three weeks before sowing, OR vermicompost at 2.0 tonnes per acre one week before sowing.";
  assertEquals(perAcreAmountsForField(text, 0.1575), "For your field of 0.16 acres: 4.0 tonnes per acre comes to 630 kg; 2.0 tonnes per acre comes to 315 kg.");
  assertEquals(perAcreAmountsForField(text, 3), "For your field of 3 acres: 4.0 tonnes per acre comes to 12 tonnes; 2.0 tonnes per acre comes to 6 tonnes.");
  assertEquals(perAcreAmountsForField("Treat the seed with Azotobacter culture 200 g per acre before sowing.", 0.1575), "For your field of 0.16 acres: 200 g per acre comes to 31.5 g.");
  assertEquals(perAcreAmountsForField("Spray 400-500 ml/acre in 200 L/acre of water.", 2), "For your field of 2 acres: 400 to 500 ml per acre comes to 800 to 1000 ml; 200 L per acre comes to 400 L.");
});

Deno.test("per-acre amounts: counts, other bases, no area and no amount give nothing", () => {
  assertEquals(perAcreAmountsForField("Install 5 traps per acre and keep 40000 plants per acre.", 2), null);
  assertEquals(perAcreAmountsForField("Use 3 g per kg of seed and 2 ml per litre of water.", 2), null);
  assertEquals(perAcreAmountsForField("Apply 4 tonnes per acre.", null), null);
  assertEquals(perAcreAmountsForField("Hoe the field once or twice.", 2), null);
});

Deno.test("translation check: source numbers must all be there; only the source's own formula subscripts may be extra", () => {
  const src = "Apply 2.87 kg of Nitrogen (N) to this field. Apply 3.82 kg of Phosphorus (P2O5 basis) to this field. Apply 2.55 kg of Potassium (K2O basis) to this field.";
  // Formula kept in Latin: as before.
  assertEquals(isFaithful(src, "2.87 kg नत्र, 3.82 kg स्फुरद (P2O5) आणि 2.55 kg पालाश (K2O) द्या."), true);
  // Formula written in the farmer's script: its subscripts are not new quantities.
  assertEquals(isFaithful(src, "2.87 kg नत्र, 3.82 kg स्फुरद (पी2ओ5) आणि 2.55 kg पालाश (के2ओ) द्या."), true);
  // A dropped dose, a changed dose and an invented quantity are still rejected.
  assertEquals(isFaithful(src, "2.87 kg नत्र आणि 3.82 kg स्फुरद द्या."), false);
  assertEquals(isFaithful(src, "2.87 kg नत्र, 3.28 kg स्फुरद आणि 2.55 kg पालाश द्या."), false);
  assertEquals(isFaithful(src, "2.87 kg नत्र, 3.82 kg स्फुरद आणि 2.55 kg पालाश 10 दिवसांत द्या."), false);
  // Without a formula in the source nothing extra is allowed.
  assertEquals(isFaithful("Apply 200 ml in 10 litres.", "200 ml 10 लिटर पाण्यात 2 वेळा."), false);
});
