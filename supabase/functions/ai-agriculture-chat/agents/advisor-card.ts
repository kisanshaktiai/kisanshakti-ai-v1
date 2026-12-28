// CHANGE LOG (newest first)
// 2026-12-28 UTC (2) — A held card with no care step of its own gets steps without a pesticide from decision/expert-answer.ts.
// 2026-12-28 UTC — The farmer's count answer releases or withholds the product; a held card keeps the care steps that
//   name no pesticide, and the limit is shown in the farmer's language.
// 2026-12-27 UTC — STEP 0 SAFETY FIXES (docs/decision-brain/audit-v2/PLAN.md). Unclear cause: no product, dose, fertiliser, organic option or note of
//   another rule is shown. Clear cause: a pesticide waits while its threshold is not checked or a block rule applies. A held
//   card takes the name of the cause from hypothesis_master, because rule texts often name the product. A denied sign is not
//   listed again as a sign to check.
// 2026-12-26 19:38 UTC — Archive: docs/changelog/ai-agriculture-chat/agents__advisor-card.md
/**
 * ADVISOR CARD — the farmer-facing contract of every decision turn (2026-09-09).
 *
 * Order is fixed by the product logic: RESPECT → WHAT HAPPENED → WHY → HOW TO FIX → extras → products.
 * The LLM is an EXPLAINER only: each field is rewritten in the farmer's language from the DB facts for that
 * field and nothing else. Numbers are re-checked against the DB facts, the farmer glossary is applied, and if the
 * model fails or invents, the card falls back to the DB facts as they are (the UI still renders the structure).
 * Products come from master_products through the existing lookup — never from the model.
 */
import { explainDecision, type FactFrame, type Fact } from './explainer.ts';
import { readPhiWarningGate } from '../data/rule-repository.ts';
import { getConfigRaw } from '../utils/db-ssot/system-config-cache.ts';
import { hasDoseWords, hasFormulation, isChemicalRow, loadRuleGateRows, readSprayGate, sprayHoldReason } from '../decision/spray-gate.ts';
import { thresholdInLanguage } from '../decision/threshold-question.ts';
import { isDiagnosisRule } from '../utils/farmer-text-filter.ts';
import { expertAnswer, type ExpertMode } from '../decision/expert-answer.ts';
import { loadCauseName } from '../decision/confirmed-cause-reply.ts';
import { readConfigText } from '../decision/config-reply-text.ts';
import { loadSignLabels } from '../decision/hypothesis-clarification-builder.ts';

/** What the brain's decision point says about the evidence behind this answer. */
export interface AdvisorEvidence {
  level: 'CONFIRMED' | 'LIKELY';
  top_hypothesis_id?: string | null;
  /** signs the farmer gave (never listed again as signs to check) */
  given_signs?: ReadonlyArray<string>;
  /** signs the farmer said are absent */
  denied_signs?: ReadonlyArray<string>;
}
export interface EvidenceCautionGate {
  withheld_input_classes: string[]; withhold_when_class_missing: boolean;
  notice: string; withheld_action: string; watch_intro: string;
}
/** Classes held back when the settings row is absent. The farmer-facing sentences come only from the row. */
export const EVIDENCE_CAUTION_FALLBACK: EvidenceCautionGate = {
  withheld_input_classes: ['synthetic', 'mixed_synthetic'], withhold_when_class_missing: true,
  notice: '', withheld_action: '', watch_intro: '',
};
export function parseEvidenceCautionGate(raw: unknown): EvidenceCautionGate {
  const r = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw as Record<string, unknown> : {};
  const classes = Array.isArray(r.withheld_input_classes)
    ? r.withheld_input_classes.map((c) => String(c ?? '').trim().toLowerCase()).filter(Boolean)
    : EVIDENCE_CAUTION_FALLBACK.withheld_input_classes;
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  return {
    withheld_input_classes: classes,
    withhold_when_class_missing: typeof r.withhold_when_class_missing === 'boolean'
      ? r.withhold_when_class_missing : EVIDENCE_CAUTION_FALLBACK.withhold_when_class_missing,
    notice: str(r.notice), withheld_action: str(r.withheld_action), watch_intro: str(r.watch_intro),
  };
}
/** True when a product of this input class is held back on likely-only evidence. */
export function productWithheld(gate: EvidenceCautionGate, inputClass: unknown, hasProduct: boolean): boolean {
  if (!hasProduct) return false;
  const cls = String(inputClass ?? '').trim().toLowerCase();
  if (!cls || cls === 'unknown') return gate.withhold_when_class_missing;
  return gate.withheld_input_classes.includes(cls);
}

