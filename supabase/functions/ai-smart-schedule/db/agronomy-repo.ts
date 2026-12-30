// CHANGE LOG
// 2026-12-25 — getFieldActionRules: both rule queries carry the decision brain's waiting-period filter
//   (../../_shared/ruleServingGate.ts PHI_INVARIANT_OR): a rule that names a product is read only when its waiting period
//   is verified on the label or does not apply. No rule fails it today; the filter keeps a later one out.
// 2026-09-09 — getSeedRate now also returns the row's seed_rate_basis_code and its broadcast band.
//   The computed rate is the DRILL / line-sown figure; a smallholder broadcasting by hand needs the
//   broadcast rate, which sits in the same row and was simply never read. The schedule stated one
//   number with no indication of which sowing method it assumed.
// 2026-09-08 — methodFilter tolerates a missing methods array (falls back to 'any'); getObservationRules /
//   getFieldActionRules called with fewer args no longer throw.
// 2026-09-08 — straight fertilizer = exactly one PRIMARY nutrient (N, P2O5, K2O) in nutrient_analysis; secondary
//   nutrients (S, Ca, Mg) no longer disqualify a product — SSP (16% P2O5 + 11% S + 20% Ca) was being rejected, so
//   every P dose shipped with no product equivalent.
// 2026-09-05 — Completeness fixes (all DB-driven, no agronomy constants):
//   (1) getFertilizerPlan prefers the row whose cultivation_context matches the farmer's method
//       or stage clock; a context mismatch is recorded as a named gap, never hidden.
//   (2) getCropClockOrigins exposes the crop's clock-origin names (crop_stage_master
//       clock_reference/das_reference) so a split anchored to another method's establishment
//       event can be re-anchored to THIS graph's establishment stage by the generator.
//   (3) getStraightFertilizerProducts reads master_products.nutrient_analysis for single-nutrient
//       fertilizers so a nutrient dose can be shown as an equivalent product quantity (pure
//       arithmetic on catalog percentages).
//   (4) getLaborRate re-wired to the real labor_rates columns (state, operation_type, daily_wage).
// 2026-12-20 — REGIONAL STAGE CALENDAR: getStages applies the land's own regional stage windows
//   (crop_stage_regional_window) to the crop-level graph, before the variety's own windows.
//   crop_stage_master holds one calendar per crop with no region, so a north-India calendar
//   (wheat flowering at day 95) was served in Maharashtra, where the state university prints
//   flowering at 60-65 days. A regional row replaces the window of the SAME stage row; a row
//   marked stage_present=false takes a stage the region's source does not print out of that
//   region's calendar instead of leaving it at another region's day. Nothing is scaled or
//   interpolated. No table, no rows, or an unknown region: the graph is returned unchanged.
// 2026-12-20 — getFertilizerPlan also passes the crop's season (with the DB season vocabulary) and
//   the schedule's variety, for doses printed per planting season and per variety.
// 2026-12-20 — getFertilizerPlan also passes the class of the sowing date (resolve-inputs).
// 2026-12-20 — getFertilizerPlan passes the land's water regime to the row selection, so a dose
//   written for irrigated or for rainfed crops is used only on a land of that regime.
// 2026-09-04 — P0: baseline CONTEXT_SCHEDULE rules now use the same safety/servability
//   contract as the Harness evidence layer. Unsafe/non-farmer-servable rules must never
//   become required baseline candidates. This is a governance filter only; no agronomy is
//   invented or changed here.
// 2026-08-28 — P0 forensic fixes (schedule 5673e87a audit, all verified live):
//   (1) APPLICABILITY GATE: getFieldActionRules / getObservationRules now filter by
//       decision_rules.region_code and cultivation_method_applicable.
//   (2) IRRIGATION GRAPH SCOPING: getIrrigationGuidelines keeps only selected stage graph.
//   (3) getVarietyDuration: variety × method maturity from variety_cultivation_agronomy.
// 2026-08-28 — P0 counter-audit fix: getSeedRate rejects unverified TGW defaults.
// 2026-08-24 — P0: getStages hard-scoped by cultivation_method.
// 2026-08-18 — Phase 2: created DB-only agronomy repository.

import type { SupabaseClient } from "npm:@supabase/supabase-js@2.57.2";
import { PHI_INVARIANT_OR } from "../../_shared/ruleServingGate.ts";
import { selectSeedRateStandard } from "./seed-rate-standard.ts";
import { getRuleUniversityCodes, preferOwnUniversity, universityTier, withRuleUniversity, type UniversityScoped } from "./university-scope.ts";

export interface Provenance { table: string; row_id?: string | null; source?: string | null; authority?: string | null; confidence?: number | null; }
export interface StageRow { id:string; crop_code:string; growth_stage:string; stage_code:string|null; das_min:number|null; das_max:number|null; das_reference:string|null; clock_reference:string|null; gdd_min:number|null; gdd_max:number|null; base_temperature_c:number|null; cultivation_method:string|null; crop_cycle:string|null; is_moisture_critical:boolean|null; kc_coefficient:number|null; boundary_grace_days:number|null;  /** Set when the selected variety's own stage window (variety_phenology_profile) replaced the crop-level one. */ regional_window_source?:string|null; variety_window_source?:string|null; /** calendar_reliability of that variety window (e.g. indicative for a derived profile). */ variety_window_reliability?:string|null;  /** crop_stage_master.phenology_index: the stage's position in the crop's biological sequence (null on some operational stages). */ phenology_index?:number|null; }

/** One active variety_phenology_profile row: the variety's own window for one crop stage. */
/** One row of crop_stage_regional_window. */
export interface RegionalStageWindow { university_code?:string|null; id?:string|null; stage_uuid:string|null; region_code:string|null; cultivation_method:string|null; season:string|null; window_class:string|null; water_regime:string|null; stage_present:boolean|null; das_min_override:number|null; das_max_override:number|null; das_reference:string|null; source_code:string|null; }
/** The land and crop context a regional stage window must fit. */
export interface RegionalStageScope { regionCode:string|null; waterRegime:string|null; season:string|null; sowingClass:string|null; universityCode?:string|null; }
export function regionalStageScope(inputs:{regionCode?:string|null;waterRegime?:string|null;sowingSeason?:string|null;sowingClass?:string|null;universityCode?:string|null}|null|undefined):RegionalStageScope|null {
  if(!inputs?.regionCode) return null;
  return {regionCode:inputs.regionCode,waterRegime:inputs.waterRegime??null,season:inputs.sowingSeason??null,sowingClass:inputs.sowingClass??null,universityCode:inputs.universityCode??null};
}
/**
 * Applies the region's own stage windows to the crop-level graph (pure).
 * A window fits when it is written for the land's state and, for each of method, season, sowing
 * class and water regime, either names none (or "any") or names the land's own value; a window
 * that names a value the land's context does not have (or that is not known) never fits. Among
 * the windows that fit a stage, the one that names the most of the land's context wins.
 */
