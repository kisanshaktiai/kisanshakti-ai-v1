/**
 * CHANGE LOG (newest first)
 * 2026-12-28 UTC — New. The stored evidence AGAINST a cause is used at the one place where causes are scored.
 *
 * Rows come from hypothesis_contradictions:
 *   OBSERVATION  a sign the farmer gave speaks against the cause
 *   STAGE        the cause does not occur at the present crop stage
 * Two problems can occur together, so counter-evidence never deletes a cause. It lowers it by system_config
 * hypothesis_score_weights.counter_evidence and the cause cannot be CONFIRMED on this turn (decision/decision-policy.ts).
 * PATTERN and WEATHER rows have no common format and are not read here (listed in docs/decision-brain/audit-v2/DATA_GAPS.md).
 */
import { normalizeStageForDB } from '../utils/stage-normalizer.ts';

export interface CounterRow { hypothesis_id: string; contradiction_type: string; contradiction_value: string | null; explanation: string | null }
export interface CounterHit { type: 'SIGN' | 'STAGE'; value: string }

/** The rows of these causes. A failed read is logged and gives none: the causes are then scored on their signs alone. */
export async function loadCounterRows(supabase: any, hypothesisIds: string[]): Promise<Map<string, CounterRow[]>> {
  const out = new Map<string, CounterRow[]>();
  if (hypothesisIds.length === 0) return out;
  try {
    const { data, error } = await supabase
      .from('hypothesis_contradictions')
      .select('hypothesis_id, contradiction_type, contradiction_value, explanation')
      .in('contradiction_type', ['OBSERVATION', 'STAGE'])
      .in('hypothesis_id', hypothesisIds);
    if (error) throw new Error(error.message);
    for (const r of (Array.isArray(data) ? data : []) as CounterRow[]) {
      const list = out.get(String(r.hypothesis_id)) ?? [];
      list.push(r);
      out.set(String(r.hypothesis_id), list);
    }
  } catch (e) {
    console.error(`[COUNTER_EVIDENCE] lookup failed err=${(e as Error).message}`);
  }
  return out;
}

/** Pure. A sign the cause itself expects is never counted against it (some rows list the same sign on both sides). */
export function counterHits(rows: ReadonlyArray<CounterRow>, turn: {
  observedKeys: ReadonlySet<string>; ownSignKeys: ReadonlySet<string>; keyOf: (code: string) => string | null;
  stage: string | null; crop: string | null;
}): CounterHit[] {
  const hits: CounterHit[] = [];
  const add = (h: CounterHit) => { if (!hits.some((x) => x.type === h.type && x.value === h.value)) hits.push(h); };
  const stageNow = turn.stage ? normalizeStageForDB(turn.stage, turn.crop).toLowerCase() : null;
  for (const r of rows) {
    const raw = String(r.contradiction_value ?? '').trim();
    if (!raw) continue;
    if (r.contradiction_type === 'OBSERVATION') {
      const key = turn.keyOf(raw);
      if (key && turn.observedKeys.has(key) && !turn.ownSignKeys.has(key)) add({ type: 'SIGN', value: raw.toLowerCase() });
    } else if (r.contradiction_type === 'STAGE' && stageNow) {
      if (normalizeStageForDB(raw, turn.crop).toLowerCase() === stageNow) add({ type: 'STAGE', value: stageNow });
    }
  }
  return hits;
}