export interface AdvisorProduct { name: string; brand?: string | null; company?: string | null; image_url?: string | null; pack_sizes?: string | null; product_id?: string | null;
  /** set only when the farmer's tenant sells it (see lookupMarketProductDetails) */
  tenant_product_id?: string | null; price?: number | null; unit?: string | null; }
export interface AdvisorCard {
  version: 1;
  language: string;
  kind: 'ADVICE' | 'DO_NOT' | 'INFO';
  greeting: string;
  crop?: string | null; stage?: string | null; das?: number | null;
  what_happened: string;
  why: string;
  how_to_fix: string;
  how_lines: string[];              // structured HOW: product/dose/method/water/timing/safety/check (already in farmer language)
  extras: Array<{ title: string; text: string }>;   // secondary rules, blocks, notes — collapsed in UI
  options: Array<{ title: string; text: string }>;  // alternatives / organic option — collapsed in UI
  economics?: { yield_gain_pct?: number | null; cost_min?: number | null; cost_max?: number | null; cost_estimated?: number | null } | null;
  products: AdvisorProduct[];       // collapsed in UI; from master_products only
  /** traceability: every claim's origin, so the answer can be audited back to the row that produced it */
  provenance: { rule_id?: string | null; scientific_source?: string | null; scientific_basis?: string | null;
    university_source?: string | null; mode_of_action?: string | null; chemical_class?: string | null;
    resistance_group?: string | null; regulatory_status?: string | null; phi_source?: string | null;
    confidence_score?: number | null; knowledge_text?: string | null };
  source: { rule_id?: string | null; explained_by: 'LLM' | 'LLM_REPAIRED' | 'FACTS_ONLY'; verification?: unknown;
    /** 2026-12-26 — the decision point's evidence level for this answer, and whether a chemical product was held back */
    evidence_level?: 'CONFIRMED' | 'LIKELY' | null; product_withheld?: boolean };
}

type SourceFacts = { crop?: string; stage?: string; das?: number | null; kind: AdvisorCard['kind']; rule_id?: string | null;
  cause?: string | null; action_text?: string | null; reason_text?: string | null;
  product?: string | null; dose?: string | null; method?: string | null; water?: string | null; timing?: string | null;
  safety: string[]; /** the waiting-period line inside `safety`, when the rule carries a day count */ phi_line?: string | null; checks: string[]; failures: string[]; options: Array<{ title: string; text: string }>;
  economics?: { yield_gain_pct?: number | null; cost_min?: number | null; cost_max?: number | null; cost_estimated?: number | null } | null;
  provenance: AdvisorCard['provenance'];
  extras: Array<{ title: string; text: string; rule_id?: string | null }> };

