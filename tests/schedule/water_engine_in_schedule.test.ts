/* eslint-disable @typescript-eslint/no-explicit-any -- small hand-written database rows */
import { describe, expect, it } from 'vitest';
import { REGISTRY_FALLBACK } from '../../supabase/functions/weather/sci-methods';
import { applyStageWater, dripPlan, seasonWater, waterForStage, type WaterPlanContext } from '../../supabase/functions/ai-smart-schedule/generator/water-plan';
import { ruleScheduleSetting, rulesForSchedule } from '../../supabase/functions/ai-smart-schedule/db/rule-schedule-settings';
import { fertigationTasks, manureTask } from '../../supabase/functions/ai-smart-schedule/generator/fertilizer-extras';
import { priorityFromRule, stageForDas, stagesNamed } from '../../supabase/functions/ai-smart-schedule/generator/baseline-generator';
import { AFTER_HARVEST_LINE, HARVEST_REVIEW_LINE, labelPlantingClock, markTimingConfidence } from '../../supabase/functions/ai-smart-schedule/generator/timeline-integrity';

const policy = REGISTRY_FALLBACK.KC_REFERENCE_POLICY.params as any;
const methods: any = { ...REGISTRY_FALLBACK,
  IRRIGATION_METHOD_PARAMS: { method_id: 'IRRIGATION_METHOD_PARAMS', version: '1.0', params: { efficiency: { DRIP: 0.9, FLOOD: 0.45, default: 0.55 }, cycle_days: { DRIP: 1, default: 7 } } },
  IRRIGATION_DEPTH_GUIDE_IN: { method_id: 'IRRIGATION_DEPTH_GUIDE_IN', version: '1.0', params: { depth_mm: { wheat: [40, 70] }, max_single_irrigation_mm: 80, surface_methods: ['flood', 'surface'],
    states: { 'IN-MH': { soils: ['black'], other_crops_mm: [60, 60], other_crops_except: ['rice'] } } } } };
const wheat = { crop_code: 'wheat', crop_cycle: 'plant', review_status: 'approved', kc_ini: 0.3, kc_mid: 1.15, kc_end: 0.3, l_ini_days: 15, l_dev_days: 25, l_mid_days: 50, l_late_days: 30 };
const engine = (over: any = {}): any => ({ cropCode: 'wheat', regionCode: 'IN-MH', cropCycle: 'universal', season: 'rabi', cultivationMethod: 'direct_seeded', varietyName: null,
  rows: { equations: [], curves: [], stageMeasured: [], fao: [wheat], rootZone: [{ crop_code: 'wheat', is_active: true, review_status: 'approved', max_root_depth_min_m: 1, depletion_fraction_p: 0.55 }] },
  policy: { tiers: policy.tiers, singleCycleValues: policy.single_cycle_values, rootZoneStatuses: policy.root_zone_statuses }, methods,
  texture: { sandFrac: 0.2, clayFrac: 0.5, omPct: 0.7, basis: 'soil_type' }, soilType: 'black', irrigationType: 'flood', irrigated: true, setup: null, recommendations: [], et0: { mm: 4, date: '2026-12-27' }, todayIso: '2026-12-28', gaps: [], ...over });
const ctx = (over: any = {}, e: any = {}): WaterPlanContext => ({ engine: engine(e), areaAcres: 1, totalDays: null, plantingOffset: 0, todayDas: 30, singleRowGapFt: null, ...over });
const card = (over: any = {}): any => ({ task_name: 'x', task_type: 'irrigation', task_description: 'Irrigate now.', days_from_sowing: 25, stage_uuid: 's', stage_key: 's', instructions: [], rule_ids: [], quantity: null, resources: {}, ...over });

