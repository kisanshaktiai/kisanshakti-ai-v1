// Note: docs/changelog.

import { SymbolContract } from '../runtime/symbol-contract.ts';
import {
  resolveAliasCanonical as _idxResolveAliasCanonical,
  getObservationMaster as _idxGetMaster,
  observationIndexReady as _idxReady,
} from '../utils/db-ssot/observation-index.ts';
import { observationAliasRows, observationMasterRows, observationSourceIsPartial } from '../utils/db-ssot/observation-source.ts';

export interface ResolvedObservationSymbol {
  raw_symbol: string;
  graph_symbol: string | null;
  canonical_observation_id: string | null;
  canonical_observation_code: string | null;
  resolved: boolean;
  source: 'observation_aliases' | 'observation_master' | 'unresolved';
  reason?: string;
}

function formatVariants(input: unknown): string[] {
  const raw = String(input ?? '').trim();
  const graph = SymbolContract.normalizeOrEmpty(raw);
  const lower = raw.toLowerCase().replace(/[\s-]+/g, '_');
  const variants = [raw, graph, graph.toLowerCase(), lower]
    .map((v) => String(v || '').trim())
    .filter(Boolean);
  return Array.from(new Set(variants));
}

export async function resolveObservationSymbol(
  supabase: any,
  input: unknown,
): Promise<ResolvedObservationSymbol> {
  const extracted = SymbolContract.extract(input);
  const originalRaw = String(input ?? '').trim();
  const raw = originalRaw || extracted.symbol || '';
  const graph = extracted.symbol;

  if (!graph || !supabase) {
    return {
      raw_symbol: raw,
      graph_symbol: graph,
      canonical_observation_id: null,
      canonical_observation_code: null,
      resolved: false,
      source: 'unresolved',
      reason: extracted.violation || 'missing_supabase_or_symbol',
    };
  }

  const variants = formatVariants(raw);


  // Phase 3b: index-first alias resolution. Only fall through to per-request
  // DB queries when the index is not warm (cold boot / preload failure).
  if (_idxReady()) {
    for (const v of variants) {
      const canonical = _idxResolveAliasCanonical(v);
      if (canonical) {
        const masterRow = _idxGetMaster(canonical);
        const canonicalCode = masterRow?.observation_code ?? canonical;
        return {
          raw_symbol: raw,
          graph_symbol: SymbolContract.normalize(canonicalCode),
          canonical_observation_id: canonicalCode,
          canonical_observation_code: canonicalCode,
          resolved: true,
          source: 'observation_aliases',
        };
      }
    }
    // Alias miss — try master directly via index.
    for (const v of variants) {
      const masterRow = _idxGetMaster(v);
      if (masterRow?.observation_code) {
        return {
          raw_symbol: raw,
          graph_symbol: SymbolContract.normalize(masterRow.observation_code),
          canonical_observation_id: masterRow.observation_code,
          canonical_observation_code: masterRow.observation_code,
          resolved: true,
          source: 'observation_master',
        };
      }
    }
    console.warn(`[SYMBOL_RESOLVER] unresolved symbol=${graph} (index-authoritative)`);
    return {
      raw_symbol: raw,
      graph_symbol: graph,
      canonical_observation_id: null,
      canonical_observation_code: null,
      resolved: false,
      source: 'unresolved',
      reason: 'no_observation_master_or_alias_node',
    };
  }

  // Cold-boot fallback: index not warm — original DB path (unchanged).
  console.warn(`[SYMBOL_RESOLVER][COLD_BOOT] index not ready symbol=${graph} — using legacy DB path`);
  try {
    let aliasRows: any[] = [];
    const aliasByCode = await supabase
      .from('observation_aliases')
      .select('alias_code, alias_normalized, alias_text, canonical_code, active')
      .eq('active', true)
      .in('alias_code', variants);

    if (aliasByCode.error) {
      console.warn(`[SYMBOL_RESOLVER] alias_code lookup failed symbol=${graph} error=${aliasByCode.error.message}`);
    } else if (Array.isArray(aliasByCode.data)) {
      aliasRows = aliasByCode.data;
    }

    if (aliasRows.length === 0) {
      const aliasByNormalized = await supabase
        .from('observation_aliases')
        .select('alias_code, alias_normalized, alias_text, canonical_code, active')
        .eq('active', true)
        .in('alias_normalized', variants);
      if (aliasByNormalized.error) {
        console.warn(`[SYMBOL_RESOLVER] alias_normalized lookup failed symbol=${graph} error=${aliasByNormalized.error.message}`);
      } else if (Array.isArray(aliasByNormalized.data)) {
        aliasRows = aliasByNormalized.data;
      }
    }

    if (aliasRows.length === 0) {
      const aliasByText = await supabase
        .from('observation_aliases')
        .select('alias_code, alias_normalized, alias_text, canonical_code, active')
        .eq('active', true)
        .in('alias_text', variants);
      if (aliasByText.error) {
        console.warn(`[SYMBOL_RESOLVER] alias_text lookup failed symbol=${graph} error=${aliasByText.error.message}`);
      } else if (Array.isArray(aliasByText.data)) {
        aliasRows = aliasByText.data;
      }
    }

    if (Array.isArray(aliasRows) && aliasRows.length > 0) {
      const canonical = String(aliasRows[0]?.canonical_code || '').trim();
      if (canonical) {
        const master = await resolveMasterRow(supabase, canonical);
        return {
          raw_symbol: raw,
          graph_symbol: SymbolContract.normalize(canonical),
          canonical_observation_id: master?.observation_code ?? canonical,
          canonical_observation_code: master?.observation_code ?? canonical,
          resolved: true,
          source: 'observation_aliases',
        };
      }
    }
  } catch (e) {
    console.warn(`[SYMBOL_RESOLVER] alias exception symbol=${graph} error=${(e as Error).message}`);
  }

  const master = await resolveMasterRow(supabase, raw);
  if (master?.observation_code) {
    return {
      raw_symbol: raw,
      graph_symbol: SymbolContract.normalize(master.observation_code),
      canonical_observation_id: master.observation_code,
      canonical_observation_code: master.observation_code,
      resolved: true,
      source: 'observation_master',
    };
  }

  console.warn(`[SYMBOL_RESOLVER] unresolved symbol=${graph}`);
  return {
    raw_symbol: raw,
    graph_symbol: graph,
    canonical_observation_id: null,
    canonical_observation_code: null,
    resolved: false,
    source: 'unresolved',
    reason: 'no_observation_master_or_alias_node',
  };
}

