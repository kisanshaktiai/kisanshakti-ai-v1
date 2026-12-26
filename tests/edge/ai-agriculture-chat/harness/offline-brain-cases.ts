// CHANGE LOG (newest first)
// 2026-12-26 — New. Offline test run for the Decision Brain: every row of public.brain_test_cases is put through
//   the cause graph and the decision point exactly as a chat turn does, against the live tables, read-only.
//   It replaces testing by live chat: it writes nothing, calls no language model and creates no chat history.
//   A case gives the crop, stage, crop age, the land (for region, weather and soil), the signs the farmer
//   stated and denied, and what the brain must do (ALLOW a named cause, or ASK). Cases are data in the table;
//   no crop, sign or cause is named in this file.
//
//   Run from the repo root before a push:
//     SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
//       deno run --allow-env --allow-net tests/edge/ai-agriculture-chat/harness/offline-brain-cases.ts
//   Exit code 0 = every case passed; 1 = at least one failed.
//   This file is not imported by the edge function, so it is not part of the deployed bundle.

import { resolveHypothesesFromObservations } from '../../../../supabase/functions/ai-agriculture-chat/decision/observation-hypothesis-resolver.ts';
import { decideOutcome, describeDecision, loadDecisionPolicy } from '../../../../supabase/functions/ai-agriculture-chat/decision/decision-policy.ts';
import { preloadSystemConfig } from '../../../../supabase/functions/ai-agriculture-chat/utils/db-ssot/system-config-cache.ts';

export interface BrainTestCase {
  case_id: string;
  crop_code: string;
  growth_stage: string | null;
  das: number | null;
  stage_confidence: number | null;
  land_id: string | null;
  stated_signs: string[];
  denied_signs: string[];
  expect_outcome: 'ALLOW' | 'ASK';
  expect_top_cause: string | null;
  expect_absent_causes: string[];
  note: string | null;
}

export interface BrainCaseResult {
  case_id: string;
  passed: boolean;
  failures: string[];
  outcome: string;
  top_cause: string | null;
  surviving: string[];
  decision_line: string;
}

/** Runs the cases against the given database client. Pure with respect to the database: reads only. */
export async function runBrainCases(supabase: any, cases: readonly BrainTestCase[]): Promise<BrainCaseResult[]> {
  await preloadSystemConfig(supabase);
  const policy = loadDecisionPolicy();
  const out: BrainCaseResult[] = [];
  for (const c of cases) {
    const resolution = await resolveHypothesesFromObservations({
      supabase,
      observations: c.stated_signs ?? [],
      denied_observations: c.denied_signs ?? [],
      crop_context: { crop_code: c.crop_code, crop_group: c.crop_code, growth_stage: c.growth_stage, das: c.das },
      predicted_stage_confidence: typeof c.stage_confidence === 'number' ? c.stage_confidence : null,
      trace_id: `case_${c.case_id}`,
      ...(c.land_id ? { canonical_context: { land_id: c.land_id } } : {}),
    });
    const decision = decideOutcome(
      resolution.hypotheses.map((h) => ({
        hypothesis_id: h.hypothesis_id,
        confidence: Number(h.confidence_score) || 0,
        matched_signs: Array.isArray(h.matched_conditions) ? h.matched_conditions.length : 0,
        decisive_signs: Array.isArray((h as any).decisive_matches) ? (h as any).decisive_matches.length : 0,
      })),
      policy,
    );
    const surviving = resolution.hypotheses.map((h) => h.hypothesis_id);
    const failures: string[] = [];
    if (decision.outcome !== c.expect_outcome) failures.push(`outcome ${decision.outcome}, expected ${c.expect_outcome}`);
    if (c.expect_top_cause && String(decision.top_hypothesis_id ?? '').toLowerCase() !== c.expect_top_cause.toLowerCase()) {
      failures.push(`top cause ${decision.top_hypothesis_id ?? 'none'}, expected ${c.expect_top_cause}`);
    }
    const survivingLower = new Set(surviving.map((s) => s.toLowerCase()));
    for (const absent of c.expect_absent_causes ?? []) {
      if (survivingLower.has(String(absent).toLowerCase())) failures.push(`cause ${absent} survived, expected removed`);
    }
    out.push({
      case_id: c.case_id, passed: failures.length === 0, failures, outcome: decision.outcome,
      top_cause: decision.top_hypothesis_id, surviving, decision_line: describeDecision(decision, policy),
    });
  }
  return out;
}

if (import.meta.main) {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) {
    console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to run the offline brain cases.');
    Deno.exit(2);
  }
  const { createClient } = await import('npm:@supabase/supabase-js@2.57.2');
  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await supabase
    .from('brain_test_cases')
    .select('case_id, crop_code, growth_stage, das, stage_confidence, land_id, stated_signs, denied_signs, expect_outcome, expect_top_cause, expect_absent_causes, note')
    .eq('is_active', true)
    .order('case_id');
  if (error) { console.error(`brain_test_cases: ${error.message}`); Deno.exit(2); }
  // The brain's own log lines are not part of the report.
  const log = console.log; const warn = console.warn;
  console.log = () => {}; console.warn = () => {};
  const results = await runBrainCases(supabase, (data ?? []) as BrainTestCase[]);
  console.log = log; console.warn = warn;
  let failed = 0;
  for (const r of results) {
    if (!r.passed) failed++;
    console.log(`${r.passed ? 'PASS' : 'FAIL'}  ${r.case_id}  ${r.decision_line}  surviving=[${r.surviving.join(',')}]${r.passed ? '' : '  ← ' + r.failures.join('; ')}`);
  }
  console.log(`\n${results.length - failed} of ${results.length} cases passed.`);
  Deno.exit(failed ? 1 : 0);
}