describe('water engine on the irrigation card', () => {
  it('uses the depth the university prints, in litres for the field', () => {
    const c = ctx(); const w = waterForStage(c, seasonWater(c), 60, 179, { min: 30, max: 40 });
    expect(w.basis).toBe('university_stage_depth');
    expect(w.litres).toEqual({ min: 121400, max: 161900 }); // 30 and 40 mm on 4046.86 m2, to the nearest 100
    expect(w.lines[0]).toContain('121400 to 161900 litres');
  });
  it('holds the refill depth to what the state, or else the national guide, prints for the crop', () => {
    const c = ctx(); const w = waterForStage(c, seasonWater(c), 45, 59, null);
    expect(w.basis).toBe('engine_refill_depth');
    expect(w.perEvent).toEqual({ min: 60, max: 60 });               // black soil in Maharashtra
    const red = ctx({}, { soilType: 'red' });
    expect(waterForStage(red, seasonWater(red), 45, 59, null).perEvent!.max).toBe(70);  // national guide
    const none = ctx({}, { methods: { ...methods, IRRIGATION_DEPTH_GUIDE_IN: undefined } });
    expect(waterForStage(none, seasonWater(none), 45, 59, null).perEvent).not.toBeNull(); // no guide row: never blocked
  });
  it('states crop use only for the running stage and only with recent weather', () => {
    const c = ctx(), s = seasonWater(c);
    expect(waterForStage(c, s, 25, 44, null).lines.join(' ')).toContain('mm of water a day');
    expect(waterForStage(c, s, 80, 101, null).lines.join(' ')).not.toContain('mm of water a day');
    const old = ctx({}, { et0: null });
    expect(waterForStage(old, seasonWater(old), 25, 44, null).lines.join(' ')).not.toContain('mm of water a day');
  });
  it('gives no refill depth for a crop in standing water or an unknown soil', () => {
    const rice = ctx({}, { rows: { ...engine().rows, rootZone: [{ ...engine().rows.rootZone[0], refill_depth_applies: false }] } });
    expect(waterForStage(rice, seasonWater(rice), 45, 59, null).perEvent).toBeNull();
    const soil = ctx({}, { texture: null });
    expect(waterForStage(soil, seasonWater(soil), 45, 59, null).perEvent).toBeNull();
  });
  it('uses a drip recommendation only for the spacing it was printed for', () => {
    const rec = { rec_code: 'r', irrigation_method: 'drip', etc_fraction: 0.85, interval_days: 2, practice_as_printed: 'single row planting at 5 feet distance', row_gap_ft: 5 };
    expect(dripPlan(ctx({ singleRowGapFt: 5 }, { irrigationType: 'drip', recommendations: [rec] }))).toMatchObject({ intervalDays: 2, etcFraction: 0.85, recCode: 'r' });
    expect(dripPlan(ctx({ singleRowGapFt: 8 }, { irrigationType: 'drip', recommendations: [rec] }))).toMatchObject({ intervalDays: 1, etcFraction: 1, recCode: null });
  });
  it('leaves one water figure on the card', () => {
    const c = ctx(), t = card({ quantity: { value: 60, unit: 'mm' }, instructions: ['Total water for this stage: 60 mm. This is a planning total for the whole stage, not the amount for one irrigation.'] });
    applyStageWater(t, waterForStage(c, seasonWater(c), 25, 44, null));
    expect(t.quantity).toBeNull(); expect(t.instructions.join(' ')).not.toContain('Total water');
    expect(t.water_volume.per_event_liters).toBeGreaterThan(0); expect(t.technical_details[0]).toContain('60 mm');
  });
});

describe('rule settings', () => {
  const s = (r: any) => [r.rule_id, ruleScheduleSetting(r)] as const;
  const settings = new Map([s({ rule_id: 'STATE', schedule_replaces_rule_ids: ['NATION'] }), s({ rule_id: 'FORM', schedule_excluded_reason: 'variety_already_chosen' }), s({ rule_id: 'DRIP', irrigation_method_applicable: ['drip'] }), s({ rule_id: 'ALL', irrigation_method_applicable: ['ALL'] })]);
  const rules = ['STATE', 'NATION', 'FORM', 'DRIP', 'ALL', 'PLAIN'].map((rule_id) => ({ rule_id }));
  it('places the nearer rule, and leaves out answered questions and other water systems', () => {
    const r = rulesForSchedule(rules, settings, 'furrow');
    expect(r.rules.map((x) => x.rule_id)).toEqual(['STATE', 'ALL', 'PLAIN']); expect(r.leftOut).toEqual(['NATION', 'FORM', 'DRIP']);
  });
  it('keeps the nationwide rule where the state rule does not apply', () => {
    expect(rulesForSchedule([{ rule_id: 'NATION' }], settings, 'furrow').rules).toHaveLength(1);
  });
  it('never hides a rule because the water system is unknown', () => {
    expect(rulesForSchedule(rules, settings, null).rules.map((x) => x.rule_id)).toContain('DRIP');
  });
});

const stage = (id: string, name: string, from: number, to: number, clock = 'sowing'): any => ({ id, stage_code: `C_${name.toUpperCase()}`, growth_stage: name, das_min: from, das_max: to, clock_reference: clock, das_reference: clock, gdd_min: null });
const stages = [stage('l', 'land_preparation', -45, -15), stage('p', 'pre_planting', -15, 0), stage('i', 'post_irrigation', 0, 3), stage('q', 'planting', 0, 5), stage('g', 'germination', 0, 59), stage('t', 'tillering', 60, 179), stage('h', 'harvest', 360, 390), stage('x', 'post_harvest', 361, 376)];