async function resolveMasterRow(
  supabase: any,
  code: unknown,
): Promise<{ observation_code: string } | null> {
  const variants = formatVariants(code);
  if (variants.length === 0) return null;
  try {
    const { data, error } = await supabase
      .from('observation_master')
      .select('observation_code')
      .in('observation_code', variants)
      .limit(1);
    if (error) {
      console.warn(`[SYMBOL_RESOLVER] master lookup failed error=${error.message}`);
      return null;
    }
    const row = Array.isArray(data) ? data[0] : null;
    return row?.observation_code ? row : null;
  } catch (e) {
    console.warn(`[SYMBOL_RESOLVER] master exception error=${(e as Error).message}`);
    return null;
  }
}

export async function resolveObservationSymbols(
  supabase: any,
  inputs: ReadonlyArray<unknown>,
): Promise<ResolvedObservationSymbol[]> {
  const out: ResolvedObservationSymbol[] = [];
  const seen = new Set<string>();
  for (const input of inputs ?? []) {
    const resolved = await resolveObservationSymbol(supabase, input);
    const key = resolved.canonical_observation_code || resolved.graph_symbol || resolved.raw_symbol;
    const norm = SymbolContract.normalizeOrEmpty(key);
    if (norm && seen.has(norm)) continue;
    if (norm) seen.add(norm);
    out.push(resolved);
  }
  return out;
}

