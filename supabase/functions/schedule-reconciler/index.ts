// CHANGE LOG
// 2026-12-24 — v1.6.1 CROP IDENTITY BY CODE, NOT BY DISPLAY NAME. The SSOT gate compared the stage
//   master's crop_code ("jowar", "brinjal") with the schedule's display name only ("Jowar (Sorghum)",
//   "Brinjal (Eggplant)"), so every crop whose label is not its code failed closed as
//   PHENOLOGY_SSOT_CONFLICT on every run: 52 conflict rows in 30 days on two live schedules, zero
//   weather or field-state adaptation for them. 41 of the 115 crops in the register have such a
//   label. The schedule's crop is now resolved from crop_schedules.crop_id (crops.value, crops.label)
//   and the gate accepts any of the schedule's own names. A real mismatch (another crop's stage on
//   the land) still fails closed. No other behaviour changes.
// 2026-09-08 — v1.5.0 CLOSED LOOP. (1) Field-condition mutations now come from the DB's own
//   farm_decision rows (derive_farm_decisions over land_farm_state and decision_rules) via
//   decision-application.ts — the reconciler joins existing engines, it is not one. (2) Every
//   active schedule gets one schedule_monitoring row per run (live or dry): the crop-state
//   snapshot observed, the decisions evaluated (ids, keys, rules), the outcome per task, what
//   changed and why, and the versions of generator / reconciler / decision engine / rule set.
//   (3) schedule_tasks.decision_state carries the farm_decision status vocabulary, separate from
//   task_date. (4) farm_decision.schedule_id/task_id are written when a decision is applied.
// 2026-09-06 — v1.4.1 DRY RUN + IDEMPOTENCY CERTIFICATION. Body { dryRun: true } computes every
//   stage-drift shift and field-condition mutation and returns them without writing a task, an
//   adjustment or a log row. Two consecutive real runs on the same field state now produce zero
//   new adjustments (stamps in weather-adaptation v1.1.0; stage drift was already recomputed
//   from original_date). The certification recipe is in the README of this patch.
// 2026-09-05 — v1.4.0 FIELD-CONDITION LAYER RUNS FOR EVERY ACTIVE SCHEDULE.
//   (1) The weather/NDVI adaptation (weather-adaptation.ts) now runs BEFORE the phenology and
//       provisional-stage gates. Those gates protect stage-drift shifts, which need biological
//       evidence; a wet field or an unusable spray window needs none. Live audit 2026-09-05:
//       11 of 12 active schedules were skipped entirely (provisional/unresolved) and so never
//       received a rain-based irrigation deferral. The SSOT conflict gate still fails closed for
//       everything (a schedule whose crop identity is broken gets zero mutations of any kind).
//   (2) New mutations: ADVANCE (dry field earlier than planned), application-window DEFER for
//       spray/spread tasks, FLAG/UNFLAG of the scouting task under disease/stress/NDVI risk.
//       All verdicts come from land_weather_state / land_farm_state; no thresholds live here.
//   (3) Every invocation writes an edge_invocation_logs row (previously the only trace of a run
//       was whatever it changed, so "ran and found nothing" and "failed" were indistinguishable).
// 2026-08-29 — v1.3.0 WEATHER ADAPTATION: the baseline now emits ONE recurring irrigation
//   task per stage window (generator v1.5.0) instead of a dated clone per interval. This
//   function is the layer that turns that cadence into real events: when today's
//   land_weather_state says irrigation is not needed (rain covered the deficit), a task due
//   today/tomorrow is deferred by its own DB-declared interval and logged as a DEFER
//   adjustment with the water-balance evidence. Tasks with no declared cadence are never
//   moved — no guessed intervals.
// 2026-08-30 — v1.2.1 (crop biological stage engine audit, P0-RC6):
//   (1) SOURCE GATE — the resolver's stage is only allowed to move tasks when it rests on
//       evidence: sources das_provisional / das_ledger_provisional /
//       gate_constrained_calendar (calendar-only, incl. 'autonomous_init' ledger rows) are
//       skipped as provisional_stage_source. Unknown biology never moves a schedule.
//   (2) ANCHOR-CORRECT DAY — for transplant-anchored stages (crop_stage_master.das_reference
//       = 'transplanting') drift is measured on current_dat, not current_das.
//   (3) SOWING FLOOR — a shifted date can never land before crop_schedules.sowing_date
//       (live defect: a germination task was moved to 22-May for a crop sown 08-Jun).
//   Semantics now match the DB-side reconcile_schedule_for_land@1.2.1 exactly, so the
//   nightly sweep and the synchronous ledger-trigger path can never disagree.
//   NOTE: this function was NOT deployed on 2026-08-30 (cron POST → 404); deploy it.
// 2026-08-28 — v1.2.0 (forensic implementation prompt P0-1/P0-2/P1-13/P1-14):
//   SSOT GATES — before any task of a schedule may move, the reconciler verifies:
//     (1) CROP IDENTITY: lands.current_crop_id (FK → crops), when set, must resolve to the
//         schedule's crop; (2) PHENOLOGY: the resolver's stage row must belong to the
//         schedule's crop and be cultivation_method/crop_cycle-compatible ('any'/'universal'
//         tolerated); (3) LAND STAGE: a lands.stage_uuid pointing at ANOTHER crop's stage is
//         a stale-state breach. Any conflict FAILS CLOSED for that schedule — zero task
//         mutations — recorded as a schedule_adjustments row (change_type=CONFLICT, task_id
//         NULL; column verified nullable, change_type unconstrained) plus a machine-readable
//         results entry. Within-crop stage lag between land state and resolver is NOT a
//         conflict: that lag is precisely the drift this engine reconciles (resolver is the
//         stage SSOT). Verified live trigger: land 8897e53d (active Rice AND Sugarcane
//         schedules, current_crop_id=sugarcane, lands.stage_uuid=SUGARCANE_TILLERING,
//         resolver=RICE_HEADING) now fails closed instead of being shifted.
//   REPORTING — per schedule: tasks_examined/changed/skipped/failed (+failed task ids),
//         started/completed timestamps; top-level success is true ONLY when no conflict
//         occurred and no task update failed. A completed invocation no longer implies
//         successful reconciliation.
// 2026-08-28 — P0 (forensic audit of schedule 5673e87a): the 1.0.0 drift algorithm was
//   unsafe on three counts and is corrected here BEFORE its first mutation of a live
//   DB-SSOT schedule (all 113 tasks of 5673e87a were still pending/unadjusted at fix time):
//   (1) SEMANTICS — drift was observedDas - das_min, i.e. the crop's POSITION inside its
//       current stage window, so a perfectly on-schedule crop was shifted by up to the
//       stage's full width every night. Corrected: drift is 0 while observed DAS lies
//       inside the observed stage's [das_min-grace, das_max+grace] window; (das - das_min)
//       (negative = biology ahead) only when the stage arrived before its window opens;
//       (das - das_max) (positive = biology behind) only when the crop is still in the
//       stage past its window.
//   (2) COMPOUNDING — the shift was applied to the current task_date, so consecutive runs
//       stacked (-9, then -8 on top…). Corrected: every run recomputes from the immutable
//       baseline (original_date, set once from the first pre-shift date), making the
//       operation idempotent — same biology in, same dates out, regardless of run count.
//   (3) SCOPE — every pending STAGE task was shifted, including tasks of stages the crop
//       has already passed. Corrected: only tasks whose baseline days_from_sowing falls at
//       or after the observed stage's das_min are re-anchored.
// 2026-08-18 18:55 UTC — Phase B: accept { landId } so a stage-changing event can reconcile
//   just that land immediately (nightly cron still runs the full sweep).
// 2026-08-17 14:16 UTC — Phase 4: created the living-schedule reconciler. Re-anchors pending
//   tasks to the biological stage resolved from land state, logs every change with evidence.
//   No agronomic constants: all thresholds come from DB rows.