describe('stages and days', () => {
  it('reads a stage name exactly before by suffix', () => {
    expect(stagesNamed(stages, ['planting']).map((s) => s.id)).toEqual(['q']);
    expect(stagesNamed(stages, ['harvest']).map((s) => s.id)).toEqual(['h']);
  });
  it('puts the planting day on the planting stage', () => { expect(stageForDas(stages, 0, null)?.id).toBe('q'); expect(stageForDas(stages, 42, null)?.id).toBe('g'); });
  it('reads priority on its 1-10 scale', () => { expect([10, 7, 4, 2].map(priorityFromRule)).toEqual(['critical', 'high', 'medium', 'low']); });
});

describe('manure and drip fertilizer', () => {
  const fert: any = { provenance: { table: 'f' }, manure: { tPerHa: 20, note: 'Half and half.' }, cultivation_context: 'suru', basis: 'x', fertigation: { source: 's', periods: [{ week_from: 1, week_to: 4, doses: 4, N: 12, P2O5: 3.6, K2O: 3.6 }, { week_from: 21, week_to: 26, doses: 6, N: 0, P2O5: 0, K2O: 14.8 }] } };
  it('works out the manure for the field', () => {
    const t = manureTask(fert, stages, (_s, d) => d, 0.4, 1)!;
    expect(t.task_description).toContain('8 tonnes'); expect(t.days_from_sowing).toBe(-45);
  });
  it('gives the printed weekly doses and nothing for a nutrient that is not printed', () => {
    const r = fertigationTasks(fert, stages, stageForDas, 0, null, 2)!;
    expect(r.totals).toEqual({ n: 24, p: 7.2, k: 36.8 }); expect(r.doses).toBe(10);
    expect(r.tasks.filter((t) => t.days_from_sowing === 140).map((t) => t.nutrient)).toEqual(['K']);
    expect(r.tasks[0].task_description).toContain('6 kg of Nitrogen (N) once a week for 4 weeks (24 kg in all)');
  });
});

describe('words on the card', () => {
  it('says planting for setts and sowing for seed', () => {
    const t = card({ task_description: 'Walk the field once a week from DAS 60 to 179.' });
    expect(labelPlantingClock([t], 'seed', false)).toBe(0); labelPlantingClock([t], 'sett', false);
    expect(t.task_description).toBe('Walk the field once a week from 60 to 179 days after planting.');
  });
  it('says "harvest date not verified" once, on the harvest card', () => {
    const order: any = [{ rank: 1, from: 360, to: 390, stage: stages[6] }, { rank: 2, from: 361, to: 376, stage: stages[7] }];
    const h = card({ task_type: 'harvest', stage_uuid: 'h', task_description: 'Window: DAS 360 to 390 (harvest).' }), p = card({ task_type: 'post_harvest', stage_uuid: 'x', task_description: 'Window: DAS 361 to 376 (post harvest).' });
    markTimingConfidence([h, p], order, false, new Set(['h', 'x']));
    expect(h.task_description).toBe(HARVEST_REVIEW_LINE); expect(p.task_description).toBe(AFTER_HARVEST_LINE);
  });
});

describe('ratoon', () => {
  it('asks for no seed and counts from the cut', async () => {
    const { establishmentDescription } = await import('../../supabase/functions/ai-smart-schedule/generator/establishment-text');
    expect(establishmentDescription({ cropLabel: 'C', cropCode: 'c', varietyName: null, stageLabel: null, seedKg: null, areaAcres: 1, regrowsFromStubble: true })).toContain('no seed is needed');
    const t = card({ task_description: 'Walk the field once a week from DAS 36 to 90.' });
    labelPlantingClock([t], 'ratoon_stubble', false);
    expect(t.task_description).toContain('36 to 90 days after the earlier crop was cut');
  });
});

describe('a university depth printed in lakh litres per acre', () => {
  it('gives those litres for the field, and the depth to one decimal', () => {
    // 3 and 4 lakh litres on one acre are 74.13 and 98.84 mm
    const c = ctx({ areaAcres: 0.875 }); const w = waterForStage(c, seasonWater(c), 60, 179, { min: 74.13, max: 98.84 });
    expect(w.litres).toEqual({ min: 262500, max: 350000 });
    expect(w.lines[0]).toContain('water 7.4 to 9.9 cm deep');
  });
});
