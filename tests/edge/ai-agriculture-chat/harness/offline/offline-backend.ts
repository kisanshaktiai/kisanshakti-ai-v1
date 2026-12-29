// 2026-12-27 — Offline backend for full-turn tests of the chat function.
// Replaces the network. Database calls are answered from exported tables (one JSON array per file) with a
// small copy of the PostgREST rules the function uses; writes stay in memory. Language-model calls are answered
// by the script of the test case. Any other address is refused, so a run can never reach the live system.
// deno-lint-ignore-file no-explicit-any

export type LlmScript = (call: { task: string; caller: string; system: string; user: string }) => string | null;

export interface OfflineLog { reads: Record<string, number>; writes: { table: string; op: string; row: any }[]; missing: Set<string>; llm: { task: string; user: string; system: string; answer: string | null }[]; rpc: { name: string; args: any }[] }

export function installOfflineBackend(dbDir: string, base: string, script: { fn: LlmScript }) {
  const tables = new Map<string, any[]>();
  const log: OfflineLog = { reads: {}, writes: [], missing: new Set(), llm: [], rpc: [] };
  const alias: Record<string, (r: any) => any> = { system_config: (r) => (r?.row ? r.row : r) };
  const load = (t: string): any[] | null => {
    if (tables.has(t)) return tables.get(t)!;
    try {
      let rows = JSON.parse(Deno.readTextFileSync(`${dbDir}/${t}.json`)) ?? [];
      if (alias[t]) rows = rows.map(alias[t]);
      tables.set(t, rows);
      return rows;
    } catch { log.missing.add(t); tables.set(t, []); return tables.get(t)!; }
  };
  const get = (row: any, path: string): any => {
    const parts = path.split(/->>?/);
    let v = row?.[parts[0].trim()];
    for (const p of parts.slice(1)) v = v?.[p.replace(/'/g, '')];
    return v;
  };
  const unq = (s: string) => { s = s.trim(); return s.startsWith('"') && s.endsWith('"') ? s.slice(1, -1).replace(/\\"/g, '"') : s; };
  const splitTop = (s: string): string[] => {
    const out: string[] = []; let d = 0, q = false, cur = '';
    for (const ch of s) {
      if (ch === '"') q = !q;
      if (!q && (ch === '(' || ch === '{')) d++;
      if (!q && (ch === ')' || ch === '}')) d--;
      if (ch === ',' && d === 0 && !q) { out.push(cur); cur = ''; } else cur += ch;
    }
    if (cur) out.push(cur);
    return out;
  };
  const cmp = (a: any, b: string): number => {
    if (typeof a === 'number') return a - Number(b);
    const x = String(a), y = String(b);
    const dx = Date.parse(x), dy = Date.parse(y);
    if (/^\d{4}-\d\d/.test(x) && Number.isFinite(dx) && Number.isFinite(dy)) return dx - dy;
    return x < y ? -1 : x > y ? 1 : 0;
  };
  const like = (v: any, p: string, i: boolean) => v != null && new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[%*]/g, '[\\s\\S]*').replace(/_/g, '.') + '$', i ? 'i' : '').test(String(v));
  const arr = (s: string) => splitTop(s.replace(/^[({]|[)}]$/g, '')).map(unq);
  const test = (row: any, col: string, expr: string): boolean => {
    if (expr.startsWith('not.')) return !test(row, col, expr.slice(4));
    const k = expr.indexOf('.'); const op = expr.slice(0, k); const val = expr.slice(k + 1); const v = get(row, col);
    switch (op) {
      case 'eq': return v != null && (typeof v === 'object' ? JSON.stringify(v) === val : String(v) === unq(val));
      case 'neq': return v != null && String(v) !== unq(val);
      case 'gt': return v != null && cmp(v, unq(val)) > 0; case 'gte': return v != null && cmp(v, unq(val)) >= 0;
      case 'lt': return v != null && cmp(v, unq(val)) < 0; case 'lte': return v != null && cmp(v, unq(val)) <= 0;
      case 'is': return val === 'null' ? v == null : String(v) === val;
      case 'in': return v != null && arr(val).includes(String(v));
      case 'like': return like(v, unq(val), false); case 'ilike': return like(v, unq(val), true);
      case 'cs': { const w = val.startsWith('{') ? arr(val) : JSON.parse(val); return Array.isArray(v) && (Array.isArray(w) ? w : [w]).every((x: any) => v.map(String).includes(String(x))); }
      case 'ov': return Array.isArray(v) && arr(val).some((x) => v.map(String).includes(x));
      default: throw new Error(`offline backend: operator ${op} not supported (${col}.${expr})`);
    }
  };
  const logic = (row: any, kind: 'or' | 'and', body: string): boolean => {
    const terms = splitTop(body.trim().replace(/^\(|\)$/g, ''));
    const ev = (t: string): boolean => {
      t = t.trim();
      const m = t.match(/^(not\.)?(or|and)(\(.*\))$/s);
      if (m) { const r = logic(row, m[2] as any, m[3]); return m[1] ? !r : r; }
      const c = t.match(/^([^.]+)\.(.*)$/s)!; return test(row, c[1], c[2]);
    };
    return kind === 'or' ? terms.some(ev) : terms.every(ev);
  };
  // Reads of tables this run never wrote to are remembered, so a test set finishes quickly.
  const memo = new Map<string, any[]>(); const dirty = new Set<string>();
  const run = (t: string, q: URLSearchParams): any[] => {
    const key = `${t}?${q}`; if (!dirty.has(t) && memo.has(key)) return memo.get(key)!;
    const out = runFresh(t, q); if (!dirty.has(t)) memo.set(key, out); return out;
  };
  const runFresh = (t: string, q: URLSearchParams): any[] => {
    let rows = load(t)!.slice();
    for (const [k, v] of q) {
      if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue;
      rows = (k === 'or' || k === 'and') ? rows.filter((r) => logic(r, k, v)) : rows.filter((r) => test(r, k, v));
    }
    const ord = q.get('order');
    if (ord) {
      const keys = ord.split(',').map((o) => { const [c, ...m] = o.split('.'); return { c, desc: m.includes('desc'), nf: m.includes('nullsfirst') || (m.includes('desc') && !m.includes('nullslast')) }; });
      rows.sort((a, b) => { for (const { c, desc, nf } of keys) { const x = get(a, c), y = get(b, c); if (x == null && y == null) continue; if (x == null) return nf ? -1 : 1; if (y == null) return nf ? 1 : -1; const r = cmp(x, String(y)); if (r) return desc ? -r : r; } return 0; });
    }
    return rows;
  };
  const project = (rows: any[], sel: string | null) => {
    if (!sel || sel.trim() === '*') return rows;
    const parts = splitTop(sel.replace(/\s+/g, ''));
    if (parts.some((p) => p === '*')) return rows;
    return rows.map((r) => { const o: any = {}; for (const p of parts) { if (p.includes('(')) continue; const m = p.match(/^(?:([^:]+):)?([^:]+)(?:::\w+)?$/); if (!m) continue; const last = m[2].split(/->>?/).pop()!; o[m[1] ?? last] = get(r, m[2]) ?? null; } return o; });
  };
  const json = (b: any, status = 200, h: Record<string, string> = {}) => new Response(b === undefined ? null : JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json', ...h } });
  const byLand = (file: string, land: string) => (load(file) ?? []).find((x) => x.land === land)?.r ?? [];

  const fake = async (input: any, init?: any): Promise<Response> => {
    const req = input instanceof Request ? input : new Request(input, init);
    const url = new URL(req.url); const bodyText = ['GET', 'HEAD'].includes(req.method) ? '' : await req.text();
    if (url.origin === base) {
      const p = url.pathname;
      if (p.startsWith('/realtime/')) return json({});
      if (p.startsWith('/rest/v1/rpc/')) {
        const name = p.slice('/rest/v1/rpc/'.length); const args = bodyText ? JSON.parse(bodyText) : {}; log.rpc.push({ name, args });
        const land = args.p_land_id ?? args._land_id ?? args.p_land ?? args.land_id;
        if (name === 'resolve_crop_phenology_for_land') return json(byLand('phen', land));
        // the stage of a crop the farmer described: phen_rpc.json = [{ key: 'crop|method|sowing date|transplanting date', r: [row] }]
        if (name === 'resolve_crop_phenology') return json((load('phen_rpc') ?? []).find((x) => x.key === [args.p_crop_code, args.p_cultivation_method, args.p_sow_date, args.p_transplant_date ?? ''].join('|'))?.r ?? []);
        if (name === 'resolve_crop_context') return json(byLand('rpc_resolve_crop_context', land));
        if (name === 'check_farmer_quota') return json({ allowed: true });
        if (name === 'rate_limit_hit') return json({ allowed: true, remaining: 19, reset_at: new Date(Date.now() + 6e4).toISOString() });
        return json([]);
      }
      const t = p.slice('/rest/v1/'.length); log.reads[t] = (log.reads[t] ?? 0) + (['GET', 'HEAD'].includes(req.method) ? 1 : 0);
      const single = (req.headers.get('Accept') ?? '').includes('vnd.pgrst.object'); const prefer = req.headers.get('Prefer') ?? '';
      const reply = (rows: any[], status = 200) => single ? (rows.length === 1 ? json(project(rows, url.searchParams.get('select'))[0], status) : json({ code: 'PGRST116', details: `The result contains ${rows.length} rows`, message: 'JSON object requested, multiple (or no) rows returned' }, 406)) : json(project(rows, url.searchParams.get('select')), status);
      if (req.method === 'GET' || req.method === 'HEAD') {
        const all = run(t, url.searchParams); const range = req.headers.get('Range');
        let from = Number(url.searchParams.get('offset') ?? 0); let lim = Number(url.searchParams.get('limit') ?? 1000);
        if (range && /^\d+-\d+$/.test(range)) { from = Number(range.split('-')[0]); lim = Number(range.split('-')[1]) - from + 1; }
        const page = all.slice(from, from + Math.min(lim, 1000)); // the live API also caps a page at 1000 rows
        if (req.method === 'HEAD') return new Response(null, { status: 200, headers: { 'Content-Range': `*/${all.length}` } });
        if (single || !prefer.includes('count=')) return reply(page);
        return json(project(page, url.searchParams.get('select')), 200, { 'Content-Range': `${from}-${from + page.length - 1}/${all.length}` });
      }
      dirty.add(t); const body = bodyText ? JSON.parse(bodyText) : null; const rows = load(t)!;
      if (req.method === 'POST') {
        const now = new Date().toISOString(); const ins = (Array.isArray(body) ? body : [body]).map((r: any) => ({ id: crypto.randomUUID(), created_at: now, updated_at: now, ...r }));
        rows.push(...ins); ins.forEach((r: any) => log.writes.push({ table: t, op: 'insert', row: r }));
        return prefer.includes('return=representation') ? reply(ins, 201) : json(undefined, 201);
      }
      const hit = run(t, url.searchParams);
      if (req.method === 'PATCH') { hit.forEach((r) => Object.assign(r, body)); log.writes.push({ table: t, op: 'update', row: body }); return prefer.includes('return=representation') ? reply(hit) : new Response(null, { status: 204 }); }
      if (req.method === 'DELETE') { log.writes.push({ table: t, op: 'delete', row: null }); return new Response(null, { status: 204 }); }
    }
    if (/chat\/completions/.test(url.pathname)) {
      const b = JSON.parse(bodyText); const text = (m: any) => typeof m?.content === 'string' ? m.content : JSON.stringify(m?.content);
      const system = b.messages.filter((m: any) => m.role === 'system').map(text).join('\n'); const user = b.messages.filter((m: any) => m.role !== 'system').map(text).join('\n');
      const task = /intent classifier|JSON-only classifier/i.test(system) ? 'classify' : /what a farmer writes about the crop on his field/.test(system) ? 'season' : /say which field signs/.test(system) ? 'signs' : /match a farmer's question to approved advice/i.test(system) ? 'question' : /choose from its stored facts/.test(system) ? 'expert' : /general note inside a farming app/.test(system) ? 'expert_text' : /Extract observations from/.test(user) ? 'perception' : 'words';
      const answer = script.fn({ task, caller: '', system, user }); log.llm.push({ task, system, user, answer });
      if (answer === null) return json({ error: { message: 'offline: scripted failure' } }, 500);
      return json({ choices: [{ message: { content: answer } }], usage: { prompt_tokens: Math.round((system.length + user.length) / 4), completion_tokens: Math.round(answer.length / 4) } });
    }
    log.missing.add(`HOST ${url.hostname}`);
    return new Response('offline', { status: 503 });
  };
  globalThis.fetch = fake as any;
  return { log, tables, load, touch: (t: string) => dirty.add(t) };
}