function collectFacts(decision: any): SourceFacts | null {
  const p = decision?.primary_decision; if (!p) return null;
  const a = p.application_details || {};
  const at = String(p.action_type || '').toUpperCase();
  const isBlock = /^(BLOCK|NO_ACTION_REQUIRED|URGENT_BLOCK|WEATHER_BLOCK|AVOID)$/.test(at) || String(a.rule_intent || '').toLowerCase() === 'block';
  const safety: string[] = [];
  const phiLine = (typeof a.phi_days === 'number' && a.phi_days > 0) ? `PHI ${a.phi_days} days` : null;
  if (phiLine) safety.push(phiLine);
  if (typeof a.reentry_interval_hours === 'number' && a.reentry_interval_hours > 0) safety.push(`re-entry ${a.reentry_interval_hours} h`);
  if (a.bee_toxicity && String(a.bee_toxicity).toLowerCase() === 'high') safety.push('highly toxic to bees — never during flowering');
  if (a.farmer_safety_level && String(a.farmer_safety_level).toLowerCase() !== 'safe') safety.push(`safety: ${a.farmer_safety_level}`);
  const checks: string[] = Array.isArray(a.success_indicators) ? a.success_indicators.filter((s: unknown) => typeof s === 'string') : [];
  // 2026-09-09 — EXPLAINABILITY: failure_indicators tell the farmer what "not working" looks like; alternatives and
  // organic_alternative are DB-authored options; ROI/cost are the economics the row carries. All were being dropped.
  const failures: string[] = Array.isArray(a.failure_indicators) ? a.failure_indicators.filter((s: unknown) => typeof s === 'string') : [];
  const options: Array<{ title: string; text: string }> = [];
  const altList = Array.isArray(a.alternatives) ? a.alternatives : (a.alternatives ? [a.alternatives] : []);
  for (const alt of altList) { const t = typeof alt === 'string' ? alt : (alt?.text ?? alt?.name ?? ''); if (t) options.push({ title: '', text: String(t) }); }
  if (a.organic_alternative) options.push({ title: 'organic', text: String(a.organic_alternative) });
  const economics = (a.roi_yield_gain_pct != null || a.input_cost_per_acre_min != null || a.total_cost_estimated != null)
    ? { yield_gain_pct: a.roi_yield_gain_pct ?? null, cost_min: a.input_cost_per_acre_min ?? a.material_cost_per_acre_min ?? null,
        cost_max: a.input_cost_per_acre_max ?? a.material_cost_per_acre_max ?? null, cost_estimated: a.total_cost_estimated ?? null }
    : null;
  const provenance = { rule_id: p.rule_id || a.rule_id || null, scientific_source: a.scientific_source || null,
    scientific_basis: a.scientific_basis || null, university_source: a.university_source || null,
    mode_of_action: a.mode_of_action || null, chemical_class: a.chemical_class || null, resistance_group: a.resistance_group || null,
    regulatory_status: a.regulatory_status || null, phi_source: a.phi_source || null,
    confidence_score: (typeof p.confidence_score === 'number' ? p.confidence_score : a.confidence_score) ?? null,
    knowledge_text: a.knowledge_text || null };
  const extras: SourceFacts['extras'] = [];
  for (const s of (decision.secondary_decisions || [])) { const sa = s?.application_details || {}; const st = sa.action_text ?? s?.action_text;
    if (st && String(st) !== String(a.action_text ?? '')) extras.push({ title: String(s.cause || s.rule_id || ''), text: String(st), rule_id: s.rule_id ?? sa.rule_id ?? null }); }
  for (const b of (decision.blocked_actions || [])) { if (b?.reason) extras.push({ title: String(b.action || 'blocked'), text: String(b.reason) }); }
  return { kind: isBlock ? 'DO_NOT' : 'ADVICE', rule_id: p.rule_id || a.rule_id || null, cause: p.cause || a.cause || null,
    action_text: a.action_text || p.specific_action || null, reason_text: a.reason_text || null,
    product: a.active_ingredient || ((p.rule_id || a.rule_id) ? null : a.product_name) || null, dose: a.dosage_per_acre || null, method: a.application_method || null,
    water: a.water_volume_per_acre || null, timing: p.timing?.best_time_of_day || null, safety, phi_line: phiLine, checks, failures, options, economics, provenance, extras };
}

/** Empties every line that can carry a product or a dose. The organic option stays; the caller decides on it. */
function holdAdvice(f: SourceFacts): void {
  f.product = null; f.dose = null; f.method = null; f.water = null; f.timing = null;
  f.safety = []; f.phi_line = null; f.economics = null; f.checks = []; f.failures = [];
  f.options = f.options.filter((o) => o.title === 'organic');
  f.provenance = { ...f.provenance, mode_of_action: null, chemical_class: null, resistance_group: null, phi_source: null, knowledge_text: null,
    scientific_source: null, scientific_basis: null, university_source: null };
}

