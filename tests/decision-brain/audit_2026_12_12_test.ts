// deno test --allow-read --allow-env --allow-net --no-lock --node-modules-dir=none --no-check audit_2026_12_12_test.ts
//
// 2026-12-13 — regression cases from the forensic audit of the three brinjal turns of 2026-12-12 (land Shinghan Mal,
// brinjal transplanted 2026-12-02, 35 days after sowing, 10 days after transplanting; resolver confidence 0.5,
// reference_system DAT). Rule, hypothesis and link rows come from fixture_confirmed_hypothesis.json (copied from the
// live tables); the two brinjal weed rules are set to their live values after migration 20261212194450:
//   BRINJAL_WEED_INTERCROP_001 stage_applicable {transplanting}; BRINJAL_WEED_MANUAL_001 crop-age window removed.
// The Marathi card text in R2 is the stored advisor card of the 19:28 UTC reply.
import { assertEquals, assert } from './assert.ts';
import { makeMockSupabase } from './mock_supabase.ts';

const BASE = Deno.env.get('BRAIN_SRC') ?? '../../supabase/functions/ai-agriculture-chat';
const RAW = JSON.parse(await Deno.readTextFile(new URL('./fixture_confirmed_hypothesis.json', import.meta.url)));
const FIX = structuredClone(RAW);
for (const r of FIX.decision_rules) {
  if (r.rule_id === 'BRINJAL_WEED_INTERCROP_001') r.stage_applicable = ['transplanting'];
  if (r.rule_id === 'BRINJAL_WEED_MANUAL_001') { r.crop_age_days_min = null; r.crop_age_days_max = null; }
}

const repo = await import(`${BASE}/data/rule-repository.ts`);
const skc = await import(`${BASE}/utils/stage-knowledge-cache.ts`);
const lre = await import(`${BASE}/agents/layered-rule-evaluator.ts`);
const { client } = makeMockSupabase(FIX);
await repo.getRuleSnapshot(client);
await skc.loadStageKnowledge(client);
(globalThis as any).__stageKnowledgeCacheRef = skc;
const RULES = await lre.getAllRulesWithBundled('brinjal');
const EDGE = FIX.hypothesis_rule_mapping.map((m: any) => m.rule_id);

// The live land on 12 Dec: 35 days after sowing, 10 days after transplanting, stage resolved on the DAT clock.
function state(over: Record<string, unknown> = {}) {
  return {
    crop_type: 'BRINJAL', crop_stage: 'vegetative',
    days_since_sowing: 35, days_after_transplant: 10, day_reference_system: 'DAT',
    visual_symptoms: ['GRASS_WEEDS_PRESENT', 'WEED_DENSITY'],
    confirmed_observations: ['GRASS_WEEDS_PRESENT', 'WEED_DENSITY'],
    known_observations: ['GRASS_WEEDS_PRESENT', 'WEED_DENSITY'],
    winning_hypothesis_id: 'HYP_BRINJAL_WEED_COMPETITION_001',
    winning_hypothesis_rule_ids: EDGE,
    winning_hypothesis_confirmed: true,
    stage_is_authoritative: true,
    ...over,
  } as any;
}
const matchedIds = (r: any) => (r.matched_responses ?? []).map((m: any) => m.rule_id).sort();

Deno.test('R1 weed winner: transplanted brinjal, 10 days after transplanting, grass weeds + dense → manual weeding is primary', () => {
  const r = lre.evaluateRulesLayered(RULES, state());
  assertEquals(r.primary_decision?.rule_id, 'BRINJAL_WEED_MANUAL_001');
  assert(!matchedIds(r).includes('BRINJAL_WEED_INTERCROP_001'), 'the planting-time intercrop rule must not answer a standing crop');
});

Deno.test('R6a age clock: a land resolved on DAT reads rule windows on days after transplanting', () => {
  assertEquals(lre.ruleAgeClock(state()), 'DAT');
  assertEquals(lre.ruleAgeDays(state()), 10);
});

Deno.test('R6b age clock: no reference system, or no transplant count → days after sowing as before', () => {
  assertEquals(lre.ruleAgeDays(state({ day_reference_system: null })), 35);
  assertEquals(lre.ruleAgeDays(state({ days_after_transplant: null })), 35);
  assertEquals(lre.ruleAgeDays(state({ day_reference_system: 'DAS' })), 35);
});

// R6c (a confirmed rule with window 35-80 at 35 DAS / 10 DAT) is in audit_2026_12_12_age_clock_test.ts: it needs its own
// rule snapshot, because a converted rule keeps its window inside its own condition function.

