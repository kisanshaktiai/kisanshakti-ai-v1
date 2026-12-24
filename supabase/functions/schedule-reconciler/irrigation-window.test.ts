// Run: deno test supabase/functions/schedule-reconciler/irrigation-window.test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { irrigationWindowOpen, irrigationWindowStart } from "./decision-application.ts";

Deno.test("a dated irrigation card uses its own window when it has no recurrence", () => {
  assertEquals(irrigationWindowStart(undefined, 18), 18);
  assertEquals(irrigationWindowStart(null, "25"), 25);
  assertEquals(irrigationWindowStart(30, 18), 30);
  assertEquals(irrigationWindowStart(undefined, undefined), null);
  assertEquals(irrigationWindowStart("", null), null);
});

Deno.test("an irrigation is not brought forward before its window opens", () => {
  assertEquals(irrigationWindowOpen(8, 18), false);
  assertEquals(irrigationWindowOpen(18, 18), true);
  assertEquals(irrigationWindowOpen(20, 18), true);
  assertEquals(irrigationWindowOpen(null, 18), false);
  // A card with no stated window behaves as before.
  assertEquals(irrigationWindowOpen(8, null), true);
  assertEquals(irrigationWindowOpen(null, null), true);
});
