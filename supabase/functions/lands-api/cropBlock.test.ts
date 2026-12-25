import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { blockName, parseBlockArea, plotUse } from "./cropBlock.ts";

Deno.test("free area is the plot area less its blocks", () => {
  assertEquals(plotUse(0.43, [0.21], false), { plot_area_acres: 0.43, whole_land_crop: false, used_acres: 0.21, free_acres: 0.22 });
  assertEquals(plotUse(0.43, [], false).free_acres, 0.43);
  assertEquals(plotUse(0.43, [0.21, 0.22], false).free_acres, 0);
});
Deno.test("a plot under a whole-land crop has no free area", () => {
  assertEquals(plotUse(0.43, [], true).free_acres, 0);
});
Deno.test("blocks that add up to more than the plot never give a negative free area", () => {
  assertEquals(plotUse(0.43, [0.3, 0.3], false).free_acres, 0);
});
Deno.test("the area must be a number above zero", () => {
  assertEquals(parseBlockArea({ area_acres: 0 }, 0.43), { code: "BAD_AREA" });
  assertEquals(parseBlockArea({ area_acres: -1 }, 0.43), { code: "BAD_AREA" });
  assertEquals(parseBlockArea({ area_acres: "abc" }, 0.43), { code: "BAD_AREA" });
  assertEquals(parseBlockArea({}, 0.43), { code: "BAD_AREA" });
  assertEquals(parseBlockArea(null, 0.43), { code: "BAD_AREA" });
});
Deno.test("an area inside the free area is kept as entered", () => {
  assertEquals(parseBlockArea({ area_acres: 0.21 }, 0.43), { area_acres: 0.21 });
  assertEquals(parseBlockArea({ area_acres: "0.2125" }, 0.43), { area_acres: 0.2125 });
  assertEquals(parseBlockArea({ area_acres: 0.43 }, 0.43), { area_acres: 0.43 });
});
Deno.test("more than the free area is refused", () => {
  assertEquals(parseBlockArea({ area_acres: 0.3 }, 0.22), { code: "AREA_EXCEEDS_FREE" });
  assertEquals(parseBlockArea({ area_acres: 0.1 }, 0), { code: "AREA_EXCEEDS_FREE" });
});
Deno.test("rounding of a guntha entry does not push the area past what is free", () => {
  // 8.8 guntha = 0.22 acre; entered as 0.2203 against 0.22 free it is taken as the free area
  assertEquals(parseBlockArea({ area_acres: 0.2203 }, 0.22), { area_acres: 0.22 });
});
Deno.test("a block is named after its plot and its number", () => {
  assertEquals(blockName("Devale Mala", 0), "Devale Mala · 1");
  assertEquals(blockName(" Devale Mala ", 2), "Devale Mala · 3");
});