import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.57.2";
import { applyFieldDecisions, DECISION_APPLICATION_VERSION } from "./decision-application.ts";
import { authorizeReconciler, canPersistMonitoring } from "./internal-auth.ts";
import { thermalStageEvidence } from "./decision-contract.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-tenant-id, x-farmer-id",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ENGINE_VERSION = "schedule-reconciler@1.6.1";
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const iso = (d: Date) => d.toISOString().split("T")[0];

/**
 * Calendar drift of the crop's biology vs the stage master, in days.
 *  - inside [das_min - grace, das_max + grace]  →  0 (on schedule; position within a
 *    stage window is NOT drift)
 *  - below the window  →  das - das_min  (negative: stage arrived early, biology ahead)
 *  - above the window  →  das - das_max  (positive: still in the stage late, biology behind)
 * Null when any input is unknown — unknown biology never moves a schedule.
 */
export function computeStageDrift(
  observedDas: number | null,
  dasMin: number | null,
  dasMax: number | null,
  graceDays: number | null,
): number | null {
  if (observedDas == null || dasMin == null || dasMax == null) return null;
  const grace = graceDays ?? 0;
  if (observedDas >= dasMin - grace && observedDas <= dasMax + grace) return 0;
  return observedDas < dasMin ? observedDas - dasMin : observedDas - dasMax;
}

