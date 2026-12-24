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
