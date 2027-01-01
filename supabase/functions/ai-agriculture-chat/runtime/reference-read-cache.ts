// REFERENCE READ CACHE
//
// One farmer turn asked the database for the same reference rows many times: the cause graph is built several times in a
// turn, and each time read the same signs, causes and links one by one (about 260 requests, 9 of 22 seconds on 31 Dec 2026).
// This keeps the answer of a GET on a reference table for a short time, and lets equal requests that run together share one call.
//
// Only reference tables are listed. Nothing about a farmer, a land, a session, weather or a price is ever kept here.
// The key holds the full address and the caller's key and headers, so one caller can never get another caller's view.

const REFERENCE_TABLES = new Set([
  'hypothesis_master', 'hypothesis_conditions', 'hypothesis_contradictions', 'hypothesis_rule_mapping', 'rule_conflict_matrix',
  'observation_master', 'observation_aliases', 'observation_translations', 'observation_intent_master', 'intent_observation_mapping',
  'intent_semantic_class_allowlist', 'intent_translations', 'direct_intent_rule_scope', 'direct_advisory_routes', 'emergency_observation_codes',
  'decision_rules', 'rule_category_master', 'rule_source_evidence', 'knowledge_sources', 'chemical_regulatory_status', 'etl_standards',
  'crop_stage_master', 'crop_stage_graph', 'crop_stage_knowledge', 'crop_stage_plant_part', 'crop_stage_aliases', 'crop_vocabulary',
  'crop_baseline_guidelines_v2', 'crop_sowing_window', 'crops', 'crop_code_registry', 'crop_synonyms', 'cultivation_method_master',
  'germination_gate_params', 'agro_climatic_zones', 'states', 'water_sources', 'system_config', 'ui_translations',
  'symptom_reference_photo', 'symptom_reference_photo_translations',
]);
const TTL_MS = 3 * 60 * 1000;
const MAX_ENTRIES = 600;
const MAX_BODY_CHARS = 150_000; // the big lists are kept by their own loaders
const KEY_HEADERS = ['authorization', 'apikey', 'accept', 'accept-profile', 'prefer', 'range', 'range-unit'];

interface Kept { at: number; status: number; headers: [string, string][]; body: string }
const kept = new Map<string, Kept>();
const running = new Map<string, Promise<Kept | null>>();
const stats = { hit: 0, shared: 0, read: 0 };

/** The cache key of a request, or null when it must always go to the database. */
export function referenceKey(url: string, method: string, headers: Headers, base: string): string | null {
  if (method !== 'GET' || !base || !url.startsWith(`${base}/rest/v1/`)) return null;
  const table = url.slice(base.length + '/rest/v1/'.length).split('?')[0];
  if (!REFERENCE_TABLES.has(table)) return null;
  return `${url}\n${KEY_HEADERS.map((h) => headers.get(h) ?? '').join('\n')}`;
}

const give = (k: Kept) => new Response(k.body, { status: k.status, headers: k.headers });

/** Wraps a fetch. Pure of globals, so it can be tested. */
export function withReferenceCache(inner: typeof fetch, base: string, now: () => number = Date.now): typeof fetch {
  return (async (input: any, init?: any): Promise<Response> => {
    let key: string | null = null;
    try {
      const isReq = input instanceof Request;
      key = referenceKey(isReq ? input.url : String(input), String(init?.method ?? (isReq ? input.method : 'GET')).toUpperCase(),
        new Headers(init?.headers ?? (isReq ? input.headers : undefined)), base);
    } catch { key = null; }
    if (!key) return inner(input, init);

    const old = kept.get(key);
    if (old && now() - old.at < TTL_MS) { stats.hit++; return give(old); }
    const same = running.get(key);
    if (same) { const k = await same; if (k) { stats.shared++; return give(k); } return inner(input, init); }

    let direct: Response | null = null; let failure: unknown = null;
    const p = (async (): Promise<Kept | null> => {
      try {
        const res = await inner(input, init); stats.read++;
        if (res.status !== 200 && res.status !== 206) { direct = res; return null; } // an error is never kept
        const body = await res.text();
        const k: Kept = { at: now(), status: res.status, headers: [...res.headers].filter(([h]) => !/^content-(length|encoding)$/i.test(h)), body };
        if (body.length <= MAX_BODY_CHARS) { if (kept.size >= MAX_ENTRIES) kept.clear(); kept.set(key!, k); }
        return k;
      } catch (e) { failure = e; return null; }
    })();
    running.set(key, p);
    try {
      const k = await p;
      if (k) return give(k);
      if (direct) return direct;
      throw failure;
    } finally { running.delete(key); }
  }) as typeof fetch;
}

/** Reads and resets the counters, for one log line per turn. */
export function takeReferenceStats(): { hit: number; shared: number; read: number } {
  const s = { ...stats }; stats.hit = stats.shared = stats.read = 0; return s;
}
export function clearReferenceCache(): void { kept.clear(); }

const base = String((globalThis as any).Deno?.env?.get?.('SUPABASE_URL') ?? '').replace(/\/$/, '');
if (base && !(globalThis as any).__referenceCacheOn) {
  (globalThis as any).__referenceCacheOn = true;
  globalThis.fetch = withReferenceCache(globalThis.fetch.bind(globalThis), base);
}
