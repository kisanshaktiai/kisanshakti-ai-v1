// ai-smart-schedule/db/scouting-graph.ts — the pest and disease graph of a crop, read for the scouting cards.
//
// 2026-12-29 — The scouting cards were built from decision_rules.condition_code. Most pest rules carry a
// general code there ("etl_threshold", "multi_stage"), so a card named two or three odd signs and left out
// the crop's main pests (sugarcane: no early shoot borer, no white grub). What a pest looks like is stored
// elsewhere: hypothesis_master (the problem), hypothesis_conditions (its signs, stages, crop age, region) and
// hypothesis_rule_mapping (its rules). This file only reads those tables; generator/scouting-signs.ts chooses.
// Read tolerantly: when a read fails the cards are built as before.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.57.2";

export interface ProblemCondition { type: string; key: string; value: unknown; required: boolean; discriminator: boolean; weight: number }
export interface CropProblem { id: string; name: string; type: string; ruleIds: string[];
  /** States whose agricultural university names this among the crop's important pests and diseases (database). */
  importantIn: string[]; conditions: ProblemCondition[] }
export interface SignInfo { label: string; diagnostic: boolean }
export interface ScoutingGraph { problems: CropProblem[]; signs: Map<string, SignInfo> }

type Row = Record<string, unknown>;
const text = (v: unknown) => String(v ?? "").trim();
/** Problems a farmer looks for on a field walk. A shortage or a stress is judged by other parts of the app. */
const SCOUTED_TYPES = ["PEST", "DISEASE"];

async function inChunks(ids: string[], size: number, read: (part: string[]) => PromiseLike<{ data: unknown; error: unknown }>): Promise<Row[] | null> {
  const out: Row[] = [];
  for (let i = 0; i < ids.length; i += size) {
    const { data, error } = await read(ids.slice(i, i + size));
    if (error) return null;
    out.push(...((data ?? []) as Row[]));
  }
  return out;
}

export async function getScoutingGraph(supabase: SupabaseClient, cropCode: string, language: string | null): Promise<ScoutingGraph | null> {
  const lang = text(language).toLowerCase() || "en";
  try {
    const { data, error } = await supabase.from("hypothesis_master").select("*").ilike("crop_code", cropCode).eq("is_active", true).limit(1000);
    if (error) return null;
    const heads = ((data ?? []) as Row[]).filter((r) => SCOUTED_TYPES.includes(text(r.hypothesis_type).toUpperCase()));
    if (!heads.length) return { problems: [], signs: new Map() };
    const ids = heads.map((r) => text(r.hypothesis_id));
    const conditions = await inChunks(ids, 60, (p) => supabase.from("hypothesis_conditions").select("hypothesis_id, condition_type, condition_key, value_json, is_required, is_discriminator, weight, is_quarantined").in("hypothesis_id", p).limit(1000));
    const links = await inChunks(ids, 15, (p) => supabase.from("hypothesis_rule_mapping").select("hypothesis_id, rule_id").in("hypothesis_id", p).limit(1000));
    if (!conditions || !links) return null;
    const codes = [...new Set(conditions.filter((c) => c.condition_type === "OBSERVATION" && c.is_quarantined !== true).map((c) => text(c.condition_key)).filter(Boolean))];
    const flags = await inChunks(codes, 80, (p) => supabase.from("observation_master").select("observation_code, is_diagnostic, is_farmer_observable, is_active").in("observation_code", p).limit(1000));
    const labels = await inChunks(codes, 80, (p) => supabase.from("observation_translations").select("observation_code, language_code, display_text").in("observation_code", p).in("language_code", [lang, "en"]).limit(1000));
    if (!flags || !labels) return null;
    const label = new Map<string, string>();
    for (const r of labels) { const t = text(r.display_text); if (t && (text(r.language_code).toLowerCase() === lang || !label.has(text(r.observation_code)))) label.set(text(r.observation_code), t); }
    const signs = new Map<string, SignInfo>();
    for (const r of flags) {
      const l = label.get(text(r.observation_code));
      if (l && r.is_farmer_observable !== false && r.is_active !== false) signs.set(text(r.observation_code), { label: l, diagnostic: r.is_diagnostic === true });
    }
    const problems = heads.map((h) => {
      const id = text(h.hypothesis_id);
      return {
        id, type: text(h.hypothesis_type).toUpperCase(), name: text(h[`cause_name_${lang}`]) || text(h.cause_name_en),
        ruleIds: [...new Set(links.filter((l) => text(l.hypothesis_id) === id).map((l) => text(l.rule_id)))],
        importantIn: (Array.isArray(h.important_in_regions) ? h.important_in_regions : []).map((x) => text(x).toUpperCase()),
        conditions: conditions.filter((c) => text(c.hypothesis_id) === id && c.is_quarantined !== true)
          .map((c) => ({ type: text(c.condition_type).toUpperCase(), key: text(c.condition_key), value: c.value_json, required: c.is_required === true, discriminator: c.is_discriminator === true, weight: Number(c.weight ?? 0) || 0 })),
      };
    });
    return { problems, signs };
  } catch { return null; }
}