export function applyRegionalStageWindows(rows:StageRow[],windows:RegionalStageWindow[],cultivationMethod:string|null,scope:RegionalStageScope|null):StageRow[] {
  if(!windows.length||!scope?.regionCode) return rows;
  const norm=(v:unknown)=>String(v??"").trim().toLowerCase();
  const region=norm(scope.regionCode);
  const dims:Array<[keyof RegionalStageWindow,string]>=[["cultivation_method",norm(cultivationMethod)],["season",norm(scope.season)],["window_class",norm(scope.sowingClass)],["water_regime",norm(scope.waterRegime)]];
  // 2026-12-24: a window of the land's own university outranks a window written for the whole
  // state, which outranks a window of another university of the same state (used only when the
  // stage has nothing nearer). Within one of these levels the most specific window wins, as before.
  const tierOf=(w:RegionalStageWindow):number=>{const t=universityTier(w,scope.universityCode);return t==="own"?2:t==="shared"?1:0;};
  const best=new Map<string,{w:RegionalStageWindow;score:number;tier:number}>();
  for(const w of windows){
    if(!w.stage_uuid||norm(w.region_code)!==region) continue;
    let score=0,fits=true;
    for(const [col,mine] of dims){const named=norm(w[col]);if(!named||named==="any"||named==="all") continue;if(named!==mine){fits=false;break;}score++;}
    if(!fits) continue;
    const present=w.stage_present!==false;
    if(present&&(w.das_min_override==null||w.das_max_override==null||Number(w.das_min_override)>Number(w.das_max_override))) continue;
    const prev=best.get(w.stage_uuid);
    const tier=tierOf(w);
    if(!prev||tier>prev.tier||(tier===prev.tier&&(score>prev.score||(score===prev.score&&String(w.id??"")<String(prev.w.id??""))))) best.set(w.stage_uuid,{w,score,tier});
  }
  if(!best.size) return rows;
  const out:StageRow[]=[];
  for(const r of rows){
    const hit=best.get(r.id)?.w;
    if(!hit){out.push(r);continue;}
    if(hit.stage_present===false) continue;
    const stageClock=norm(r.clock_reference??r.das_reference), windowClock=norm(hit.das_reference);
    if(stageClock&&windowClock&&stageClock!==windowClock){out.push(r);continue;}
    out.push({...r,das_min:Number(hit.das_min_override),das_max:Number(hit.das_max_override),regional_window_source:hit.source_code??"crop_stage_regional_window"});
  }
  return out.sort((a,b)=>(a.das_min??0)-(b.das_min??0)||String(a.stage_code??"").localeCompare(String(b.stage_code??"")));
}
/** Stage codes the region's calendar leaves out (stage_present=false rows that fit the scope). */
export function regionalStagesNotPublished(before:StageRow[],after:StageRow[]):string[] {
  const kept=new Set(after.map(r=>r.id));
  return before.filter(r=>!kept.has(r.id)).map(r=>String(r.stage_code??r.growth_stage??r.id));
}
export interface VarietyStageWindow { stage_uuid:string|null; das_min_override:number|null; das_max_override:number|null; das_reference:string|null; cultivation_method:string|null; source:string|null; calendar_reliability:string|null; }
/**
 * 2026-11-13 — the SELECTED VARIETY's stage windows replace the crop-level ones.
 * The static schedule dated every stage from crop_stage_master (the crop's generic graph), while the
 * dynamic engine (evaluate_stage_transitions / fn_resolve_stage_v) already uses the variety's own
 * windows. A medium-duration variety therefore got its panicle-initiation dose two weeks early in
 * the static plan and the two engines disagreed about the current stage.
 * A window is replaced only when the profile row is for the same stage row, the same method and
 * the SAME day-count clock as the stage; nothing is scaled or estimated here.
 */
export function applyVarietyStageWindows(rows:StageRow[],windows:VarietyStageWindow[],cultivationMethod:string|null):StageRow[] {
  if(!windows.length) return rows;
  const norm=(v:unknown)=>String(v??"").trim().toLowerCase();
  const wanted=norm(cultivationMethod);
  const byStage=new Map<string,VarietyStageWindow>();
  for(const w of windows){
    if(!w.stage_uuid||w.das_min_override==null||w.das_max_override==null) continue;
    if(Number(w.das_min_override)>Number(w.das_max_override)) continue;
    const m=norm(w.cultivation_method);
    if(m&&m!=="any"&&wanted&&m!==wanted) continue;
    if(!byStage.has(w.stage_uuid)||m===wanted) byStage.set(w.stage_uuid,w);
  }
  const out=rows.map(r=>{
    const w=byStage.get(r.id);
    if(!w) return r;
    const stageClock=norm(r.clock_reference??r.das_reference), windowClock=norm(w.das_reference);
    if(stageClock&&windowClock&&stageClock!==windowClock) return r;
    return {...r,das_min:Number(w.das_min_override),das_max:Number(w.das_max_override),variety_window_source:w.source??"variety_phenology_profile",variety_window_reliability:w.calendar_reliability??null};
  });
  return out.sort((a,b)=>(a.das_min??0)-(b.das_min??0)||String(a.stage_code??"").localeCompare(String(b.stage_code??"")));
}

/**
 * 2026-12-29 — THE CLOCK A STAGE COUNTS ON. crop_stage_master holds it twice: das_reference (read by the database
 * functions, the daily reconciler and the chat) and clock_reference (read only by this generator). On tomato, onion
 * and chilli the first says "transplanting" and the second still holds its default "sowing", so every field card was
 * dated from nursery sowing: a nitrogen dose fell 20 days before the seedlings were in the field. A named nursery or
 * transplanting clock always wins over the default.
 */
export function withEffectiveClock<T extends {das_reference:string|null;clock_reference:string|null}>(r:T):T {
  const norm=(v:unknown)=>String(v??"").trim().toLowerCase();
  const clock=norm(r.clock_reference), das=norm(r.das_reference);
  return (!clock||clock==="sowing")&&(das==="transplanting"||das==="nursery_sowing")?{...r,clock_reference:das}:r;
}

/** 2026-12-29 — a rule written for the ratoon is not used on a planted crop, nor the reverse. Any other value fits every crop. */
export function ruleFitsCropCycle(ruleCycle:unknown,cropCycle:string|null):boolean {
  const rule=String(ruleCycle??"").trim().toLowerCase(), ratoon=String(cropCycle??"").trim().toLowerCase()==="ratoon";
  return rule==="ratoon"?ratoon:rule==="plant"?!ratoon:true;
}

