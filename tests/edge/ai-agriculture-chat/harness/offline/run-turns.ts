// 2026-12-27 — Sends full farmer turns through the REAL request handler (index.ts) with no network.
// Usage: deno run -A --no-check --node-modules-dir=none --import-map=<this dir>/import_map.json run-turns.ts <dbDir> <cases.json> [outDir]
// A case: { id, land_id, language, state?:{ crop?, crop_id?, stage?, das?, cultivation?, stage_confidence? }, turns:[{ text, selected_value?, intent, signs?, denied?, words? }] }
// intent/signs/denied are what a perfect language model would extract, so a wrong result is the brain's fault, not the model's.
// deno-lint-ignore-file no-explicit-any
import { installOfflineBackend } from './offline-backend.ts';
const [dbDir, casesFile, outDir] = Deno.args;
const BASE = 'http://offline.local';
Deno.env.set('SUPABASE_URL', BASE); Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'offline-key'); Deno.env.set('SUPABASE_ANON_KEY', 'offline-anon');
for (const k of ['OPENAI_API_KEY', 'GEMINI_API_KEY', 'LOVABLE_API_KEY']) Deno.env.set(k, 'offline');
const script: { fn: any } = { fn: () => null };
const be = installOfflineBackend(dbDir, BASE, script);
for (const s of be.load('ai_key_slot') ?? []) { s.is_enabled = true; s.slot_no ??= 1; s.env_var = 'OPENAI_API_KEY'; s.daily_pool ??= {}; }
const lines: string[] = []; for (const k of ['log', 'warn', 'error', 'info', 'debug'] as const) (console as any)[k] = (...a: any[]) => lines.push(a.map((x) => typeof x === 'string' ? x : Deno.inspect(x, { depth: 4 })).join(' '));
const print = (s: string) => Deno.stdout.writeSync(new TextEncoder().encode(s + '\n'));
await import('../../../../../supabase/functions/ai-agriculture-chat/index.ts');
const handler = (globalThis as any).__chatHandler as (r: Request) => Promise<Response>;
const picksFile: Record<string, number[]> = Deno.env.get('OFFLINE_PICKS') ? JSON.parse(Deno.readTextFileSync(Deno.env.get('OFFLINE_PICKS')!)) : {};
const expertFile: Record<string, any> = Deno.env.get('OFFLINE_EXPERT') ? JSON.parse(Deno.readTextFileSync(Deno.env.get('OFFLINE_EXPERT')!)) : {};
const cases = JSON.parse(Deno.readTextFileSync(casesFile)); const results: any[] = [];
for (const c of cases) {
  // `land` names a kind of land, so test files carry no farm ids: "crop:<code>" = first land with a running crop of that kind, "no_crop:<text>" = a land whose crop name holds <text> and that has no running season.
  if (c.land) { const [k, v] = c.land.split(':'); const live = new Set(be.load('crop_schedules')!.filter((s) => s.is_active).map((s) => s.land_id)); c.land_id = be.load('lands')!.find((l) => !l.deleted_at && (k === 'crop') === live.has(l.id) && String(l.current_crop ?? '').toLowerCase().includes(v))?.id; if (!c.land_id) { print(`${c.id}: no such land`); continue; } }
  const land = be.load('lands')!.find((l) => l.id === c.land_id); let session: string | null = null;
  for (const s of be.load('ai_chat_sessions')!) s.is_active = false;
  const phen = be.load('phen')!.find((p) => p.land === c.land_id)?.r?.[0]; const ctx = be.load('rpc_resolve_crop_context')!.find((p) => p.land === c.land_id)?.r?.[0]; const sch = be.load('crop_schedules')!.find((s) => s.land_id === c.land_id && s.is_active);
  const saved = [phen, ctx, sch, land].map((o) => o && structuredClone(o)); const st = c.state ?? {};
  if (c.state) {
    be.touch('lands'); be.touch('crop_schedules');
    const sow = new Date(Date.now() - (st.das ?? phen.current_das) * 864e5).toISOString().slice(0, 10);
    const crop = st.crop && be.load('crop_stage_master')!.find((x) => String(x.crop_code).toLowerCase() === st.crop && String(x.stage_code ?? x.growth_stage ?? '').toLowerCase().endsWith(String(st.stage ?? '').toLowerCase()));
    Object.assign(phen, { current_das: st.das ?? phen.current_das, growth_stage: st.stage ?? phen.growth_stage, confidence: st.stage_confidence ?? 0.5, crop_code: (st.crop ?? phen.crop_code).toUpperCase(), cultivation_method: st.cultivation ?? phen.cultivation_method, stage_code: `${(st.crop ?? phen.crop_code)}_${st.stage ?? phen.growth_stage}`.toUpperCase(), stage_uuid: crop?.id ?? (st.crop || st.stage ? null : phen.stage_uuid), current_dat: st.cultivation === 'transplanted' ? st.dat ?? null : null });
    Object.assign(ctx, { sowing_date: sow, crop_code: st.crop ?? ctx.crop_code, crop_id: st.crop_id ?? ctx.crop_id, cultivation_method: st.cultivation ?? ctx.cultivation_method });
    Object.assign(sch, { sowing_date: sow, crop_name: st.crop ?? sch.crop_name, crop_id: st.crop_id ?? sch.crop_id, cultivation_method: st.cultivation ?? sch.cultivation_method });
    Object.assign(land, { planting_date: sow, last_sowing_date: sow, das: st.das ?? land.das, crop_stage: st.stage ?? land.crop_stage, current_crop: st.crop ?? land.current_crop, current_crop_id: st.crop_id ?? land.current_crop_id, current_crop_variety_id: st.crop ? null : land.current_crop_variety_id });
  }
  const turns: any[] = [];
  // oracle: every sign the field really shows. After the first message the farmer answers each card question truthfully.
  const plan = [...c.turns]; const told = new Set<string>(c.turns.flatMap((x: any) => x.signs ?? []).map((s: any) => String(s).toLowerCase()));
  for (let i = 0; i < plan.length; i++) {
    const t = plan[i];
    let text = t.text; let sel = t.selected_value;
    const prev = turns[i - 1];
    if (t.pick != null) { const o = prev?.options?.[t.pick]; if (!o) { turns.push({ error: 'no card to pick', text: null }); break; } text = `${o.label} [obs_keys:${o.observation_key ?? o.value}]`; } // the exact text the app sends for a card tap
    if (t.pick_key != null) { const o = prev?.options?.find((x: any) => x.observation_key === t.pick_key); if (!o) { turns.push({ error: `card ${t.pick_key} was not offered`, text: null }); break; } text = `${o.label} [obs_keys:${o.observation_key}]`; }
    script.fn = ({ task, system, user }: any) => {
      if (t.llm_fail?.includes(task)) return null;
      if (task === 'classify') return JSON.stringify({ intent_code: t.intent ?? 'GENERAL_CROP_INFO', confidence: t.intent_conf ?? 0.95, execution_mode: t.mode ?? 'DECISION', knowledge_subject: 'NONE' });
      // crop, date and method the farmer says for a field without a running season (decision/stated-season.ts)
      if (task === 'season') return JSON.stringify(t.season ?? { asks: true, needs_standing_crop: true });
      if (task === 'signs') return JSON.stringify({ stated: (t.signs ?? []).map((s: any) => typeof s === 'string' ? { code: s, confidence: 0.95, words: text } : s), denied: (t.denied ?? []).map((s: string) => ({ code: s, confidence: 0.95, words: text })) });
      // question lane: which approved texts answer the question. t.picks = [numbers], or OFFLINE_PICKS = file {"crop|question": [numbers]}.
      // Prompts without an answer are written to OFFLINE_PROMPTS, so a reader outside this script can answer them.
      if (task === 'question') {
        const key = `${c.state?.crop ?? c.id}|${t.text}`; const known = t.picks ?? picksFile[key];
        if (!known && Deno.env.get('OFFLINE_PROMPTS')) Deno.writeTextFileSync(Deno.env.get('OFFLINE_PROMPTS')!, JSON.stringify({ key, user }) + '\n', { append: true });
        return JSON.stringify({ answers: (known ?? []).map((n: number) => ({ n, fit: 0.9 })) });
      }
      // expert answer (decision/expert-answer.ts): t.expert, or OFFLINE_EXPERT = file {"case id": {"facts":[{"n":1,"fit":0.9}]}, "case id#text": {"answer":[...]}}; prompts without an answer go to OFFLINE_PROMPTS.
      if (task === 'expert' || task === 'expert_text') {
        const id = task === 'expert' ? c.id : `${c.id}#text`; const known = (task === 'expert' ? t.expert : null) ?? expertFile[id];
        if (!known && Deno.env.get('OFFLINE_PROMPTS')) Deno.writeTextFileSync(Deno.env.get('OFFLINE_PROMPTS')!, JSON.stringify({ key: id, system, user }) + '\n', { append: true });
        return known ? JSON.stringify(known) : null;
      }
      if (task === 'perception') return JSON.stringify({ language: c.language, observations: [text], confidence: 0.9, safety_flags: [], urgency: 'MEDIUM', emotional_state: 'NEUTRAL' });
      return t.words ?? null; // wording fails unless scripted, so the reply shows what the brain itself produced
    };
    const mark = lines.length, llm0 = be.log.llm.length, w0 = be.log.writes.length; const t0 = performance.now();
    if (t.photo) { be.load('crop_photo_diagnosis')!.unshift({ ...t.photo, farmer_id: land.farmer_id, tenant_id: land.tenant_id, land_id: c.land_id }); be.touch('crop_photo_diagnosis'); }
    const body: any = { ...(t.photo ? { photoDiagnosisId: t.photo.id } : {}), messages: [{ role: 'user', content: text, ...(sel ? { selected_value: sel } : {}) }], landId: c.land_id, sessionId: session, language: c.language, metadata: {} };
    if (sel) body.selected_value = sel;
    const res = await handler(new Request('http://offline.local/functions/v1/ai-agriculture-chat', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer offline-key', 'x-tenant-id': land.tenant_id, 'x-farmer-id': land.farmer_id }, body: JSON.stringify(body) }));
    const json = await res.json().catch(() => null); session = json?.sessionId ?? json?.session_id ?? session;
    await new Promise((r) => setTimeout(r, 30));
    const options = json?.metadata?.options ?? json?.clarification_options ?? json?.options ?? json?.metadata?.clarification_options ?? json?.clarification?.options ?? [];
    turns.push({ text, status: res.status, ms: Math.round(performance.now() - t0), options, reply: json, log: lines.slice(mark), llm: be.log.llm.slice(llm0).map((x) => ({ task: x.task, in_chars: x.system.length + x.user.length, failed: x.answer === null, user: x.user.slice(0, 3000) })), writes: be.log.writes.slice(w0) });
    // the pest-count question: the farmer answers with the case's `count` (reached unless the case says below or not_done)
    const countKey = `context_count_${c.count ?? 'reached'}`;
    if (c.oracle && json?.metadata?.type === 'clarification' && i === plan.length - 1 && options.some((o: any) => o.observation_key === countKey)) {
      plan.push({ pick_key: countKey, intent: t.intent });
    } else if (c.oracle && plan.length < (c.max_turns ?? 5) && json?.metadata?.type === 'clarification' && i === plan.length - 1) {
      const hit = options.find((o: any) => c.oracle.includes(String(o.observation_key).toLowerCase()) && !told.has(String(o.observation_key).toLowerCase()));
      const next = hit ?? options.find((o: any) => /none/.test(String(o.observation_key)));
      if (next) { told.add(String(next.observation_key).toLowerCase()); plan.push({ pick_key: next.observation_key, intent: t.intent }); }
    }
  }
  [phen, ctx, sch, land].forEach((o, i) => o && Object.assign(o, saved[i]));
  results.push({ id: c.id, turns });
  print(`\n### ${c.id}`);
  for (const t of turns) print(t.error ? `  ERROR ${t.error}` : `  > ${t.text}\n    status=${t.status} ms=${t.ms} type=${t.reply?.metadata?.type} llm=[${t.llm.map((l: any) => l.task + (l.failed ? '!' : '')).join(',')}]\n    ${(t.reply?.response ?? t.reply?.error ?? '').slice(0, 700).replace(/\n/g, '\n    ')}\n    cards: ${t.options.map((o: any) => `${o.label}{${o.observation_key}}`).join(' | ')}`);
}
if (outDir) { Deno.mkdirSync(outDir, { recursive: true }); for (const r of results) Deno.writeTextFileSync(`${outDir}/${r.id}.json`, JSON.stringify(r, null, 1)); }
print(`\nmissing tables/hosts: ${[...be.log.missing].join(', ')}`); Deno.exit(0);
