import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { blockName, handleCropBlock, parseBlockArea, plotUse } from "./cropBlock.ts";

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

// 2026-12-28: the area of a part with no crop can be corrected (PUT)
const PLOT = "11111111-1111-4111-8111-111111111111", BLOCK = "22222222-2222-4222-8222-222222222222", OTHER = "33333333-3333-4333-8333-333333333333";
type Row = Record<string, unknown>;
function guardWith(schedules: Row[], lands: Row[]) {
  const from = (table: string) => {
    const rows = table === "lands" ? lands : schedules, tests: Array<(r: Row) => boolean> = [];
    let patch: Row | null = null;
    const found = () => { const hit = rows.filter((r) => tests.every((t) => t(r))); if (patch) hit.forEach((r) => Object.assign(r, patch)); return hit; };
    const q: Record<string, unknown> = {
      select: () => q, order: () => q, update: (p: Row) => { patch = p; return q; },
      eq: (c: string, v: unknown) => { tests.push((r) => r[c] === v); return q; },
      is: (c: string, v: unknown) => { tests.push((r) => (r[c] ?? null) === v); return q; },
      in: (c: string, v: unknown[]) => { tests.push((r) => v.includes(r[c])); return q; },
      maybeSingle: () => Promise.resolve({ data: found()[0] ?? null, error: null }),
      single: () => Promise.resolve({ data: found()[0] ?? null, error: null }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: found(), error: null }).then(ok),
    };
    return q;
  };
  return { supabase: { from }, farmerId: "f", tenantId: "t" } as unknown as Parameters<typeof handleCropBlock>[1];
}
const land = (id: string, area_acres: number, parent_land_id: string | null, farmer_id = "f"): Row => ({ id, area_acres, parent_land_id, farmer_id, tenant_id: "t", is_active: true, name: id });
const put = async (id: string, area_acres: unknown, schedules: Row[], lands: Row[]) => {
  const res = await handleCropBlock(new Request(`https://x/lands-api?action=crop-block&land_id=${id}`, { method: "PUT", body: JSON.stringify({ area_acres }) }), guardWith(schedules, lands));
  return { status: res.status, body: await res.json() };
};
Deno.test("a free part takes the new area in acre, guntha and square feet, and the plot's free area follows", async () => {
  const r = await put(BLOCK, 1.25, [], [land(PLOT, 1.96, null), land(BLOCK, 0.875, PLOT)]);
  assertEquals([r.status, r.body.data.area_acres, r.body.data.area_guntas, r.body.data.area_sqft, r.body.use.free_acres], [200, 1.25, 50, 54450, 0.71]);
});
Deno.test("a part can grow only into the area no other part holds", async () => {
  const lands = [land(PLOT, 1.96, null), land(BLOCK, 0.875, PLOT), land(OTHER, 0.9, PLOT)];
  assertEquals((await put(BLOCK, 1.2, [], lands)).body.code, "AREA_EXCEEDS_FREE");
  assertEquals((await put(BLOCK, 1.06, [], lands)).body.data.area_acres, 1.06);
});
Deno.test("the area under a running crop, or under a whole-land crop, is not changed", async () => {
  const lands = [land(PLOT, 1.96, null), land(BLOCK, 0.875, PLOT)];
  assertEquals((await put(BLOCK, 1, [{ land_id: BLOCK, is_active: true }], lands)).body.code, "BLOCK_HAS_CROP");
  assertEquals((await put(BLOCK, 1, [{ land_id: PLOT, is_active: true }], lands)).body.code, "PLOT_UNDER_WHOLE_CROP");
  assertEquals(lands[1].area_acres, 0.875);
});
Deno.test("a whole plot, another farmer's part and a bad area are refused", async () => {
  assertEquals((await put(PLOT, 1, [], [land(PLOT, 1.96, null)])).body.code, "LAND_IS_NOT_A_BLOCK");
  assertEquals((await put(BLOCK, 1, [], [land(PLOT, 1.96, null), land(BLOCK, 0.875, PLOT, "someone")])).status, 404);
  assertEquals((await put(BLOCK, 0, [], [land(PLOT, 1.96, null), land(BLOCK, 0.875, PLOT)])).body.code, "BAD_AREA");
});