/**
 * 2026-12-29 — THE HARVEST OF A SHORTER VARIETY. The stage graph is written for the crop; a named variety can be ripe
 * before the graph's harvest stage begins (chickpea: harvest stage day 140, documented duration of the variety 110 to
 * 115 days). The harvest card then stood after the end of the crop cycle and was dropped, and without a harvest card no
 * schedule is saved. The documented duration of the variety is the authority: its days become the harvest window, a
 * stage that would start later is left out, and the stage before it ends the day before. No other stage is moved.
 * Applies only when the duration is documented, counts on the harvest stage's own clock and ends before that stage.
 */
export function fitHarvestToVariety(rows:StageRow[],duration:{min:number|null;max:number|null;reference:string|null;tier:string|null}|null):StageRow[] {
  if(!duration||duration.max==null||!(duration.max>0)||isUnverifiedTier(duration.tier)) return rows;
  const harvests=rows.filter(r=>isBiologicalHarvestStage(r.growth_stage));
  if(harvests.length!==1) return rows;
  const h=harvests[0], clock=(v:unknown)=>String(v??"").trim().toLowerCase();
  const counted=clock(duration.reference)==="transplanting"?"transplanting":["sowing","direct_sowing","nursery_sowing"].includes(clock(duration.reference))?"sowing":null;
  const stageClock=clock(h.clock_reference)==="transplanting"?"transplanting":"sowing";
  if(!counted||counted!==stageClock||h.das_min==null||duration.max>=h.das_min) return rows;
  const from=duration.min!=null&&duration.min>0&&duration.min<=duration.max?duration.min:duration.max, to=duration.max;
  const sameClock=(r:StageRow)=>(clock(r.clock_reference)==="transplanting"?"transplanting":"sowing")===stageClock;
  return rows.flatMap(r=>{
    if(r===h) return [{...r,das_min:from,das_max:to,variety_window_source:"variety_cultivation_agronomy",variety_window_reliability:"verified_documented_duration"}];
    if(!sameClock(r)||r.das_min==null||r.das_max==null||/^post[_ ]?harvest$/i.test(String(r.growth_stage??""))) return [r];
    if(r.das_min>=from) return [];
    return [r.das_max>=from?{...r,das_max:from-1}:r];
  }).sort((a,b)=>(a.das_min??0)-(b.das_min??0)||String(a.stage_code??"").localeCompare(String(b.stage_code??"")));
}

export async function getStages(supabase:SupabaseClient,cropCode:string,cropCycle:string|null,cultivationMethod:string|null,varietyId:string|null=null,regional:RegionalStageScope|null=null):Promise<StageRow[]> {
  let q=supabase.from("crop_stage_master").select("id, crop_code, growth_stage, stage_code, das_min, das_max, das_reference, clock_reference, gdd_min, gdd_max, base_temperature_c, cultivation_method, crop_cycle, is_moisture_critical, kc_coefficient, boundary_grace_days, stage_node_type, phenology_index").eq("crop_code",cropCode).eq("is_active",true).order("das_min",{ascending:true,nullsFirst:true});
  if(cropCycle) q=q.or(`crop_cycle.eq.${cropCycle},crop_cycle.eq.universal,crop_cycle.is.null`);
  const {data}=await q;
  // 2026-11-12: an alias row is a second NAME for a biological stage, not a stage. Counting it
  // duplicated stage cards and stage-anchored tasks (sugarcane plant graph: 6 of 21 rows).
  let rows=((data||[]) as Array<StageRow&{stage_node_type?:string|null}>).filter(r=>String(r.stage_node_type??"").trim().toLowerCase()!=="alias").map(({stage_node_type:_n,...r})=>withEffectiveClock(r as StageRow));
  if(cropCycle){const wanted=cropCycle.toLowerCase();const byKey=new Map<string,StageRow>();for(const r of rows){const key=(r.stage_code||r.growth_stage||r.id).toLowerCase();const prev=byKey.get(key);if(!prev){byKey.set(key,r);continue;}const rs=String(r.crop_cycle??"").toLowerCase()===wanted;const ps=String(prev.crop_cycle??"").toLowerCase()===wanted;if(rs&&!ps)byKey.set(key,r);}rows=[...byKey.values()];}
  if(cultivationMethod){const wanted=cultivationMethod.toLowerCase();rows=rows.filter(r=>{const m=String(r.cultivation_method??"").trim().toLowerCase();return !m||m==="any"||m===wanted;});}
  rows=rows.sort((a,b)=>(a.das_min??0)-(b.das_min??0)||String(a.stage_code??"").localeCompare(String(b.stage_code??"")));
  if(regional?.regionCode&&rows.length){
    const {data:regionalWindows,error:regionalError}=await supabase.from("crop_stage_regional_window").select("*").ilike("crop_code",cropCode).eq("region_code",regional.regionCode).eq("review_status","approved").eq("is_active",true);
    if(!regionalError) rows=applyRegionalStageWindows(rows,(regionalWindows??[]) as RegionalStageWindow[],cultivationMethod,regional);
  }
  if(!varietyId||!rows.length) return rows;
  const {data:windows,error}=await supabase.from("variety_phenology_profile").select("stage_uuid, das_min_override, das_max_override, das_reference, cultivation_method, source, calendar_reliability").eq("variety_id",varietyId).eq("is_active",true);
  const fitted=error?rows:applyVarietyStageWindows(rows,(windows??[]) as VarietyStageWindow[],cultivationMethod);
  // A variety with its own calendar already has its harvest there.
  if(!cultivationMethod||fitted.some(r=>r.variety_window_source&&isBiologicalHarvestStage(r.growth_stage))) return fitted;
  const {data:doc,error:docError}=await supabase.from("variety_cultivation_agronomy").select("duration_days_min, duration_days_max, duration_reference, evidence_tier").eq("variety_id",varietyId).eq("cultivation_method",cultivationMethod).eq("is_active",true).maybeSingle();
  if(docError||!doc) return fitted;
  const num=(v:unknown)=>v!=null&&Number.isFinite(Number(v))?Number(v):null;
  return fitHarvestToVariety(fitted,{min:num(doc.duration_days_min),max:num(doc.duration_days_max),reference:doc.duration_reference??null,tier:doc.evidence_tier??null});
}