/** The symbolic layer's decision, expressed as a semantic frame the explainer can speak from. */
function toFactFrame(f: SourceFacts): FactFrame {
  const q = (text?: string | null) => {
    const out: Array<{ value: number; unit: string; basis?: string }> = [];
    for (const m of String(text ?? '').matchAll(/(\d+(?:[.,]\d+)?)\s*([^\s\d,.;:()]{1,12})/gu)) out.push({ value: parseFloat(m[1].replace(',', '.')), unit: m[2] });
    return out.length ? out : undefined;
  };
  const facts: Fact[] = [];
  if (f.cause) facts.push({ role: 'situation', concept: 'other', code: f.rule_id ?? null, gloss: f.cause, quantities: q(f.cause) });
  if (f.reason_text) facts.push({ role: 'cause', gloss: f.reason_text, quantities: q(f.reason_text) });
  if (f.action_text) facts.push({ role: 'action', gloss: f.action_text, quantities: q(f.action_text) });
  if (f.product) facts.push({ role: 'input', concept: 'product', gloss: f.product + (f.dose ? ` — ${f.dose}` : ''), quantities: q(f.dose ?? '') });
  if (f.method) facts.push({ role: 'method', concept: 'practice', gloss: f.method });
  if (f.water) facts.push({ role: 'method', concept: 'measure', gloss: f.water, quantities: q(f.water) });
  if (f.timing) facts.push({ role: 'method', concept: 'practice', gloss: f.timing });
  for (const s2 of f.safety) facts.push({ role: 'safety', concept: 'measure', gloss: s2, quantities: q(s2) });
  for (const c of f.checks) facts.push({ role: 'check', gloss: c, quantities: q(c) });
  for (const c of f.failures) facts.push({ role: 'check', gloss: `If this is seen, the treatment is not working: ${c}`, quantities: q(c) });
  for (const o of f.options) facts.push({ role: 'note', concept: 'practice', gloss: o.title ? `${o.title}: ${o.text}` : o.text, quantities: q(o.text) });
  if (f.economics?.yield_gain_pct != null) facts.push({ role: 'note', concept: 'measure', gloss: `expected yield gain up to ${f.economics.yield_gain_pct}%`, quantities: [{ value: Number(f.economics.yield_gain_pct), unit: '%' }] });
  if (f.economics?.cost_min != null || f.economics?.cost_max != null) facts.push({ role: 'note', concept: 'measure', gloss: `input cost per acre ${f.economics.cost_min ?? ''}${f.economics.cost_max != null ? `-${f.economics.cost_max}` : ''}`, quantities: [f.economics.cost_min, f.economics.cost_max].filter((v) => v != null).map((v) => ({ value: Number(v), unit: 'currency' })) });
  if (f.provenance.mode_of_action) facts.push({ role: 'note', concept: 'product', gloss: `how this product works: ${f.provenance.mode_of_action}` });
  if (f.provenance.resistance_group) facts.push({ role: 'note', concept: 'product', gloss: `rotate with a different group next spray (this one is ${f.provenance.resistance_group})` });
  for (const e of f.extras) facts.push({ role: 'note', gloss: `${e.title}: ${e.text}`, quantities: q(e.text) });
  return { kind: f.kind, crop: f.crop ?? null, stage: f.stage ?? null, das: f.das ?? null, area_acres: null, facts, rule_id: f.rule_id ?? null };
}

/** Text compared without spaces and sentence punctuation of any script. */
function sameTextKey(s: unknown): string {
  return String(s ?? '').normalize('NFC').toLowerCase().replace(/[\s\p{P}]+/gu, '');
}
/**
 * The card is read top to bottom: what happened → why → how to fix → how lines → notes. A line whose whole text is
 * already inside an earlier line adds nothing for the farmer, so it is dropped. Nothing is reworded.
 */
export function dropRepeatedLines(c: { what_happened: string; why: string; how_to_fix: string; how_lines: string[];
  extras: Array<{ title: string; text: string }> }): void {
  const kept: string[] = [];
  const isRepeat = (t: unknown): boolean => {
    const k = sameTextKey(t);
    if (!k) return true;
    if (kept.some((x) => x.includes(k))) return true;
    kept.push(k); return false;
  };
  if (isRepeat(c.what_happened)) c.what_happened = '';
  if (isRepeat(c.why)) c.why = '';
  if (isRepeat(c.how_to_fix)) c.how_to_fix = '';
  c.how_lines = (c.how_lines ?? []).filter((l) => !isRepeat(l));
  c.extras = (c.extras ?? []).filter((e) => !isRepeat(e?.text));
}