// ── R2: card text is said once ─────────────────────────────────────────────────────────────────────────
const { buildAdvisorCard, dropRepeatedLines } = await import(`${BASE}/agents/advisor-card.ts`);

Deno.test('R2a the stored 19:28 card: how_lines already inside how_to_fix are dropped, the notes stay', () => {
  const c = {
    what_happened: 'कोथिंबीर किंवा झेंडूचे आंतरपीक घेतल्यामुळे गवत ३० ते ४० टक्के कमी होते आणि शेंडा व फळ पोखरणारी अळी सुद्धा नियंत्रित होते.',
    why: 'या आंतरपिकांमुळे शेतातील गवताचा ताण ३० ते ४० टक्क्यांपर्यंत कमी होतो असा अभ्यास आहे.',
    how_to_fix: 'लागवड करताना वांग्याच्या प्रत्येक २ ओळींच्या मध्ये कोथिंबीरची १ ओळ पेरा. तसेच शेताच्या कडेवर झेंडूची लागवड करा.',
    how_lines: ['लागवड करताना वांग्याच्या प्रत्येक २ ओळींच्या मध्ये कोथिंबीरची १ ओळ पेरा.', 'शेताच्या कडेवर झेंडूची लागवड करा.'],
    extras: [
      { title: 'सेंद्रिय शेती', text: 'हे आंतरपीक सेंद्रिय पद्धतीनुसार योग्य आहे.' },
      { title: 'खुरपणी', text: 'लागवडीनंतर २५ ते ३० दिवसांनी आणि ५० ते ६० दिवसांनी हाताने खुरपणी करा. दुसऱ्या खुरपणीच्या वेळी मातीची भर द्या.' },
    ],
  };
  dropRepeatedLines(c);
  assertEquals(c.how_lines, []);
  assertEquals(c.extras.length, 2);
  assert(c.what_happened && c.why && c.how_to_fix, 'distinct lines are kept word for word');
  const all = [c.what_happened, c.why, c.how_to_fix, ...c.how_lines, ...c.extras.map((e) => e.text)];
  assertEquals(new Set(all).size, all.length);
});

Deno.test('R2b a line that adds a new fact (dose, safety) is kept', () => {
  const c = { what_happened: 'Weeds are thick.', why: '', how_to_fix: 'Hand-hoe between rows.',
    how_lines: ['Hand-hoe between rows.', 'Earth up at the second weeding.'], extras: [] as Array<{ title: string; text: string }> };
  dropRepeatedLines(c);
  assertEquals(c.how_lines, ['Earth up at the second weeding.']);
});

Deno.test('R2c facts-only card with no cause: the action is shown once, no product, urgency or time window invented', async () => {
  const text = 'Hand-hoe between plant rows at 25-30 DAT; second weeding at 50-60 DAT.';
  const card = await buildAdvisorCard({ lang: 'en', supabase: null, decision: {
    primary_decision: { action_type: 'RECOMMEND', rule_id: 'BRINJAL_WEED_MANUAL_001', urgency: null,
      timing: { recommended_start: null, recommended_end: null },
      application_details: { rule_id: 'BRINJAL_WEED_MANUAL_001', product_name: null, active_ingredient: null, action_text: text } } } });
  assert(card, 'card built');
  const lines = [card.what_happened, card.why, card.how_to_fix, ...card.how_lines].filter((x: string) => x);
  assertEquals(lines.filter((l: string) => l === text).length, 1);
  assertEquals(card.how_lines.length, 0);
});

// ── R5: the estimated stage is a soft gate on the option-selected path ─────────────────────────────────
const ohr = await import(`${BASE}/decision/observation-hypothesis-resolver.ts`);
async function gateLine(conf: number | undefined, trace: string): Promise<string> {
  const lines: string[] = []; const orig = console.log;
  console.log = (...a: unknown[]) => { const s = a.map(String).join(' '); if (s.includes('[BIO_STAGE_AUTHORITY]')) lines.push(s); };
  try {
    await ohr.resolveHypothesesFromObservations({
      supabase: makeMockSupabase(FIX).client, observations: ['grass_weeds_present', 'weed_density'],
      crop_context: { crop_code: 'brinjal', crop_group: 'brinjal', growth_stage: 'vegetative', das: 35 },
      ...(conf === undefined ? {} : { predicted_stage_confidence: conf }), trace_id: trace,
    });
  } finally { console.log = orig; }
  return lines.join('\n');
}

Deno.test('R5a stage confidence 0.5 against threshold 0.6 → hard_gate=false', async () => {
  const l = await gateLine(0.5, 'r5a');
  assert(l.includes('predicted_stage_confidence=0.50') && l.includes('hard_gate=false'), l);
});