const norm = (s: unknown) => String(s ?? "").trim().toLowerCase();

/** Resolver sources that carry NO biological evidence (resolve_crop_phenology v9). */
export const PROVISIONAL_SOURCES = new Set(["das_provisional", "das_ledger_provisional", "gate_constrained_calendar"]);

export interface SsotContext {
  scheduleCropNames: string[];
  scheduleMethod: string | null;
  scheduleCycle: string | null;
  landCropName: string | null;
  resolvedStageCrop: string | null;
  resolvedStageMethod: string | null;
  resolvedStageCycle: string | null;
  landStageCrop: string | null;
}

/** Every name the schedule's crop goes by: its saved display name, and the register's code and label. */
export function scheduleCropNamesOf(cropName: unknown, cropRow: { label?: unknown; value?: unknown } | null): string[] {
  return [...new Set([cropName, cropRow?.value, cropRow?.label].map((x) => String(x ?? "").trim()).filter(Boolean))];
}

/** Pure SSOT gate: machine-readable conflict code, or null when coherent. Never resolves
 *  a conflict itself — fail closed only; the caller must repair identity first. */
export function assessSsotConflict(ctx: SsotContext): string | null {
  const names = new Set(ctx.scheduleCropNames.map(norm).filter(Boolean));
  if (ctx.landCropName && !names.has(norm(ctx.landCropName))) return "CROP_IDENTITY_CONFLICT";
  if (ctx.resolvedStageCrop && !names.has(norm(ctx.resolvedStageCrop))) return "PHENOLOGY_SSOT_CONFLICT";
  if (
    ctx.resolvedStageMethod && ctx.scheduleMethod &&
    norm(ctx.resolvedStageMethod) !== "any" &&
    norm(ctx.resolvedStageMethod) !== norm(ctx.scheduleMethod)
  ) return "PHENOLOGY_SSOT_CONFLICT";
  if (
    ctx.resolvedStageCycle && ctx.scheduleCycle &&
    norm(ctx.resolvedStageCycle) !== "universal" &&
    norm(ctx.scheduleCycle) !== "universal" &&
    norm(ctx.resolvedStageCycle) !== norm(ctx.scheduleCycle)
  ) return "PHENOLOGY_SSOT_CONFLICT";
  if (ctx.landStageCrop && !names.has(norm(ctx.landStageCrop))) return "PHENOLOGY_SSOT_CONFLICT";
  return null;
}

