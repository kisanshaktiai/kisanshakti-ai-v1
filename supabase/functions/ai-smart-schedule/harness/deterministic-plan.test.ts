// 2026-12-24 — the plan is the same on every run and holds what the database classifies as scheduled.
// Replay of wheat (Maharashtra): manure / seed inoculation / foliar feed cards came and went with the
// planner model's answer; an unapproved rule and a duplicate of the fertilizer programme were planned.
import { applyScheduleHarness } from "./index.ts";
import { buildAgronomicEvidencePack, datedRuleNeedsApproval } from "./evidence-pack.ts";
import { buildCandidateGraph } from "./candidate-graph.ts";

const ok = (cond: unknown, msg: string) => { if (!cond) throw new Error(msg); };
const stage = (code: string, min: number, max: number) =>
  ({ id: `id-${code}`, stage_code: `X_${code.toUpperCase()}`, growth_stage: code, das_min: min, das_max: max, das_reference: "sowing" }) as any;
const stages = [stage("sowing", 0, 7), stage("cri", 18, 24), stage("tillering", 25, 44), stage("jointing", 45, 59)];
const rule = (id: string, extra: Record<string, unknown>) => ({
  rule_id: id, category: "nutrition", action_type: "recommend", trigger_class: "CONTEXT_SCHEDULE", stage_applicable: ["jointing"],
  action_text: "Do the stated work.", is_active: true, requires_field_action: true, expert_approved: false, ...extra,
});
const rules = [
  rule("FOLIAR_FEED", { action_text: "Spray the stated grade now, 55 days after sowing." }),
  rule("TOPDRESS_DOSE", { stage_applicable: ["cri"], is_programme_dose: true }),
  rule("WEED_APPROVED", { category: "weed", stage_applicable: ["tillering"], expert_approved: true }),
  rule("WEED_UNAPPROVED", { category: "weed", stage_applicable: ["tillering"] }),
  rule("DOSED_UNAPPROVED", { dosage_per_acre: "2 kg per acre" }),
  rule("WATCH_ONLY", { category: "pest", trigger_class: "OBSERVATION", action_type: "apply_treatment", condition_code: "seen" }),
];
function fakeDb(tables: Record<string, any[]>) {
  const chain = (rows: any[]): any => new Proxy({}, { get(_t, prop) { if (prop === "then") return (resolve: (v: unknown) => void) => resolve({ data: rows, error: null }); return () => chain(rows); } });
  return { from: (table: string) => chain(tables[table] ?? []) } as any;
}
const inputs = { cropCode: "anycrop", regionCode: "IN-XX", varietyName: null, varietyId: null, sowingDate: "2026-12-17", transplantDate: null, cultivationMethod: "direct_seeded", stageClockMethod: "direct_seeded", farmingPolicy: null } as any;
const baseline: any[] = [
  { task_name: "Sowing", task_type: "sowing", days_from_sowing: 0, stage_uuid: "id-sowing", stage_key: "X_SOWING", stage_order: 1, priority: "high", weather_dependent: false, rule_ids: [], source_refs: [{}], instructions: [], precautions: [] },
  { task_name: "Programme N", task_type: "nutrition", days_from_sowing: 21, stage_uuid: "id-cri", stage_key: "X_CRI", stage_order: 2, priority: "high", weather_dependent: false, rule_ids: [], source_refs: [{}], instructions: [], precautions: [], resources: { requirement_semantics: "BASELINE", dose_basis: "state_recommended_dose" } },
];
async function run() {
  const pack = await buildAgronomicEvidencePack(fakeDb({ decision_rules: rules }), inputs, stages, baseline);
  const graph = buildCandidateGraph(baseline, pack.candidates);
  return await applyScheduleHarness(baseline, { cropCode: "anycrop", cultivationMethod: "direct_seeded", cropCycle: "universal", gaps: [], graph, evidencePack: pack, contextSnapshot: null } as any);
}
const ruleIds = (tasks: any[]) => [...new Set(tasks.flatMap((t) => t.rule_ids ?? []))].sort();

Deno.test("plan holds every DB-scheduled practice even when the baseline has that task type", async () => {
  const out = await run();
  const ids = ruleIds(out.tasks);
  ok(ids.includes("FOLIAR_FEED"), `foliar feed missing: ${ids}`);
  ok(ids.includes("WEED_APPROVED"), `approved weed operation missing: ${ids}`);
  ok(out.tasks.some((t: any) => t.task_type === "weed_management"), "no weed_management card");
  ok(out.tasks.find((t: any) => (t.rule_ids ?? []).includes("FOLIAR_FEED"))?.days_from_sowing === 55, "foliar feed not on its stated day");
});
Deno.test("plan leaves out the programme's duplicate, unapproved dated rules and watch-only rules as cards", async () => {
  const out = await run();
  const cards = out.tasks.filter((t: any) => t.task_type !== "monitoring");
  const ids = ruleIds(cards);
  for (const id of ["TOPDRESS_DOSE", "WEED_UNAPPROVED", "DOSED_UNAPPROVED", "WATCH_ONLY"]) ok(!ids.includes(id), `${id} became a card`);
  ok(out.tasks.filter((t: any) => t.task_name === "Programme N").length === 1, "baseline programme card lost or doubled");
});
Deno.test("no model is involved and two runs are identical", async () => {
  const a = await run(); const b = await run();
  ok(a.result.trace.planner === "deterministic_db_plan", `planner ${a.result.trace.planner}`);
  const shape = (x: any) => JSON.stringify(x.tasks.map((t: any) => [t.task_type, t.days_from_sowing, t.rule_ids]));
  ok(shape(a) === shape(b), "two runs differ");
});
Deno.test("approval gate mirrors the baseline", () => {
  ok(datedRuleNeedsApproval({ trigger_class: "CONTEXT_SCHEDULE", category: "weed", expert_approved: false }), "unapproved protection");
  ok(datedRuleNeedsApproval({ trigger_class: "CONTEXT_SCHEDULE", category: "nutrition", chemical_class: "x", expert_approved: null }), "unapproved chemical class");
  ok(!datedRuleNeedsApproval({ trigger_class: "CONTEXT_SCHEDULE", category: "weed", expert_approved: true }), "approved protection");
  ok(!datedRuleNeedsApproval({ trigger_class: "CONTEXT_SCHEDULE", category: "irrigation", expert_approved: false }), "plain practice");
  ok(!datedRuleNeedsApproval({ trigger_class: "OBSERVATION", category: "pest", expert_approved: false }), "observation rule");
});
