import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { pinFormResponse } from "../../../supabase/functions/_shared/pin-form-response.ts";

const form = { action: "verifyPin", responseMode: "form" };
const reply = (error: string, status: number, extra = {}) => new Response(
  JSON.stringify({ error, ...extra }), { status, headers: { "Access-Control-Allow-Origin": "*" } },
);

Deno.test("wrong PIN form result denies login and strips session data", async () => {
  const response = await pinFormResponse(form, reply("invalid_credentials", 401, { session: { token: "must-not-return" } }));
  assertEquals(response.status, 200);
  assertEquals(await response.json(), { success: false, error: "invalid_credentials" });
  assertEquals(response.headers.get("Cache-Control"), "no-store");
  assertEquals(response.headers.get("Access-Control-Allow-Origin"), "*");
});

Deno.test("five-minute server lockout remains a denied form result", async () => {
  const response = await pinFormResponse(form, reply("locked_out", 429, { retryAfterSeconds: 300 }));
  assertEquals(response.status, 200);
  assertEquals(await response.json(), { success: false, error: "locked_out", retryAfterSeconds: 300 });
});

Deno.test("legacy PIN callers and other actions keep their original 401", async () => {
  for (const body of [{ action: "verifyPin" }, { action: "changePin", responseMode: "form" }, { action: "sessionInfo", responseMode: "form" }]) {
    const response = await pinFormResponse(body, reply("invalid_credentials", 401));
    assertEquals(response.status, 401);
    await response.text();
  }
});

Deno.test("real service and authentication failures retain non-success HTTP statuses", async () => {
  for (const [error, status] of [["server_error", 500], ["server_unavailable", 503], ["session_required", 401], ["rate_limited", 429]] as const) {
    const response = await pinFormResponse(form, reply(error, status));
    assertEquals(response.status, status);
    assertEquals(await response.json(), { error });
  }
});

Deno.test("successful login response remains unchanged", async () => {
  const original = new Response(JSON.stringify({ session: { token: "test-session" } }));
  const response = await pinFormResponse(form, original);
  assertEquals(response, original);
  await response.text();
});