const numOrNull = (v: unknown) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));

/** One crop-state ledger row per schedule per run. Dry runs are recorded too (run_mode=dry_run) — a trace, not a mutation. */
async function writeMonitoring(supabase: SupabaseClient<any, "public">, dryRun: boolean, row: Record<string, unknown>) {
  if (!canPersistMonitoring(dryRun)) return;
  const { error } = await supabase.from("schedule_monitoring").insert(row);
  if (error) console.warn("[schedule-reconciler] schedule_monitoring insert failed:", error.message);
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);

  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") || "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
  );

  const invokedAt = Date.now();
  try {
    // Check credentials before any schedule, farmer or field-state lookup.
    // Legacy cron sends the Vault-backed secret in Authorization: Bearer.
    // Never trust apikey, anon JWT or caller-supplied farmer/tenant headers.
    const authorized = await authorizeReconciler(req,serviceRoleKey,async ()=>{
      const { data: secret,error }=await supabase.rpc("get_sweep_key",{p_name:"schedule_reconciler_key"});
      return !error && typeof secret==="string" ? secret : null;
    });
    if (!authorized) return json({ success:false,error:"Internal schedule service authentication required" },401);
    const body = await req.json().catch(() => ({}));
    const scheduleIdFilter: string | null = body?.scheduleId ?? null;
    const landIdFilter: string | null = body?.landId ?? body?.land_id ?? null;
    const dryRun: boolean = body?.dryRun === true || body?.dry_run === true;
    // Rule-set stamp for the ledger: the latest change to decision_rules (the governed source).
    const { data: rsRow } = await supabase.from("decision_rules").select("updated_at").order("updated_at", { ascending: false }).limit(1).maybeSingle();
    const ruleSetStamp = rsRow?.updated_at ? `decision_rules@${String(rsRow.updated_at)}` : null;

    let q = supabase
      .from("crop_schedules")
      .select("id, land_id, farmer_id, tenant_id, crop_name, crop_id, sowing_date, transplant_date, cultivation_method, crop_cycle, variety_id, generation_params")
      .eq("is_active", true)
      .eq("status", "active")
      .limit(500);
    if (scheduleIdFilter) q = q.eq("id", scheduleIdFilter);
    if (landIdFilter) q = q.eq("land_id", landIdFilter);
    const { data: schedules, error } = await q;
    if (error) throw error;

    const results: Array<Record<string, unknown>> = [];

    let anyConflict = false;
    let anyFailure = false;

    for (const sched of schedules || []) {
      const startedAt = new Date().toISOString();
      const adjustments: Array<Record<string, unknown>> = [];
      let examined = 0, changed = 0, skipped = 0, floorSkipped = 0;
      let weather: Awaited<ReturnType<typeof applyFieldDecisions>> | null = null;
      const ruleSetVersion = ruleSetStamp;
      const generatorVersion = String((sched.generation_params as Record<string, unknown> | null)?.generator_version ?? "");
      const todayIso = iso(new Date());

      const failedTaskIds: string[] = [];

      // 0. SSOT context: land identity + stored biological stage
      const { data: land } = await supabase
        .from("lands")
        .select("id, current_crop_id, stage_uuid")
        .eq("id", sched.land_id)
        .maybeSingle();
      let landCropName: string | null = null;
      if (land?.current_crop_id) {
        const { data: cropRow } = await supabase
          .from("crops")
          .select("label, value")
          .eq("id", land.current_crop_id)
          .maybeSingle();
        landCropName = (cropRow?.label ?? cropRow?.value ?? null) as string | null;
      }
      // 2026-12-24: the schedule's own crop, by id — its code and its label (see change log).
      let scheduleCropRow: { label?: string | null; value?: string | null } | null = null;
      if (sched.crop_id) {
        const { data } = await supabase.from("crops").select("label, value").eq("id", sched.crop_id).maybeSingle();
        scheduleCropRow = data ?? null;
      }
      let landStageCrop: string | null = null;
      if (land?.stage_uuid) {
        const { data: landStage } = await supabase
          .from("crop_stage_master")
          .select("crop_code")
          .eq("id", land.stage_uuid)
          .maybeSingle();
        landStageCrop = (landStage?.crop_code ?? null) as string | null;
      }

      // 1. Biological stage truth for the land (DB resolver is the stage SSOT)
      const { data: phen } = await supabase.rpc("resolve_crop_phenology", { p_land_id: sched.land_id });
      const stage = Array.isArray(phen) ? phen[0] : phen;
      const phenologyResolved = !!stage?.stage_code;

      // 2. Stage window from the stage master (when the resolver produced a stage)
      const { data: stageRow } = phenologyResolved
        ? await supabase
          .from("crop_stage_master")
          .select("id, stage_code, growth_stage, crop_code, cultivation_method, crop_cycle, das_min, das_max, boundary_grace_days, das_reference, gdd_min, gdd_max")
          .eq("id", stage.stage_uuid)
          .maybeSingle()
        : { data: null };

      // 2b. SSOT gate — any conflict fails CLOSED for this whole schedule (zero mutations).
      const conflict = assessSsotConflict({
        scheduleCropNames: scheduleCropNamesOf(sched.crop_name, scheduleCropRow),
        scheduleMethod: sched.cultivation_method ?? null,
        scheduleCycle: sched.crop_cycle ?? null,
        landCropName,
        resolvedStageCrop: (stageRow?.crop_code ?? null) as string | null,
        resolvedStageMethod: (stageRow?.cultivation_method ?? null) as string | null,
        resolvedStageCycle: (stageRow?.crop_cycle ?? null) as string | null,
        landStageCrop,
      });
      if (conflict) {
        anyConflict = true;
        if (!dryRun) await supabase.from("schedule_adjustments").insert({
          schedule_id: sched.id,
          task_id: null,
          change_type: "CONFLICT",
          reason: conflict,
          evidence: {
            land_id: sched.land_id,
            schedule_crop: sched.crop_name,
            land_crop: landCropName,
            land_stage_crop: landStageCrop,
            resolver_stage: stage?.stage_code ?? null,
            resolver_stage_crop: stageRow?.crop_code ?? null,
            resolver_confidence: stage?.confidence ?? null,
          },
          engine_version: ENGINE_VERSION,
        });
        await writeMonitoring(supabase, dryRun, { schedule_id: sched.id, tenant_id: sched.tenant_id ?? null, farmer_id: sched.farmer_id ?? null, land_id: sched.land_id, check_date: todayIso, run_mode: dryRun ? "dry_run" : "live", engine: ENGINE_VERSION, decision: { conflict }, changes: [], decisions_evaluated: [], engine_versions: { generator: String((sched.generation_params as Record<string, unknown> | null)?.generator_version ?? "") || null, reconciler: ENGINE_VERSION, decision_application: DECISION_APPLICATION_VERSION, decision_engine: null, rule_set: ruleSetStamp }, skipped_reason: "ssot_conflict", alerts_generated: 0, refinements_applied: 0 });
        results.push({
          schedule_id: sched.id,
          success: false,
          conflict,
          tasks_examined: 0,
          tasks_changed: 0,
          started_at: startedAt,
          completed_at: new Date().toISOString(),
        });
        continue;
      }

      // 2c. v1.5.0 DECISION LAYER — the DB's farm_decision rows for this land, joined to the
      //     schedule's pending tasks; runs for every SSOT-coherent schedule (no phenology needed).
      try {
        weather = await applyFieldDecisions(supabase, {
          scheduleId: sched.id,
          landId: sched.land_id,
          sowingDate: sched.sowing_date ?? null,
          stageRow: stageRow ? { stage_code: stageRow.stage_code ?? null, das_max: stageRow.das_max ?? null } : null,
          todayIso,
          engineVersion: ENGINE_VERSION,
          dryRun,
        });
        adjustments.push(...weather.adjustments);
        failedTaskIds.push(...weather.failedTaskIds);
      } catch (wErr) {
        console.error("[schedule-reconciler] decision application failed (non-fatal):", wErr);
        weather = { applied: false, skipped: `decision_application_error:${(wErr as Error).message}`, adjustments: [], failedTaskIds: [], counters: { deferred: 0, advanced: 0, flagged: 0, unflagged: 0, linked: 0, stated: 0, rebound: 0 }, state_snapshot: null, decisions_evaluated: [], outcomes: [], decision_engine_version: null };
      }
      const monitor = (extra: Record<string, unknown>) => writeMonitoring(supabase, dryRun, {
        schedule_id: sched.id, tenant_id: sched.tenant_id ?? null, farmer_id: sched.farmer_id ?? null, land_id: sched.land_id, check_date: todayIso,
        run_mode: dryRun ? "dry_run" : "live", engine: ENGINE_VERSION,
        state_snapshot: weather?.state_snapshot ?? null,
        decisions_evaluated: weather?.decisions_evaluated ?? [],
        decision: { field: weather?.outcomes ?? [], ...extra },
        changes: adjustments.map((a) => ({ task_id: a.task_id, change_type: a.change_type, old_value: a.old_value, new_value: a.new_value, reason: a.reason })),
        engine_versions: { generator: generatorVersion || null, reconciler: ENGINE_VERSION, decision_application: DECISION_APPLICATION_VERSION, decision_engine: weather?.decision_engine_version ?? null, rule_set: ruleSetVersion },
        weather_conditions: (weather?.state_snapshot as Record<string, unknown> | null)?.water ?? null,
        ndvi_value: numOrNull(((weather?.state_snapshot as Record<string, unknown> | null)?.canopy as Record<string, unknown> | null)?.ndvi),
        pest_detected: (weather?.decisions_evaluated ?? []).some((d) => String(d.key ?? "").startsWith("scout:pest")),
        disease_detected: (weather?.decisions_evaluated ?? []).some((d) => String(d.key ?? "").startsWith("scout:disease")),
        alerts_generated: (weather?.decisions_evaluated ?? []).length,
        refinements_applied: adjustments.length,
        stage_code: weather?.state_snapshot ? String((weather.state_snapshot as Record<string, unknown>).stage_code ?? "") || null : null,
        stage_source: weather?.state_snapshot ? String((weather.state_snapshot as Record<string, unknown>).stage_source ?? "") || null : null,
        skipped_reason: weather?.skipped ?? null,
      });
      const weatherSummary = weather
        ? { weather_applied: weather.applied, weather_skipped: weather.skipped ?? null, ...weather.counters, ...(dryRun ? { planned_field_adjustments: weather.adjustments.map((a) => ({ task_id: a.task_id, change_type: a.change_type, old_value: a.old_value, new_value: a.new_value, reason: a.reason })) } : {}) }
        : {};

      // Stage-drift layer needs a resolved, evidence-backed stage.
      if (!phenologyResolved) {
        if (adjustments.length && !dryRun) await supabase.from("schedule_adjustments").insert(adjustments);
        await monitor({ stage_drift: { skipped: "phenology_unresolved" } });
        if (failedTaskIds.length) anyFailure = true;
        results.push({ schedule_id: sched.id, success: failedTaskIds.length === 0, skipped: "phenology_unresolved", tasks_examined: 0, tasks_changed: 0, ...weatherSummary, tasks_failed: failedTaskIds.length, started_at: startedAt, completed_at: new Date().toISOString() });
        continue;
      }

      // v1.2.1 SOURCE GATE — calendar-only stages carry no biological evidence and must not
      // move a farmer's tasks (the DB resolver labels them provisional).
      if (PROVISIONAL_SOURCES.has(String(stage.source ?? ""))) {
        if (adjustments.length && !dryRun) await supabase.from("schedule_adjustments").insert(adjustments);
        const thermal = thermalStageEvidence(stage.current_gdd, stageRow?.gdd_min, stageRow?.gdd_max);
        await monitor({ stage_drift: { skipped: "provisional_stage_source", stage: stage.stage_code, stage_source: stage.source ?? null, thermal_evidence: thermal, current_gdd: stage.current_gdd ?? null, stage_gdd_window: [stageRow?.gdd_min ?? null, stageRow?.gdd_max ?? null] } });
        if (failedTaskIds.length) anyFailure = true;
        results.push({
          schedule_id: sched.id,
          success: failedTaskIds.length === 0,
          skipped: "provisional_stage_source",
          stage: stage.stage_code,
          stage_source: stage.source ?? null,
          thermal_evidence: thermal,
          tasks_examined: 0,
          tasks_changed: 0,
          ...weatherSummary,
          tasks_failed: failedTaskIds.length,
          started_at: startedAt,
          completed_at: new Date().toISOString(),
        });
        continue;
      }

      // v1.2.1 ANCHOR-CORRECT DAY — DAT for transplant-anchored stage windows.
      const observedDas: number | null =
        String(stageRow?.das_reference ?? "sowing").toLowerCase() === "transplanting"
          ? (stage.current_dat ?? null)
          : (stage.current_das ?? null);

      // 3. Drift = how far biology is from the calendar assumption. Position within the
      //    observed stage's window is NOT drift (see computeStageDrift).
      const drift = computeStageDrift(
        observedDas,
        stageRow?.das_min ?? null,
        stageRow?.das_max ?? null,
        stageRow?.boundary_grace_days ?? null,
      );

      if (drift == null || drift === 0) {
        if (adjustments.length && !dryRun) await supabase.from("schedule_adjustments").insert(adjustments);
        await monitor({ stage_drift: { stage: stage.stage_code, stage_source: stage.source ?? null, drift_days: drift ?? null, tasks_examined: 0, tasks_changed: 0 } });
        if (failedTaskIds.length) anyFailure = true;
        results.push({
          schedule_id: sched.id,
          success: failedTaskIds.length === 0,
          stage: stage.stage_code,
          drift_days: drift,
          tasks_examined: 0,
          tasks_changed: 0,
          ...weatherSummary,
          tasks_failed: failedTaskIds.length,
          started_at: startedAt,
          completed_at: new Date().toISOString(),
        });
        continue;
      }


      const { data: tasks } = await supabase
        .from("schedule_tasks")
        .select("id, task_name, task_date, projected_date, days_from_sowing, anchor_type, anchor_stage, status, is_pinned, original_date, decision_state, adjustment_reason")
        .eq("schedule_id", sched.id)
        .eq("status", "pending");

      // Weather/soil decisions win over a generic biological-date shift.
      // A stage-drift update must not undo an application safety deferral.
      const fieldUpdated = new Set(adjustments.filter(a => ["DEFER","ADVANCE","FLAG"].includes(String(a.change_type))).map(a => String(a.task_id)));
      for (const task of tasks || []) {
        examined += 1;
        if (fieldUpdated.has(String(task.id)) ||
            (task.decision_state === "BLOCKED" && String(task.adjustment_reason ?? "").startsWith("decision_"))) { skipped += 1; continue; }
        if (task.is_pinned) { skipped += 1; continue; } // farmer-pinned dates are never moved
        if (task.anchor_type !== "STAGE" || !task.anchor_stage) { skipped += 1; continue; } // DAS-anchored tasks are never stage-shifted
        // Only re-anchor from the observed biological stage onward: tasks whose baseline
        // clock precedes the observed stage belong to stages the crop has already passed.
        if (
          stageRow?.das_min != null &&
          task.days_from_sowing != null &&
          task.days_from_sowing < stageRow.das_min
        ) { skipped += 1; continue; }

        // Idempotent recomputation: always shift from the immutable baseline date, never
        // from an already-shifted task_date. original_date is written exactly once.
        const baselineDate = (task.original_date as string | null) ?? (task.task_date as string);
        const oldDate = task.task_date as string;
        const shifted = new Date(new Date(baselineDate).getTime() + drift * 86400000);
        const newDate = iso(shifted);
        if (newDate === oldDate) { skipped += 1; continue; }
        // v1.2.1 SOWING FLOOR — never schedule a task before the crop existed.
        if (sched.sowing_date && newDate < String(sched.sowing_date)) { skipped += 1; floorSkipped += 1; continue; }

        const { error: updErr } = dryRun ? { error: null } : await supabase
          .from("schedule_tasks")
          .update({
            task_date: newDate,
            projected_date: newDate,
            original_date: task.original_date ?? oldDate,
            auto_rescheduled: true,
            adjustment_reason: `stage_drift:${drift}d`,
            updated_at: new Date().toISOString(),
          })
          .eq("id", task.id);
        if (updErr) {
          failedTaskIds.push(task.id as string);
          continue; // recorded, never silently swallowed: surfaced in counters + success flag
        }
        changed += 1;

        adjustments.push({
          schedule_id: sched.id,
          task_id: task.id,
          change_type: "SHIFT",
          old_value: { task_date: oldDate },
          new_value: { task_date: newDate },
          reason: `Biological stage ${stage.stage_code} observed at DAS ${observedDas}; stage window ${stageRow?.das_min}-${stageRow?.das_max}`,
          evidence: {
            stage_code: stage.stage_code,
            stage_source: stage.source,
            confidence: stage.confidence,
            evidence_sources: stage.evidence_sources,
            drift_days: drift,
            baseline_date: baselineDate,
          },
          engine_version: ENGINE_VERSION,
        });
      }

      if (adjustments.length && !dryRun) {
        await supabase.from("schedule_adjustments").insert(adjustments);
      }
      await monitor({ stage_drift: { stage: stage.stage_code, stage_source: stage.source ?? null, drift_days: drift, tasks_examined: examined, tasks_changed: changed, tasks_skipped: skipped } });
      if (failedTaskIds.length) anyFailure = true;

      results.push({
        schedule_id: sched.id,
        success: failedTaskIds.length === 0,
        stage: stage.stage_code,
        drift_days: drift,
        ...(dryRun ? { planned_adjustments: adjustments.map((a) => ({ task_id: a.task_id, change_type: a.change_type, old_value: a.old_value, new_value: a.new_value })) } : {}),
        tasks_examined: examined,
        tasks_changed: changed,
        tasks_skipped: skipped,
        tasks_skipped_before_sowing: floorSkipped,
        ...weatherSummary,
        tasks_failed: failedTaskIds.length,
        failed_task_ids: failedTaskIds,
        started_at: startedAt,
        completed_at: new Date().toISOString(),
      });
    }

    // A completed invocation is NOT successful reconciliation: success reflects outcomes.
    const summary = {
      success: !anyConflict && !anyFailure,
      engine: ENGINE_VERSION,
      dry_run: dryRun,
      schedules: results.length,
      conflicts: results.filter((r) => r.conflict).length,
      results,
    };
    try {
      if (!dryRun) await supabase.from("edge_invocation_logs").insert({
        function_name: "schedule-reconciler",
        user_id: null,
        payload: { ...summary, results: results.map((r) => ({ ...r })), source: body?.source ?? null, execution_time_ms: Date.now() - invokedAt },
      });
    } catch (logErr) { console.warn("[schedule-reconciler] edge_invocation_logs insert failed:", logErr); }
    return json(summary);
  } catch (e) {
    console.error("❌ [schedule-reconciler]", e);
    return json({ success: false, error: (e as Error).message }, 500);
  }
});
