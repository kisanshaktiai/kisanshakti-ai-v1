import { beforeEach, describe, expect, it } from 'vitest';
import { daysUntil, nextPlanStep, nextServiceTask, readLandPlan, saveLandPlan, serviceForTask, type LandPlan } from '../landPlan';

const plan: LandPlan = { choice: 'new_crop', scheduleId: null, plantOn: null, done: [], savedOn: '2026-12-30' };
const rows = [
  { task_type: 'irrigation', category_code: 'WATER', sort_order: 10 },
  { task_type: 'harvest', category_code: 'CUTTING', sort_order: 10 },
  { task_type: 'harvest', category_code: 'CART', sort_order: 20 },
];
const task = (id: string, type: string, day: string, status = 'pending') => ({ id, task_name: id, task_type: type, task_date: day, status });

describe('the answer about a land between two crops', () => {
  beforeEach(() => localStorage.clear());

  it('holds on a free land, for that farmer and that land only', () => {
    saveLandPlan('f-1', 'land-1', plan);
    expect(readLandPlan('f-1', 'land-1', null, '2027-01-02')).toEqual(plan);
    expect(readLandPlan('f-1', 'land-2', null, '2027-01-02')).toBeNull();
    expect(readLandPlan('f-2', 'land-1', null, '2027-01-02')).toBeNull();
  });
  it('ends when the land gets a new crop schedule', () => {
    saveLandPlan('f-1', 'land-1', plan);
    expect(readLandPlan('f-1', 'land-1', 's-2', '2027-01-02')).toBeNull();
  });
  it('given before the harvest, it still holds after it', () => {
    saveLandPlan('f-1', 'land-1', { ...plan, scheduleId: 's-1' });
    expect(readLandPlan('f-1', 'land-1', 's-1', '2027-01-02')?.choice).toBe('new_crop');
    expect(readLandPlan('f-1', 'land-1', null, '2027-01-20')?.choice).toBe('new_crop');
  });
  it('is asked again after half a year, and a broken store is no answer', () => {
    saveLandPlan('f-1', 'land-1', plan);
    expect(readLandPlan('f-1', 'land-1', null, '2027-08-01')).toBeNull();
    localStorage.setItem('ks_land_plans:f-1', '{oops');
    expect(readLandPlan('f-1', 'land-1', null, '2027-01-02')).toBeNull();
  });
  it('the next work is the first one not ticked', () => {
    expect(nextPlanStep(plan)?.key).toBe('residue');
    expect(nextPlanStep({ ...plan, done: ['residue', 'soil_test'] })?.key).toBe('manure');
    expect(nextPlanStep({ ...plan, choice: 'rest', done: ['residue', 'soil_test', 'tillage'] })).toBeNull();
  });
});

describe('the next work of a standing crop', () => {
  it('is the earliest unfinished task from today on that a service helps with', () => {
    const tasks = [task('look', 'monitoring', '2026-12-31'), task('later', 'irrigation', '2027-01-09'), task('soon', 'irrigation', '2027-01-04'), task('done', 'irrigation', '2027-01-01', 'completed')];
    expect(nextServiceTask(tasks, rows, '2026-12-30')?.id).toBe('soon');
  });
  it('a harvest whose day has passed is still due; other passed work is not shown', () => {
    expect(nextServiceTask([task('water', 'irrigation', '2026-12-01')], rows, '2026-12-30')).toBeNull();
    expect(nextServiceTask([task('water', 'irrigation', '2026-12-01'), task('cut', 'harvest', '2026-12-20')], rows, '2026-12-30')?.id).toBe('cut');
  });
  it('help leads to the service that has someone near, else to the first one', () => {
    const categories = [{ code: 'CUTTING', parent_code: null }, { code: 'CART', parent_code: 'MOVING' }];
    expect(serviceForTask('harvest', rows, categories, () => 0)).toEqual({ family: 'CUTTING' });
    expect(serviceForTask('harvest', rows, categories, (f) => (f === 'MOVING' ? 1 : 0))).toEqual({ family: 'MOVING', category: 'CART' });
    expect(serviceForTask('unknown', rows, categories, () => 1)).toBeNull();
  });
  it('counts whole days', () => {
    expect(daysUntil('2027-01-04', '2026-12-30')).toBe(5);
    expect(daysUntil('2026-12-28', '2026-12-30')).toBe(-2);
  });
});