/** Where a resolved seed rate came from, best (most specific + verified) first. */
export type SeedRateBasis = "variety_verified" | "crop_standard" | "variety_unverified";
export interface SeedRateResult { kgPerAcre:number; rationale:string|null; provenance:Provenance;
  /** What the rate assumes (e.g. drill / line-sown vs nursery), straight from the DB row. */
  basisCode:string|null;
  /** The same row's broadcast band, for a farmer sowing by hand rather than with a drill. */
  broadcastKgPerAcre:{min:number|null;max:number|null}|null;
  /** Which rung of the ladder supplied this number (for honest farmer text and review flags). */
  basis:SeedRateBasis;
  /** The DB evidence tier of the supplying row. */
  tier:string|null;
  /** True once the number is a verified, variety-specific rate; false for a crop standard or estimate. */
  varietyTuned:boolean;
  /** Cross-check: true when the rate falls outside the authored crop-standard band for this crop × method. */
  outsideCropBand:boolean; }
import { isUnverifiedTier, resolvedMaturityDas, isBiologicalHarvestStage } from "../generator/agronomy-scientific-contract.ts";
const RPC_TGW_UNVERIFIED="default_20g_UNVERIFIED";
/** hybrid vs non-hybrid family of a DB variety-type token (opv_*, inbred → non_hybrid). */
function seedRateFamily(varietyType: unknown): "hybrid" | "non_hybrid" {
  const v = String(varietyType ?? "").toLowerCase();
  return /hybrid/.test(v) && !/non[-_ ]?hybrid/.test(v) ? "hybrid" : "non_hybrid";
}

/**
 * 2026-11-14 — The authored crop standard seed rate (a `variety_id IS NULL` row in
 * variety_cultivation_agronomy), for the crop, method and hybrid/non-hybrid family. This is the
 * fallback used when no verified variety rate exists, so the card never shows a blank seed rate. It
 * is a documented SAU standard (e.g. MPKV), not a variety-tuned figure — the caller labels it so.
 */
async function getCropStandardSeedRate(
  supabase: SupabaseClient,
  cropCode: string | null,
  method: string | null,
  family: "hybrid" | "non_hybrid",
  scope: SeedRateScope = {},
): Promise<Record<string, unknown> | null> {
  if (!cropCode || !method) return null;
  // crop_seed_rate_standard is the authored crop × method × variety-family standard (e.g. MPKV / ICAR
  // PoP). Column names mirror variety_cultivation_agronomy so the same readers apply. Absent table or
  // no row simply means no standard for this crop/method yet — the caller then has no rung 2.
  const { data, error } = await supabase
    .from("crop_seed_rate_standard")
    .select("*")
    .eq("crop_code", cropCode)
    .eq("cultivation_method", method)
    .eq("is_active", true)
    .eq("review_status", "approved");
  if (error) return null;
  const rows = (data || []) as Array<Record<string, unknown>>;
  // 2026-12-24: the standard written for this land — its state, its sowing class and water regime,
  // its own university first — and never the rate of another state or of another sowing class.
  return selectSeedRateStandard(rows, { family, familyOf: (v) => seedRateFamily(v as string | null), ...scope });
}

/** What the land's seed-rate standard must fit (all optional; see db/seed-rate-standard.ts). */
export interface SeedRateScope { regionCode?: string | null; universityCode?: string | null; sowingClass?: string | null; waterRegime?: string | null }

const seedBand = (r: Record<string, unknown> | null): { min: number | null; max: number | null } => ({
  min: r?.seed_rate_kg_per_acre_min != null ? Number(r.seed_rate_kg_per_acre_min) : null,
  max: r?.seed_rate_kg_per_acre_max != null ? Number(r.seed_rate_kg_per_acre_max) : null,
});
const broadcastOf = (r: Record<string, unknown> | null): { min: number | null; max: number | null } | null =>
  r?.seed_rate_broadcast_kg_per_acre_min != null || r?.seed_rate_broadcast_kg_per_acre_max != null
    ? { min: r?.seed_rate_broadcast_kg_per_acre_min != null ? Number(r.seed_rate_broadcast_kg_per_acre_min) : null, max: r?.seed_rate_broadcast_kg_per_acre_max != null ? Number(r.seed_rate_broadcast_kg_per_acre_max) : null }
    : null;