/** Facts-only card: the DB's own wording, used when the explainer cannot be trusted. */
function factsOnlyCard(f: SourceFacts) {
  const how: string[] = [];
  if (f.kind !== 'DO_NOT') {
    if (f.product) how.push(`${f.product}${f.dose ? ` — ${f.dose}` : ''}`);
    if (f.method) how.push(f.method); if (f.water) how.push(f.water); if (f.timing) how.push(f.timing);
    how.push(...f.safety); if (f.checks.length) how.push(...f.checks.slice(0, 3));
    if (f.failures.length) how.push(...f.failures.slice(0, 2));
  }
  return { greeting: '', what_happened: f.cause ?? f.action_text ?? '', why: f.reason_text ?? '', how_to_fix: f.action_text ?? '', how_lines: how, extras: f.extras };
}

export async function buildAdvisorCard(opts: {
  decision: any; lang: string; supabase: any; landContext?: any;
  llm?: (system: string, user: string) => Promise<string>;
  products?: AdvisorProduct[]; traceId?: string; greetingFallback?: string;
  /** 2026-12-26 — the decision point's evidence level; absent = as before (no change to the card). */
  evidence?: AdvisorEvidence | null;
}): Promise<AdvisorCard | null> {
  const f = collectFacts(opts.decision); if (!f) return null;
  const lang = String(opts.lang || 'en');
  f.crop = opts.landContext?.current_crop || opts.decision?.land_context?.crop || undefined;
  f.stage = opts.landContext?.growth_stage || opts.decision?.land_context?.growth_stage || undefined;
  f.das = opts.landContext?.days_since_sowing ?? null;

  // 2026-12-25 — WARNING LINE. When the rule's waiting-period status is one the owner opened in system_config
  // (`phi_warning_gate`), the farmer is told that the label states no waiting period, and no day count is shown.
  const gate = readPhiWarningGate();
  if (f.kind !== 'DO_NOT' && f.rule_id && f.product && gate.warning && gate.statuses.length > 0 && opts.supabase) {
    try {
      const id = String(f.rule_id);
      const { data } = await opts.supabase.from('decision_rules').select('phi_status')
        .in('rule_id', Array.from(new Set([id, id.toUpperCase()]))).limit(1);
      const status = String((Array.isArray(data) ? data[0] : data)?.phi_status ?? '');
      if (status && gate.statuses.includes(status)) {
        f.safety = [gate.warning, ...f.safety.filter((s2) => s2 !== f.phi_line)];
        console.log(`[PHI_WARNING_LINE] trace=${opts.traceId ?? 'n/a'} rule_id=${id} phi_status=${status} added=true`);
      }
    } catch (e) {
      console.warn(`[PHI_WARNING_LINE] trace=${opts.traceId ?? 'n/a'} lookup_failed err=${(e as Error).message}`);
    }
  }

  // 2026-12-26 — EVIDENCE LEVEL. Likely-only evidence: the farmer still gets the answer, but it says so, lists what
  // to check, and a chemical product is not given with a dose until the problem is confirmed.
  let _productWithheld = false;
  // A rule's own cause and reason lines often name its product, so a held card names the cause from the cause table.
  const holdAll = async () => {
    _productWithheld = true;
    holdAdvice(f);
    f.reason_text = null; f.extras = []; f.options = [];
    f.cause = (await loadCauseName(opts.supabase, opts.evidence?.top_hypothesis_id, lang)) || null;
  };
  // 2026-12-27 — UNCLEAR CAUSE: the whole advice waits, whatever its kind: product, dose, fertiliser, organic option,
  // the notes of other rules and the science lines. Only the likely cause and the signs to check are shown.
  const _likely = opts.evidence?.level === 'LIKELY';
  if (_likely) {
    const cGate = parseEvidenceCautionGate(getConfigRaw<unknown>('evidence_caution_gate', null));
    f.kind = 'ADVICE';
    await holdAll();
    f.action_text = cGate.withheld_action || null;
    if (cGate.notice && f.cause) f.cause = `${cGate.notice} ${f.cause}`;
    if (cGate.watch_intro && opts.evidence?.top_hypothesis_id && opts.supabase) {
      try {
        const { data } = await opts.supabase.from('hypothesis_conditions').select('condition_key, is_quarantined')
          .eq('hypothesis_id', String(opts.evidence.top_hypothesis_id)).eq('condition_type', 'OBSERVATION');
        const given = new Set([...(opts.evidence.given_signs ?? []), ...(opts.evidence.denied_signs ?? [])].map((c) => String(c ?? '').trim().toLowerCase()));
        const codes = (Array.isArray(data) ? data : []).filter((r: any) => r?.is_quarantined !== true)
          .map((r: any) => String(r?.condition_key ?? '').trim().toLowerCase()).filter((c: string) => c && !given.has(c));
        const labels = (await loadSignLabels(opts.supabase, codes, lang)).slice(0, 3);
        if (labels.length > 0) f.checks = [`${cGate.watch_intro} ${labels.join('; ')}`, ...f.checks];
      } catch (e) {
        console.warn(`[EVIDENCE_LEVEL] trace=${opts.traceId ?? 'n/a'} signs_to_check lookup_failed err=${(e as Error).message}`);
      }
    }
    console.log(`[EVIDENCE_LEVEL] trace=${opts.traceId ?? 'n/a'} level=LIKELY rule_id=${f.rule_id ?? 'n/a'} product_withheld=${_productWithheld} notice=${!!cGate.notice}`);
  }

  // 2026-12-27 — SPRAY CHECKS (decision/spray-gate.ts). The cause is clear, but a pesticide is not shown as ready to
  // use while its threshold is not checked or a block rule applies. The same holds for the notes of other rules.
  if (!_likely && opts.supabase) {
    const isDoNot = f.kind === 'DO_NOT';
    const sGate = readSprayGate();
    if (sGate.enabled) {
      const rows = await loadRuleGateRows(opts.supabase, [
        f.rule_id, ...f.extras.map((e) => e.rule_id), ...(opts.decision?.matched_responses ?? []).map((r: any) => r?.rule_id)],
        opts.decision?.primary_decision?.land_region ?? opts.landContext?.region_code ?? null);
      const row = (id: unknown) => rows.get(String(id ?? '').toUpperCase()) ?? null;
      const blockRule = (opts.decision?.matched_responses ?? []).find((r: any) =>
        /BLOCK/.test(String(r?.action_type ?? '').toUpperCase()) && String(r?.rule_id ?? '') !== String(f.rule_id ?? ''));
      const own = row(f.rule_id);
      // the row could not be read: the product is held, because nothing says its checks are done
      const held = isDoNot ? null : f.product && !own ? 'THRESHOLD_NOT_CHECKED' : sprayHoldReason(own, sGate, { blockRuleMatched: !!blockRule });
      // 2026-12-28 — the farmer's answer to the count question for this rule (decision/threshold-question.ts)
      const count = opts.decision?.primary_decision?.count_answer ?? null;
      const reason = held === 'THRESHOLD_NOT_CHECKED' && count === 'REACHED' ? null : held;
      if (held && !reason) console.log(`[SPRAY_RELEASED] trace=${opts.traceId ?? 'n/a'} rule_id=${f.rule_id ?? 'n/a'} count=reached`);
      // a note of another rule is shown only when that rule's own checks pass; beside a "do not" advice no pesticide note is shown
      f.extras = f.extras.filter((e) => !e.rule_id || (row(e.rule_id) !== null && sprayHoldReason(row(e.rule_id), sGate, { blockRuleMatched: isDoNot }) === null));
      if (reason) {
        // what the farmer can do now without a pesticide: the notes that passed their own checks and the other rules of this
        // turn that name no product
        const heldIds = new Set<string>((opts.decision?.held_note_rule_ids ?? []).map((x: unknown) => String(x)));
        const others = (opts.decision?.matched_responses ?? []).filter((r: any) => {
          const id = String(r?.rule_id ?? '');
          return id && id !== String(f.rule_id ?? '') && !heldIds.has(id) && !f.extras.some((e) => e.rule_id === id) && String(r?.action_text ?? '').trim() &&
            !/BLOCK|AVOID/.test(String(r?.action_type ?? '').toUpperCase()) && row(id) !== null && !isChemicalRow(row(id), sGate) &&
            !isDiagnosisRule({ rule_id: id, category: r.category ?? r.rule_category });
        }).map((r: any) => ({ title: String(r.cause ?? ''), text: String(r.action_text), rule_id: String(r.rule_id) }));
        const careNotes = reason === 'THRESHOLD_NOT_CHECKED'
          ? [...f.extras, ...others].filter((e) => !hasFormulation(e.text) && !(count === 'BELOW' && hasDoseWords(e.text))).slice(0, 3) : [];
        await holdAll();
        f.extras = careNotes;
        const limit = thresholdInLanguage(own, lang);
        const raw = blockRule ? String(blockRule.action_text ?? '').trim() : '';
        // some "do not spray" rows also carry a product and a dose in the same text; that text is not shown
        const blockText = hasDoseWords(raw) ? '' : raw;
        const line = own?.etl_applicable === true || !own || !blockText
          ? readConfigText(limit && count === 'BELOW' ? 'threshold_below_text' : limit ? 'spray_threshold_text' : 'spray_threshold_unknown_text', lang, opts.traceId) : null;
        f.action_text = [line?.text.split('{threshold}').join(limit), blockText].filter(Boolean).join('\n')
          // the texts are not in the database yet: the "do not spray yet" line of the evidence gate is used
          || parseEvidenceCautionGate(getConfigRaw<unknown>('evidence_caution_gate', null)).withheld_action || null;
        console.log(`[SPRAY_HELD] trace=${opts.traceId ?? 'n/a'} rule_id=${f.rule_id ?? 'n/a'} reason=${reason} threshold=${limit || 'none stored'} block_rule=${blockRule?.rule_id ?? 'none'}`);
      }
    }
  }

  // 2026-12-28 — THE CARD NEVER ENDS IN "WAIT" ONLY. Advice is held and no rule gives a step without a product.
  if (_productWithheld && f.extras.length === 0 && opts.supabase && opts.evidence?.top_hypothesis_id) {
    const causeId = String(opts.evidence.top_hypothesis_id);
    const { data: c } = await opts.supabase.from('hypothesis_master').select('crop_code').eq('hypothesis_id', causeId).maybeSingle();
    const mode: ExpertMode = _likely ? 'likely_cause' : 'pest_wait';
    const help = await expertAnswer({ supabase: opts.supabase, mode, question: '', cropCode: String((c as any)?.crop_code ?? ''), growthStage: f.stage ?? null,
      das: f.das ?? null, regionCode: opts.landContext?.region_code ?? null, causeId, traceId: opts.traceId ?? 'n/a' });
    if (help) f.extras = [{ title: '', text: help.text }];
  }

  const frame = toFactFrame(f);
  frame.area_acres = Number.isFinite(Number(opts.landContext?.area_acres)) ? Number(opts.landContext.area_acres) : null;
  const base = factsOnlyCard(f);

  const explained = opts.llm
    ? await explainDecision({ frame, lang, llm: opts.llm, factsOnlyCard: base, traceId: opts.traceId })
    : { ...base, explained_by: 'FACTS_ONLY' as const, verification: { numbers_ok: true, script_ok: true, critic_flags: [], attempts: 0 } };

  dropRepeatedLines(explained);
  return {
    version: 1, language: lang, kind: f.kind,
    greeting: explained.greeting || base.greeting || (opts.greetingFallback ?? ''),
    crop: f.crop ?? null, stage: f.stage ?? null, das: f.das ?? null,
    what_happened: explained.what_happened, why: explained.why, how_to_fix: explained.how_to_fix,
    how_lines: explained.how_lines, extras: (explained.extras ?? []).map((e: any) => ({ title: e.title, text: e.text })),
    options: f.options, economics: f.economics ?? null, provenance: f.provenance,
    products: _productWithheld ? [] : (opts.products ?? []),
    source: { rule_id: f.rule_id, explained_by: explained.explained_by, verification: explained.verification,
      evidence_level: opts.evidence?.level ?? null, product_withheld: _productWithheld },
  };
}
