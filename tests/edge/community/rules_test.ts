// deno test --no-check --allow-env tests/edge/community/rules_test.ts
import { deepStrictEqual as assertEquals } from "node:assert/strict";
import { cleanText, decodeImage, extractTags, parseTranslateItems, parseVerdict } from "../../../supabase/functions/community-moderate/rules.ts";

const b64 = (b: number[]) => btoa(String.fromCharCode(...b));

Deno.test("hashtags are found in every script", () => {
  assertEquals(extractTags("#ऊस #மஞ்சள் #ਕਣਕ #گندم #Soil_Test a#b ##x"), ["ऊस", "மஞ்சள்", "ਕਣਕ", "گندم", "soil_test"]);
});
Deno.test("text keeps Indic joiners and loses control and direction marks", () => {
  assertEquals(cleanText("  क्\u200Dष\u202E a\u0000\r\n\n\n\nb "), "क्\u200Dष a\n\nb");
  assertEquals(cleanText({ a: 1 }), "");
});
Deno.test("a photo is accepted by its bytes only", () => {
  assertEquals(decodeImage(b64([0xff, 0xd8, 0xff, 0xe0]))?.mime, "image/jpeg");
  assertEquals(decodeImage(btoa("<svg onload=alert(1)>")), null);
  assertEquals(decodeImage("not base64 !"), null);
  assertEquals(decodeImage("A".repeat(5_000_000)), null);
});
Deno.test("a broken moderation answer is no answer", () => {
  assertEquals(parseVerdict("{"), null);
  assertEquals(parseVerdict('{"allowed":"yes"}'), null);
  assertEquals(parseVerdict('{"allowed":false,"category":"spam","language":"ta"}')?.language, "ta");
});
Deno.test("translate takes known kinds and real ids, at most twenty", () => {
  const id = "11111111-1111-1111-1111-111111111111";
  assertEquals(parseTranslateItems([{ what: "post", id }, { what: "farmers", id }, { what: "post", id: "x' or 1=1" }, null]), [{ what: "post", id }]);
  assertEquals(parseTranslateItems(Array(50).fill({ what: "post", id })).length, 20);
});