export async function getSeedRate(
  supabase: SupabaseClient,
  varietyId: string | null,
  cultivationMethod: string | null,
  stageClockMethod: string | null = null,
  cropCode: string | null = null,
  scope: SeedRateScope = {},
): Promise<SeedRateResult | null> {
  if (!varietyId || !cultivationMethod) return null;
  const candidateMethods = [...new Set([cultivationMethod, stageClockMethod].filter(Boolean))] as string[];
  let vca: Record<string, unknown> | null = null;
  let vcaMethod: string | null = null;

  for (const method of candidateMethods) {
    const { data } = await supabase
      .from("variety_cultivation_agronomy")
      .select("id, target_plants_per_m2, seed_rate_kg_per_acre_min, seed_rate_kg_per_acre_max, seed_rate_rationale, source, evidence_tier, seed_rate_basis_code, seed_rate_broadcast_kg_per_acre_min, seed_rate_broadcast_kg_per_acre_max, seed_rate_variety_type")
      .eq("variety_id", varietyId)
      .eq("cultivation_method", method)
      .eq("is_active", true)
      .maybeSingle();
    if (data) {
      vca = data as Record<string, unknown>;
      vcaMethod = method;
      break;
    }
  }

  // 2026-11-14 — SEED-RATE LADDER. A seed rate is never left blank: a verified variety rate is used
  // first; when there is none, the authored CROP STANDARD for this crop, method and hybrid/non-hybrid
  // family is used (labelled a standard, flagged for variety tuning); only if there is no standard
  // either is an unverified variety estimate used, as a last resort. Each number comes from a DB row
  // — nothing is invented. The chosen rate is then cross-checked against the crop-standard band.
  const family = seedRateFamily((vca?.seed_rate_variety_type) ?? null);
  const method = vcaMethod ?? cultivationMethod;
  const cropStd = await getCropStandardSeedRate(supabase, cropCode, method, family, scope);
  const stdBand = seedBand(cropStd);
  const withinStd = (kg: number): boolean => {
    if (stdBand.min == null && stdBand.max == null) return true; // no band to check against
    const lo = (stdBand.min ?? stdBand.max) as number, hi = (stdBand.max ?? stdBand.min) as number;
    return kg >= lo * 0.8 && kg <= hi * 1.2;
  };
  const finish = (base: Omit<SeedRateResult, "outsideCropBand">): SeedRateResult =>
    ({ ...base, outsideCropBand: !withinStd(base.kgPerAcre) });

  const verifiedVariety = !!vca && !isUnverifiedTier(vca.evidence_tier);

  // Rung 1 — verified variety rate (TGW-derived first, then the row's own band).
  if (verifiedVariety && vca!.target_plants_per_m2 != null && vcaMethod) {
    const { data: rpc } = await supabase.rpc("fn_calculate_seed_rate", { p_variety_id: varietyId, p_cultivation_method: vcaMethod });
    const r = Array.isArray(rpc) ? rpc[0] : rpc;
    if (r?.seed_rate_kg_per_acre != null && typeof r.tgw_source === "string" && r.tgw_source !== RPC_TGW_UNVERIFIED) {
      return finish({
        kgPerAcre: Number(r.seed_rate_kg_per_acre), basis: "variety_verified", tier: String(vca!.evidence_tier ?? ""), varietyTuned: true,
        basisCode: vca!.seed_rate_basis_code != null ? String(vca!.seed_rate_basis_code) : null,
        broadcastKgPerAcre: broadcastOf(vca!), rationale: r.rationale ?? null,
        provenance: { table: "fn_calculate_seed_rate", source: `tgw:${r.tgw_source}; method:${vcaMethod}` },
      });
    }
  }
  if (verifiedVariety) {
    const b = seedBand(vca!);
    if (b.min != null || b.max != null) {
      return finish({
        kgPerAcre: b.min != null && b.max != null ? (b.min + b.max) / 2 : (b.min ?? b.max) as number,
        basis: "variety_verified", tier: String(vca!.evidence_tier ?? ""), varietyTuned: true,
        rationale: (vca!.seed_rate_rationale as string) ?? null, basisCode: vca!.seed_rate_basis_code != null ? String(vca!.seed_rate_basis_code) : null,
        broadcastKgPerAcre: broadcastOf(vca!),
        provenance: { table: "variety_cultivation_agronomy", row_id: (vca!.id as string) ?? null, source: `${(vca!.source as string) ?? ""}; method:${vcaMethod ?? ""}` },
      });
    }
  }

  // Rung 2 — authored CROP STANDARD (no verified variety rate): a real SAU standard, not variety-tuned.
  if (cropStd && (stdBand.min != null || stdBand.max != null)) {
    return finish({
      kgPerAcre: stdBand.min != null && stdBand.max != null ? (stdBand.min + stdBand.max) / 2 : (stdBand.min ?? stdBand.max) as number,
      basis: "crop_standard", tier: String(cropStd.evidence_tier ?? ""), varietyTuned: false,
      rationale: (cropStd.seed_rate_rationale as string) ?? null, basisCode: cropStd.seed_rate_basis_code != null ? String(cropStd.seed_rate_basis_code) : null,
      broadcastKgPerAcre: broadcastOf(cropStd),
      provenance: { table: "variety_cultivation_agronomy", row_id: (cropStd.id as string) ?? null, source: `crop_standard:${(cropStd.source as string) ?? ""}; crop:${cropCode}; method:${method}; family:${family}` },
    });
  }

  // Rung 3 — unverified variety estimate (last resort, better than a blank card).
  const b = seedBand(vca ?? null);
  if (b.min != null || b.max != null) {
    return finish({
      kgPerAcre: b.min != null && b.max != null ? (b.min + b.max) / 2 : (b.min ?? b.max) as number,
      basis: "variety_unverified", tier: String(vca?.evidence_tier ?? ""), varietyTuned: false,
      rationale: (vca?.seed_rate_rationale as string) ?? null, basisCode: vca?.seed_rate_basis_code != null ? String(vca?.seed_rate_basis_code) : null,
      broadcastKgPerAcre: broadcastOf(vca ?? null),
      provenance: { table: "variety_cultivation_agronomy", row_id: (vca?.id as string) ?? null, source: `unverified:${(vca?.source as string) ?? ""}; method:${vcaMethod ?? ""}` },
    });
  }
  return null;
}

export interface FertilizerPlan { n_kg_ha:number|null;p2o5_kg_ha:number|null;k2o_kg_ha:number|null;splits:Array<Record<string,unknown>>;gaps:string[];provenance:Provenance;cultivation_context:string|null;basis:FertilizerBasis; /** Bulk manure the same recommendation prints (tonnes per hectare) and how it is given. */ manure?:{tPerHa:number;note:string|null;/** Printed days before planting in the field, when the source gives them. */daysBeforePlanting?:number|null}|null; /** The weekly schedule the source prints for drip fertigation. */ fertigation?:FertigationSchedule|null; /** One line for the first dose card (how the dose was worked out). */ note?:string|null; }
/** interval_days: days between two doses (weekly when the source prints a weekly schedule). in_soil: this part is placed in the furrow, not in the water. */
export interface FertigationPeriod { week_from:number;week_to:number;doses:number;N:number;P2O5:number;K2O:number;interval_days:number;in_soil:boolean; }
/** Nutrient in kg per acre for each printed period (not per dose). */
export interface FertigationSchedule { periods:FertigationPeriod[]; source:string|null; /** What the source asks for with this schedule; told on the first dose card. */ note?:string|null; }
function parseFertigation(v:unknown):FertigationSchedule|null{
  const o=(typeof v==="string"?(()=>{try{return JSON.parse(v);}catch{return null;}})():v) as {periods?:unknown;source?:unknown;note?:unknown}|null;
  const periods=(Array.isArray(o?.periods)?o!.periods as Array<Record<string,unknown>>:[]).map(p=>({week_from:Number(p.week_from),week_to:Number(p.week_to),doses:Number(p.doses),N:Number(p.N??0),P2O5:Number(p.P2O5??0),K2O:Number(p.K2O??0),interval_days:Number(p.interval_days??7),in_soil:p.in_soil===true}));
  if(!periods.length||periods.some(p=>Object.values(p).some(x=>typeof x==="number"&&(!Number.isFinite(x)||x<0))||p.interval_days<1||p.week_from<1||p.week_to<p.week_from||p.doses<1)) return null;
  return {periods,source:o?.source!=null?String(o.source):null,note:typeof o?.note==="string"&&o.note.trim()?o.note.trim():null};
}
import { selectFertilizerRow, type FertilizerBasis, type FertilizerRow } from "../generator/fertilizer-selection.ts";
export async function getFertilizerPlan(supabase:SupabaseClient,cropCode:string,regionCode:string|null,fertilityClass:string|null,methodTokens:string[]=[],cropCycle:string|null=null,waterRegime:string|null=null,sowingClass:string|null=null,season:string|null=null,varietyId:string|null=null,universityCode:string|null=null):Promise<FertilizerPlan|null>{
  // select("*"): variety_id is read when the column exists and is simply absent before it does.
  const {data}=await supabase.from("fertilizer_recommendation_master").select("*").ilike("crop_code",cropCode).eq("review_status","approved");const rows=(data||[]) as FertilizerRow[];if(!rows.length)return null;
  // 2026-11-12: selection moved to generator/fertilizer-selection.ts (pure). Vocabulary for
  // "does this context name ANOTHER method / crop cycle" comes from the DB masters only.
  const [{data:methodRows},{data:cycleRows},{data:seasonRows}]=await Promise.all([
    supabase.from("cultivation_method_master").select("method_code").limit(500),
    supabase.from("crop_stage_master").select("crop_cycle").ilike("crop_code",cropCode).eq("is_active",true).limit(1000),
    supabase.from("scope_vocabulary").select("code").eq("domain","season").limit(200),
  ]);
  const selection=selectFertilizerRow(rows,{regionCode,universityCode,soilFertilityClass:fertilityClass,methodCodes:methodTokens,cropCycle,waterRegime,sowingClass,season,varietyId,
    seasonVocabulary:[...new Set((seasonRows||[]).map((r:Record<string,unknown>)=>String(r.code??"")).filter(Boolean))],
    methodVocabulary:[...new Set((methodRows||[]).map((r:Record<string,unknown>)=>String(r.method_code??"")).filter(Boolean))],
    cycleVocabulary:[...new Set((cycleRows||[]).map((r:Record<string,unknown>)=>String(r.crop_cycle??"")).filter(Boolean))]});
  if(!selection)return null;
  const best=selection.row as Record<string,unknown>;const gaps:string[]=[...selection.gaps];let splitParsed:unknown=best.split_schedule;
  if(typeof splitParsed==="string"){const trimmed=splitParsed.trim();if(!trimmed)splitParsed=null;else{try{splitParsed=JSON.parse(trimmed);}catch{splitParsed=null;gaps.push("fertilizer_split_schedule_unparseable");}}}
  const splits=Array.isArray(splitParsed)?splitParsed:splitParsed&&typeof splitParsed==="object"?Object.values(splitParsed):[];return{n_kg_ha:best.n_kg_ha!=null?Number(best.n_kg_ha):null,p2o5_kg_ha:best.p2o5_kg_ha!=null?Number(best.p2o5_kg_ha):null,k2o_kg_ha:best.k2o_kg_ha!=null?Number(best.k2o_kg_ha):null,splits:splits as Array<Record<string,unknown>>,gaps,basis:selection.basis,provenance:{table:"fertilizer_recommendation_master",row_id:String(best.id),source:(best.source as string)??null,authority:(best.authority as string)??null,confidence:best.confidence!=null?Number(best.confidence):null},cultivation_context:best.cultivation_context!=null?String(best.cultivation_context):null,manure:Number(best.organic_manure_t_ha)>0?{tPerHa:Number(best.organic_manure_t_ha),note:best.organic_manure_note!=null?String(best.organic_manure_note).trim()||null:null,daysBeforePlanting:best.organic_manure_days_before_planting!=null&&Number(best.organic_manure_days_before_planting)>=0?Number(best.organic_manure_days_before_planting):null}:null,fertigation:parseFertigation(best.fertigation_schedule)};
}