const ALIAS_KEYS = ['alias_code', 'alias_normalized', 'alias_text'] as const;
/** The sign lists already in memory, by exact text, as the three database lookups find them. Built again when the lists are loaded again. */
let memory: { from: unknown; by: Record<string, Map<string, any[]>>; master: Set<string> } | null = null;
function signsInMemory() {
  if (observationSourceIsPartial()) return null;
  const rows = observationAliasRows();
  if (memory?.from !== rows) {
    const by: Record<string, Map<string, any[]>> = {};
    for (const col of ALIAS_KEYS) {
      const m = new Map<string, any[]>();
      for (const r of rows as any[]) { const k = r[col]; if (k) { const l = m.get(k); if (l) l.push(r); else m.set(k, [r]); } }
      by[col] = m;
    }
    memory = { from: rows, by, master: new Set(observationMasterRows().map((r) => String(r.observation_code))) };
  }
  return memory;
}

// Batched canonical map for graph matching. This is identity resolution only:
export async function resolveObservationSymbolMap(
  supabase: any,
  inputs: ReadonlyArray<unknown>,
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const rawInputs = Array.from(new Set((inputs ?? [])
    .map((x) => String(x ?? '').trim())
    .filter(Boolean)));
  const variants = Array.from(new Set(rawInputs.flatMap(formatVariants)));

  for (const raw of rawInputs) {
    for (const v of formatVariants(raw)) out.set(v, raw);
  }
  if (!supabase || variants.length === 0) return out;

  const aliasRows: any[] = [];
  const mem = signsInMemory();
  if (mem) for (const column of ALIAS_KEYS) for (const v of variants) aliasRows.push(...(mem.by[column].get(v) ?? []));
  else for (const column of ALIAS_KEYS) {
    for (const batch of chunk(variants, 250)) {
      try {
        const { data, error } = await supabase
          .from('observation_aliases')
          .select('alias_code, alias_normalized, alias_text, canonical_code, active')
          .eq('active', true)
          .in(column, batch);
        if (error) console.warn(`[SYMBOL_RESOLVER] batch alias ${column} lookup failed error=${error.message}`);
        else if (Array.isArray(data)) aliasRows.push(...data);
      } catch (e) {
        console.warn(`[SYMBOL_RESOLVER] batch alias ${column} exception error=${(e as Error).message}`);
      }
    }
  }

  const canonicalCandidates = new Set<string>();
  for (const row of aliasRows) {
    const canonical = String(row?.canonical_code || '').trim();
    if (!canonical) continue;
    canonicalCandidates.add(canonical);
    for (const key of [row.alias_code, row.alias_normalized, row.alias_text]) {
      for (const v of formatVariants(key)) out.set(v, canonical);
    }
  }

  const masterCandidates = Array.from(new Set([...variants, ...canonicalCandidates]));
  if (mem) {
    for (const code of masterCandidates) if (mem.master.has(code)) for (const v of formatVariants(code)) out.set(v, code);
  } else for (const batch of chunk(masterCandidates, 250)) {
    try {
      const { data, error } = await supabase
        .from('observation_master')
        .select('observation_code')
        .in('observation_code', batch);
      if (error) {
        console.warn(`[SYMBOL_RESOLVER] batch master lookup failed error=${error.message}`);
      } else if (Array.isArray(data)) {
        for (const row of data) {
          const code = String(row?.observation_code || '').trim();
          if (!code) continue;
          for (const v of formatVariants(code)) out.set(v, code);
        }
      }
    } catch (e) {
      console.warn(`[SYMBOL_RESOLVER] batch master exception error=${(e as Error).message}`);
    }
  }

  for (const raw of rawInputs) {
    const resolved = formatVariants(raw).map((v) => out.get(v)).find(Boolean) ?? raw;
    for (const v of formatVariants(raw)) out.set(v, resolved);
    for (const v of formatVariants(resolved)) out.set(v, resolved);
  }
  return out;
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export async function sameNode(
  supabase: any,
  a: unknown,
  b: unknown,
): Promise<boolean> {
  const [ra, rb] = await Promise.all([
    resolveObservationSymbol(supabase, a),
    resolveObservationSymbol(supabase, b),
  ]);
  const ca = ra.canonical_observation_code || ra.graph_symbol;
  const cb = rb.canonical_observation_code || rb.graph_symbol;
  return !!ca && !!cb && SymbolContract.equals(ca, cb);
}
