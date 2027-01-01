// The short memory for reference tables: only those tables, per caller, never an error.
import { assertEquals, assertRejects } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { withReferenceCache } from '../../../../supabase/functions/ai-agriculture-chat/runtime/reference-read-cache.ts';

const B = 'https://db.test';
function setup(status = 200) {
  const s = { calls: 0, time: 0, status };
  const f = withReferenceCache((async () => { s.calls++; await Promise.resolve(); return new Response(JSON.stringify([s.calls]), { status: s.status }); }) as any, B, () => s.time);
  return { s, f };
}
const text = async (r: Promise<Response>) => await (await r).text();

Deno.test('equal reads of a reference table share one call, then come from memory until the time is over', async () => {
  const { s, f } = setup(); const u = `${B}/rest/v1/hypothesis_master?select=*`;
  assertEquals(await Promise.all([text(f(u)), text(f(u))]), ['[1]', '[1]']);
  assertEquals(await text(f(u)), '[1]');
  s.time = 10 * 60_000;
  assertEquals(await text(f(u)), '[2]');
  assertEquals(s.calls, 2);
});
Deno.test('farm data, writes, rpc calls and other hosts always go through', async () => {
  const { s, f } = setup();
  for (const [u, m] of [['lands?id=eq.1', 'GET'], ['ai_chat_sessions?id=eq.1', 'GET'], ['rpc/system_config', 'GET'], ['hypothesis_master', 'POST'], ['hypothesis_master', 'HEAD']]) {
    await f(`${B}/rest/v1/${u}`, { method: m }); await f(`${B}/rest/v1/${u}`, { method: m });
  }
  await f('https://other.test/rest/v1/hypothesis_master'); await f('https://other.test/rest/v1/hypothesis_master');
  assertEquals(s.calls, 12);
});
Deno.test('another caller, another page or another answer form is another read', async () => {
  const { s, f } = setup(); const u = `${B}/rest/v1/decision_rules`;
  for (const h of [{ authorization: 'a' }, { authorization: 'b' }, { authorization: 'a', range: '0-9' }, { authorization: 'a', accept: 'application/vnd.pgrst.object+json' }]) await f(u, { headers: h as any });
  assertEquals(s.calls, 4);
});
Deno.test('an error is given to the caller and not kept', async () => {
  const { s, f } = setup(500); const u = `${B}/rest/v1/crops`;
  assertEquals((await f(u)).status, 500);
  s.status = 200;
  assertEquals(await text(f(u)), '[2]');
  const bad = withReferenceCache((() => Promise.reject(new Error('down'))) as any, B);
  await assertRejects(() => bad(u), Error, 'down');
});