/** Clock-origin names used by this crop's stage graphs (e.g. the values of clock_reference/das_reference). DB-derived; no crop-specific list. */
export async function getCropClockOrigins(supabase:SupabaseClient,cropCode:string):Promise<string[]>{const {data}=await supabase.from("crop_stage_master").select("clock_reference, das_reference").ilike("crop_code",cropCode).eq("is_active",true).limit(1000);const out=new Set<string>();for(const r of data||[]){for(const v of [r.clock_reference,r.das_reference]){const s=String(v??"").trim().toLowerCase();if(s)out.add(s);}}return [...out];}

export interface StraightFertilizerProduct { id:string;name:string;nutrient:string;percent:number;organicCertified:boolean; }
/** Single-nutrient fertilizer products from the catalog (exactly one non-zero key in nutrient_analysis). Used only to express a DB-derived nutrient dose as a product quantity. */
export async function getStraightFertilizerProducts(supabase:SupabaseClient):Promise<StraightFertilizerProduct[]>{
  const {data}=await supabase.from("master_products").select("id, name, nutrient_analysis, organic_certified").eq("product_type","fertilizer").eq("ai_recommendable",true).eq("status","active").limit(500);const out:StraightFertilizerProduct[]=[];
  for(const r of data||[]){const na=r.nutrient_analysis&&typeof r.nutrient_analysis==="object"?r.nutrient_analysis as Record<string,unknown>:null;if(!na)continue;const PRIMARY=new Set(["N","P2O5","K2O"]);const nonZero=Object.entries(na).filter(([k,v])=>PRIMARY.has(String(k).toUpperCase())&&v!=null&&Number.isFinite(Number(v))&&Number(v)>0);if(nonZero.length!==1)continue;const [key,val]=nonZero[0];const pct=Number(val);if(!(pct>0&&pct<=100))continue;out.push({id:String(r.id),name:String(r.name),nutrient:String(key).toUpperCase(),percent:pct,organicCertified:r.organic_certified===true});}
  return out.sort((a,b)=>b.percent-a.percent||a.name.localeCompare(b.name));
}

export interface IrrigationGuideline { stageId:string|null;growthStage:string|null;dasStart:number|null;dasEnd:number|null;intervalDays:number|null;waterMm:number|null;notes:string|null;criticalMoisturePercent:number|null;provenance:Provenance; }
export async function getIrrigationGuidelines(supabase:SupabaseClient,cropCode:string,varietyId:string|null,stageGraphIds:string[]|null=null):Promise<IrrigationGuideline[]>{
  const {data}=await supabase.from("crop_baseline_guidelines_v2").select("id, crop_code, growth_stage, das_start, das_end, irrigation_interval_days, water_requirement_mm, variety_id, stage_master_id, source_reference, notes, critical_moisture_percent").ilike("crop_code",cropCode).eq("is_active",true).order("das_start",{ascending:true,nullsFirst:true});let rows=data||[];
  if(varietyId){const scoped=rows.filter((r:Record<string,unknown>)=>!r.variety_id||r.variety_id===varietyId);if(scoped.length)rows=scoped;}
  if(stageGraphIds&&stageGraphIds.length){const ids=new Set(stageGraphIds);rows=rows.filter((r:Record<string,unknown>)=>r.stage_master_id!=null&&ids.has(String(r.stage_master_id)));}
  return rows.filter((r:Record<string,unknown>)=>r.irrigation_interval_days!=null||r.water_requirement_mm!=null).map((r:Record<string,unknown>)=>({stageId:(r.stage_master_id as string)??null,growthStage:(r.growth_stage as string)??null,dasStart:r.das_start!=null?Number(r.das_start):null,dasEnd:r.das_end!=null?Number(r.das_end):null,intervalDays:r.irrigation_interval_days!=null?Number(r.irrigation_interval_days):null,waterMm:r.water_requirement_mm!=null?Number(r.water_requirement_mm):null,notes:(r.notes as string)??null,criticalMoisturePercent:r.critical_moisture_percent!=null?Number(r.critical_moisture_percent):null,provenance:{table:"crop_baseline_guidelines_v2",row_id:(r.id as string)??null,source:(r.source_reference as string)??null}}));
}

