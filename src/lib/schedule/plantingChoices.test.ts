import { describe, expect, it } from 'vitest';
import { getPlantingChoices, groupPlantingChoices, type CropMethodMaster, type CropStageEvidence } from './cultivationMethod';

const m = (method_code: string, nursery = false, parent: string | null = null, clock = 'sowing'): CropMethodMaster => ({
  method_code, method_name_en: method_code, method_name_hi: null, method_name_mr: null, requires_nursery: nursery, is_active: true,
  parent_method_code: parent, field_clock_reference: clock, propagation_material: 'seed' });
const s = (cultivation_method: string | null, stage_code: string, das_min: number, das_max: number, das_reference = 'sowing', crop_cycle: string | null = 'universal'): CropStageEvidence =>
  ({ cultivation_method, stage_code, growth_stage: null, das_min, das_max, das_reference, crop_cycle });
const link = (method_code: string, is_primary = false) => ({ method_code, is_primary });

describe('getPlantingChoices', () => {
  // the shape of a crop with two cycles: each method belongs to one cycle, one method has no calendar at all
  const master = [m('cut', false, null, 'planting'), m('chip', true, null, 'transplanting'), m('regrow', false, null, 'ratoon_initiation'), m('lab', true)];
  const stages = [s('cut', 'X_HARVEST', 340, 390, 'planting', 'plant'), s('chip', 'X_NURSERY', 0, 35, 'nursery_sowing', 'plant'), s('chip', 'X_BC_HARVEST', 330, 390, 'transplanting', 'plant'),
    s('regrow', 'X_RATOON_HARVEST', 330, 365, 'ratoon_initiation', 'ratoon')];
  const choices = getPlantingChoices(master, [link('chip'), link('cut', true), link('lab'), link('regrow')], stages);

  it('puts cycles and methods in one list and leaves out a method without a full calendar', () => {
    expect(choices.map((c) => c.key)).toEqual(['plant:cut', 'plant:chip', 'ratoon:regrow']);
    expect(choices.map((c) => c.clockReference)).toEqual(['planting', 'transplanting', 'ratoon_initiation']);
  });
  it('takes the nursery days and the calendar length from the stage rows', () => {
    expect(choices[1].nurseryDays).toBe(35);
    expect(choices[0].nurseryDays).toBeNull();
    expect(choices[0].lastDay).toBe(390);
  });
  it('asks three choices as they are', () => expect(groupPlantingChoices(choices)).toBeNull());

  it('a crop with many methods is asked in two groups; a child method uses its parent calendar', () => {
    const many = getPlantingChoices([m('tp', true, null, 'transplanting'), m('tp_machine', true, 'tp', 'transplanting'), m('seed'), m('seed_dry', false, 'seed')],
      [link('tp', true), link('tp_machine'), link('seed'), link('seed_dry')],
      [s('tp', 'Y_NURSERY', 0, 24, 'nursery_sowing'), s('tp', 'Y_LAND_PREPARATION', 15, 30, 'nursery_sowing'), s('tp', 'Y_HARVEST', 90, 120, 'transplanting'), s('seed', 'Y_HARVEST_D', 110, 140)]);
    const g = groupPlantingChoices(many);
    expect(g?.nursery.map((c) => c.code)).toEqual(['tp', 'tp_machine']);
    expect(g?.direct.map((c) => c.code)).toEqual(['seed', 'seed_dry']);
    // the row that starts on the sowing day is the nursery; field preparation later in that time is not
    // (and a method that borrows this calendar does not claim its nursery days)
    expect(g?.nursery.map((c) => c.nurseryDays)).toEqual([24, null]);
    expect(many[0].cycle).toBe('');
  });
  it('a management system is not asked as a way to plant', () => {
    const care = { ...m('system', true, 'tp', 'transplanting'), method_class: 'management_system' };
    const c = getPlantingChoices([m('tp', true, null, 'transplanting'), care], [link('tp', true), link('system')], [s('tp', 'Y_HARVEST', 90, 120, 'transplanting')]);
    expect(c.map((x) => x.code)).toEqual(['tp']);
  });
  it('a crop with no stage rows has no choice', () => expect(getPlantingChoices([m('seed')], [link('seed')], [])).toEqual([]));
});