Deno.test('R5b a caller that passes nothing keeps the old default (1.0, hard gate)', async () => {
  const l = await gateLine(undefined, 'r5b');
  assert(l.includes('predicted_stage_confidence=1.00') && l.includes('hard_gate=true'), l);
});

// ── 2026-12-13: the wheat turn of 2026-12-12 20:04 UTC (trace_mxkuf4cp_51e32w), stored advisor card ──────────────
Deno.test('R2d stored wheat card: the "how" lines already said in how_to_fix / why are dropped, new ones stay', () => {
  const c = {
    what_happened: 'पाणी साचल्यानंतर गव्हाच्या पिकासाठी पुनर्प्राप्तीची पद्धत वापरावी.',
    why: 'गहू फक्त 3-5 d पाणी साचणे सहन करतो.',
    how_to_fix: 'शेतातील साचलेले पाणी काढा. पानांवरील चिखल धुऊन काढा. पानांवर 1 pct युरिया + 0.5 pct K2SO4 + 0.5 pct ZnSO4 फवारणी करा. बुरशी आत शिरू नये म्हणून Carbendazim + Mancozeb 2 g/L वापरा. Pseudomonas 2.5 kg/acre प्रमाणात जमिनीत आळवणीने द्या.',
    how_lines: ['24 hr मध्ये पाणी निचरा होण्यासाठी चर काढा.', 'पानांवरील चिखल धुऊन काढा.',
      'पानांवर 1 pct युरिया + 0.5 pct K2SO4 + 0.5 pct ZnSO4 फवारणी करा.', 'बुरशी आत शिरू नये म्हणून Carbendazim + Mancozeb 2 g/L वापरा.',
      'Pseudomonas 2.5 kg/acre प्रमाणात जमिनीत आळवणीने द्या.', 'गहू फक्त 3-5 d पाणी साचणे सहन करतो.'],
    extras: [{ title: 'सेंद्रिय वापर', text: 'हीच पद्धत सेंद्रिय शेतीसाठी योग्य आहे.' }],
  };
  dropRepeatedLines(c);
  assertEquals(c.how_lines, ['24 hr मध्ये पाणी निचरा होण्यासाठी चर काढा.']);
  assertEquals(c.extras.length, 1);
});

Deno.test('W1 index.ts: no field water check on a card-answer turn (source guard)', async () => {
  const src = await Deno.readTextFile(new URL(`${BASE}/index.ts`, import.meta.url));
  assert(src.includes('if (_ws?.land_id && _ws?.intent_code && !_cardAnswerTurn) {'), 'water check must be skipped when clarification_answered');
  assert(src.includes('?.clarification_answered === true;'), 'skip signal is the session transition flag');
});

// ── 2026-12-13 second pass: the clarification builder hands the locked stage confidence to the graph ────────────────
const hcb = await import(`${BASE}/decision/hypothesis-clarification-builder.ts`);
async function builderGateLines(bio: any, trace: string): Promise<string> {
  const lines: string[] = []; const orig = console.log;
  console.log = (...a: unknown[]) => { const s = a.map(String).join(' '); if (s.includes('[BIO_STAGE_AUTHORITY]')) lines.push(s); };
  try {
    await hcb.buildHypothesisClarificationOptions({
      supabase: makeMockSupabase(FIX).client, intent_code: 'WEED_PROBLEM', crop_code: 'brinjal', crop_stage: 'vegetative', DAS: 35,
      language: 'mr', confirmed_observations: ['grass_weeds_present'], trace_id: trace, max: 5,
      ...(bio ? { biological_state: bio } : {}),
    });
  } finally { console.log = orig; }
  return lines.join('\n');
}
Deno.test('R5c clarification builder: biological_state confidence 0.5 → the graph runs with hard_gate=false', async () => {
  const l = await builderGateLines({ predicted_stage_confidence: 0.5, cultivation_method: 'transplanted' }, 'r5c');
  assert(l.length > 0, 'the builder must reach the graph evaluator');
  assert(l.split('\n').every((x) => x.includes('predicted_stage_confidence=0.50') && x.includes('hard_gate=false')), l);
});
Deno.test('R5d orchestrator: every clarification-builder call passes the locked biological state (source guard)', async () => {
  const src = await Deno.readTextFile(new URL(`${BASE}/agents/orchestrator.ts`, import.meta.url));
  const calls = src.split('buildHypothesisClarificationOptions({').slice(1).map((c) => c.slice(0, c.indexOf('});')));
  assertEquals(calls.length, 3);
  for (const c of calls) assert(/biological_state: \(landContext(ForOptionSelection)? as any\)\?\.biological_state \?\? null/.test(c), c.slice(0, 200));
});