export interface FieldActionRule {water_volume_per_acre?:string|null;region_code?:string|null;rule_id:string;category:string|null;action_type:string|null;action_text:string|null;stage_applicable:unknown;priority:number|null;phi_days:number|null;chemical_class:string|null;scientific_source:string|null;biological_group:string|null;etl_threshold:string|null;dosage_per_acre:string|null;contraindications:unknown;organic_alternative?:string|null;ipm_level?:number|string|null;expert_approved:boolean|null;crop_age_days_min?:number|null;crop_age_days_max?:number|null;condition_code?:string|null;schedule_role?:string|null;/** How the input is applied (e.g. seed_treatment_slurry): DB column. */application_method?:string|null;crop_cycle?:string|null;/** The rule states the crop's standard N-P-K soil dose. */is_programme_dose?:boolean|null;/** Rules this one is done after, on the same day (DB order of operations). */sequence_after?:string[]|null;}
const regionFilter=(regionCode:string|null):string=>regionCode?`region_code.is.null,region_code.eq.${regionCode}`:`region_code.is.null`;
const methodFilter=(methods:string[]|null|undefined):string=>`cultivation_method_applicable.is.null,cultivation_method_applicable.ov.{${[...new Set(["any",...(methods??[]).filter(Boolean)])].join(",")}}`;
/**
 * 2026-12-24 — the land's own university first. Within one rule category, when the land's own
 * university has rules, the rules of another university of the same state are set aside; rules
 * that name no university stay. `superseded` reports what was set aside.
 */
export async function scopeRulesToUniversity<T extends {rule_id?:unknown;category?:unknown}>(supabase:SupabaseClient,cropCode:string,universityCode:string|null|undefined,rows:T[]):Promise<{rows:Array<T&UniversityScoped>;superseded:Array<{practice:string;count:number}>}>{
  if(!universityCode||!rows.length) return {rows:rows as Array<T&UniversityScoped>,superseded:[]};
  const tagged=withRuleUniversity(rows,await getRuleUniversityCodes(supabase,cropCode));
  return preferOwnUniversity(tagged,universityCode,(r)=>String(r.category??""));
}
export async function getFieldActionRules(supabase:SupabaseClient,cropCode:string,regionCode:string|null,methods:string[]):Promise<FieldActionRule[]>{
  const FIELD_ACTION_RULE_LIMIT=1000;
  const {data}=await supabase.from("decision_rules").select("rule_id, category, action_type, action_text, stage_applicable, priority, phi_days, chemical_class, scientific_source, biological_group, etl_threshold, dosage_per_acre, water_volume_per_acre, contraindications, crop_code, organic_alternative, ipm_level, expert_approved, crop_age_days_min, crop_age_days_max, condition_code, application_method, sequence_after, region_code, crop_cycle, is_programme_dose").eq("is_active",true).eq("requires_field_action",true).eq("trigger_class","CONTEXT_SCHEDULE").eq("is_safety_block",false).neq("is_farmer_servable",false).or(PHI_INVARIANT_OR).or(`crop_code.ilike.${cropCode},crop_code.ilike.ALL`).or(regionFilter(regionCode)).or(methodFilter(methods)).limit(FIELD_ACTION_RULE_LIMIT);
  const rows=(data||[]) as FieldActionRule[];
  // 2026-11-13 — SCHEDULE OPERATIONS filed under another trigger class. Core practices (seed
  // treatment, nursery bed, puddling, gap filling) are stored as general advice rules, so they never
  // became a dated operation. decision_rules.schedule_role = 'operation' marks such a rule as a
  // stage operation of the static schedule and schedule_stage names its stage; the rule itself and
  // its use elsewhere are untouched. Only an expert-approved rule is served (fail closed): these texts
  // carry rates and doses. Read tolerantly: without the columns nothing is added.
  try{
    const extra=await supabase.from("decision_rules").select("rule_id, category, action_type, action_text, stage_applicable, priority, phi_days, chemical_class, scientific_source, biological_group, etl_threshold, dosage_per_acre, water_volume_per_acre, contraindications, crop_code, organic_alternative, ipm_level, expert_approved, crop_age_days_min, crop_age_days_max, schedule_role, schedule_stage, condition_code, application_method, sequence_after, region_code, crop_cycle, is_programme_dose").eq("is_active",true).eq("schedule_role","operation").eq("expert_approved",true).eq("is_safety_block",false).neq("is_farmer_servable",false).or(PHI_INVARIANT_OR).or(`crop_code.ilike.${cropCode},crop_code.ilike.ALL`).or(regionFilter(regionCode)).or(methodFilter(methods)).limit(FIELD_ACTION_RULE_LIMIT);
    if(!extra.error){
      const have=new Set(rows.map(r=>r.rule_id));
      for(const r of (extra.data||[]) as Array<Record<string,unknown>>){
        if(have.has(String(r.rule_id))) continue;
        const stage=String(r.schedule_stage??"").trim();
        rows.push({...(r as unknown as FieldActionRule),category:"management",stage_applicable:stage?[stage]:r.stage_applicable});
      }
    }
  }catch{ /* tolerant by design */ }
  return rows;
}

/** What the database knows about an observation code: its farmer label and whether it is a real, farmer-visible symptom. */
export interface SymptomInfo { label:string; diagnostic:boolean; }
/**
 * 2026-11-13 — farmer labels and diagnostic flags for observation codes (observation_master +
 * observation_translations). A code that is not a diagnostic, farmer-observable symptom (a generic
 * "any stage" or "pest present" bucket) is not something a farmer can look for. Never throws.
 */
export async function getSymptomCatalog(supabase:SupabaseClient,codes:string[],language:string|null):Promise<Map<string,SymptomInfo>|null>{
  const ids=[...new Set(codes.map(c=>String(c??"").trim()).filter(Boolean))];
  if(!ids.length) return new Map();
  try{
    const lang=String(language||"en").trim().toLowerCase();
    const [m,t]=await Promise.all([
      supabase.from("observation_master").select("observation_code, is_diagnostic, is_farmer_observable, is_active").in("observation_code",ids),
      supabase.from("observation_translations").select("observation_code, language_code, display_text").in("observation_code",ids).in("language_code",[lang,"en"]),
    ]);
    if(m.error||t.error) return null;
    const label=new Map<string,string>();
    for(const r of (t.data||[]) as Array<Record<string,unknown>>){const code=String(r.observation_code);const text=String(r.display_text??"").trim();if(!text)continue;if(String(r.language_code).toLowerCase()===lang||!label.has(code))label.set(code,text);}
    const out=new Map<string,SymptomInfo>();
    for(const r of (m.data||[]) as Array<Record<string,unknown>>){const code=String(r.observation_code);const l=label.get(code);if(!l)continue;out.set(code,{label:l,diagnostic:r.is_diagnostic===true&&r.is_farmer_observable!==false&&r.is_active!==false});}
    return out;
  }catch{ return null; }
}

/**
 * 2026-11-13 — which condition codes are diagnostic field symptoms (observation_master.is_diagnostic),
 * independent of whether a farmer-language label exists. null when the read fails (callers then treat
 * no code as diagnostic and rely on the rule's own wording).
 */
export async function getDiagnosticCodes(supabase:SupabaseClient,codes:string[]):Promise<Set<string>|null>{
  const ids=[...new Set(codes.map(c=>String(c??"").trim()).filter(Boolean))];
  if(!ids.length) return new Set();
  try{
    const {data,error}=await supabase.from("observation_master").select("observation_code, is_diagnostic, is_active").in("observation_code",ids);
    if(error) return null;
    return new Set(((data||[]) as Array<Record<string,unknown>>).filter(r=>r.is_diagnostic===true&&r.is_active!==false).map(r=>String(r.observation_code)));
  }catch{ return null; }
}

export interface ObservationRuleRef {rule_id:string;stage_applicable:unknown;priority:number|null;category:string|null;condition_code:string|null;etl_threshold:string|null;action_text:string|null;cultivation_method_applicable?:unknown;is_farmer_servable?:boolean|null;is_safety_block?:boolean|null;crop_cycle?:string|null;region_code?:string|null;}
export const SCOUTING_RULE_CATEGORIES=["pest","disease","weed","stress","ipm","proactive_pest","proactive_monitoring"];
export async function getObservationRules(supabase:SupabaseClient,cropCode:string,regionCode:string|null,methods:string[]):Promise<ObservationRuleRef[]>{
  const OBSERVATION_RULE_LIMIT=2000;const {data}=await supabase.from("decision_rules").select("rule_id, stage_applicable, priority, category, condition_code, etl_threshold, action_text, crop_code, cultivation_method_applicable, is_farmer_servable, is_safety_block, crop_cycle, region_code").eq("is_active",true).eq("trigger_class","OBSERVATION").in("category",SCOUTING_RULE_CATEGORIES).or(`crop_code.ilike.${cropCode},crop_code.ilike.ALL`).or(regionFilter(regionCode)).or(methodFilter(methods)).limit(OBSERVATION_RULE_LIMIT);return(data||[]).filter((r:Record<string,unknown>)=>{
    if(r.is_farmer_servable===false || r.is_safety_block===true)return false;
    if(methods.some(x=>String(x).toLowerCase()==="transplanted") && /(?:^|_)DSR(?:_|$)/i.test(String(r.rule_id)))return false;
    const scoped=Array.isArray(r.cultivation_method_applicable)?r.cultivation_method_applicable.map(x=>String(x).toLowerCase()):[];
    return !scoped.length || scoped.includes("any") || methods.some(x=>scoped.includes(String(x).toLowerCase()));
  }) as ObservationRuleRef[];
}

export interface VarietyDurationEvidence {maxDays:number|null;durationReference:string|null;evidenceTier:string|null;issue:string|null;provenance:Provenance;}
export async function getVarietyDuration(
  supabase:SupabaseClient,varietyId:string|null,methods:string[],transplantOffset:number|null
):Promise<VarietyDurationEvidence|null>{
  if(!varietyId)return null;
  for(const method of [...new Set(methods.filter(Boolean))]){
    const {data,error}=await supabase.from("variety_cultivation_agronomy")
      .select("id, duration_days_min, duration_days_max, duration_reference, source, evidence_tier")
      .eq("variety_id",varietyId).eq("cultivation_method",method).eq("is_active",true).maybeSingle();
    if(error)throw error;
    if(!data)continue;
    const resolved=resolvedMaturityDas(data.duration_days_max!=null?Number(data.duration_days_max):null,
      data.duration_reference,data.evidence_tier,transplantOffset);
    return {maxDays:resolved.maxDas,durationReference:data.duration_reference??null,evidenceTier:data.evidence_tier??null,
      issue:resolved.issue,provenance:{table:"variety_cultivation_agronomy",row_id:data.id,source:data.source??null}};
  }
  return null;
}

export async function getBannedChemicals(supabase:SupabaseClient):Promise<Set<string>>{const {data}=await supabase.from("chemical_regulatory_status").select("chemical_name, status").limit(1000);const out=new Set<string>();for(const r of data||[]){if(String(r.status??"").toLowerCase()!=="approved")out.add(String(r.chemical_name??"").toLowerCase());}return out;}
export async function getLaborRate(supabase:SupabaseClient,state:string|null,operationType:string|null):Promise<number|null>{if(!state)return null;let q=supabase.from("labor_rates").select("daily_wage").ilike("state",state).eq("is_active",true).order("effective_date",{ascending:false}).limit(1);if(operationType)q=q.eq("operation_type",operationType);const {data}=await q;const row=(data||[])[0];return row?.daily_wage!=null?Number(row.daily_wage):null;}

/** A rule's own timing inside its stage: days after the stage starts (decision_rules.stage_offset_days_min/max). */
export interface RuleStageOffset { rule_id:string; offset_min:number; offset_max:number|null; stages:string[]; }
/**
 * 2026-11-13 — read the stage offsets of the given rules. Read separately and tolerantly: where the
 * columns are not deployed yet (or the read fails) the result is empty and every card keeps the
 * stage-start date it has today, so the function never depends on the migration's timing.
 */
export async function getRuleStageOffsets(supabase:SupabaseClient,ruleIds:string[]):Promise<Map<string,RuleStageOffset>>{
  const out=new Map<string,RuleStageOffset>();
  const ids=[...new Set(ruleIds.filter(Boolean))];
  if(!ids.length) return out;
  try{
    const {data,error}=await supabase.from("decision_rules").select("rule_id, stage_offset_days_min, stage_offset_days_max, stage_applicable").in("rule_id",ids).not("stage_offset_days_min","is",null);
    if(error) return out;
    for(const r of (data??[]) as Array<Record<string,unknown>>){
      const min=Number(r.stage_offset_days_min);
      if(!Number.isFinite(min)||min<0) continue;
      const max=r.stage_offset_days_max==null?null:Number(r.stage_offset_days_max);
      out.set(String(r.rule_id),{rule_id:String(r.rule_id),offset_min:min,offset_max:max!=null&&Number.isFinite(max)&&max>=min?max:null,stages:Array.isArray(r.stage_applicable)?r.stage_applicable.map((x)=>String(x).trim().toLowerCase()).filter(Boolean):[]});
    }
  }catch{ /* tolerant by design */ }
  return out;
}
