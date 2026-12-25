import { describe, expect, it } from 'vitest';
import { buildDiary, buildFieldYear, harvestDateOf, jobOf, previousCropOf, type TaskLite } from '../fieldYear';

const task = (id: string, task_date: string, o: Partial<TaskLite> = {}): TaskLite => ({ id, task_name: id, task_type: 'monitoring', status: 'pending', task_date, priority: 'low', ...o });
const today = '2026-12-26';

describe('harvest date (cases from the live schedules)', () => {
  it('takes the schedule date first, a harvest task only when there is none', () => {
    const tasks = [task('h', '2027-04-24', { task_type: 'harvest' })];
    expect(harvestDateOf(null, tasks, '2026-11-30')).toBe('2027-04-24');
    // sugarcane: planted Dec 2025, schedule says Dec 2026, its harvest task says May 2026
    expect(harvestDateOf('2026-12-30', [task('h', '2026-05-04', { task_type: 'harvest' })], '2025-12-30')).toBe('2026-12-30');
  });
  it('never uses a date before sowing', () => { expect(harvestDateOf('2026-05-01', [], '2026-11-30')).toBeNull(); });
});

describe('the crop before', () => {
  it('is left out when its harvest is after the present crop was sown', () => {
    expect(previousCropOf({ previous_crop: 'X', last_harvest_date: '2026-01-01' }, '2025-12-11', today)).toBeNull();
    expect(previousCropOf({ previous_crop: 'X', last_harvest_date: '2026-11-27' }, '2026-11-30', today)?.harvested).toBe('2026-11-27');
  });
});

describe('the year circle', () => {
  it('ends with the harvest month and has today and the crop before on it', () => {
    const y = buildFieldYear({ today, sowing: '2026-11-30', harvest: '2027-04-24', previousHarvest: '2026-11-27' });
    expect(y.months[0]).toBe('2026-05-01'); expect(y.months[11]).toBe('2027-04-01');
    expect(y.previousEnd!).toBeLessThan(y.crop!.from); expect(y.crop!.from).toBeLessThan(y.crop!.to); expect(y.crop!.to).toBeLessThan(y.crop!.due!);
    expect(y.crop!.late).toBe(false);
  });
  it('a crop longer than a year fills the circle up to today and never leaves it', () => {
    const y = buildFieldYear({ today, sowing: '2025-12-11', harvest: '2026-12-11', previousHarvest: null });
    expect(y.crop!.from).toBe(0); expect(y.crop!.late).toBe(true); expect(y.crop!.due!).toBeLessThan(y.todayAt); expect(y.todayAt).toBeLessThanOrEqual(360);
  });
  it('without a crop shows only today and the last harvest when it is within the year', () => {
    expect(buildFieldYear({ today, sowing: null, harvest: null, previousHarvest: '2026-04-25' })).toMatchObject({ crop: null });
    expect(buildFieldYear({ today, sowing: null, harvest: null, previousHarvest: '2024-02-24' }).previousEnd).toBeNull();
  });
});

describe('the job to show', () => {
  it('today first, then the newest unfinished one of the last week, the important one of a day first', () => {
    const tasks = [task('old', '2026-12-18', { priority: 'high' }), task('look', '2026-12-25'), task('urea', '2026-12-25', { priority: 'high' }), task('water', '2027-01-15', { priority: 'high' })];
    expect(jobOf(tasks, today)).toMatchObject({ job: { id: 'urea' }, daysLate: 1, next: { id: 'water' } });
    expect(jobOf([...tasks, task('now', today)], today)).toMatchObject({ job: { id: 'now' }, daysLate: 0 });
  });
  it('does not bring up work from weeks ago, or finished work', () => {
    expect(jobOf([task('a', '2026-11-30'), task('b', today, { status: 'completed' })], today)).toEqual({ job: null, daysLate: 0, next: null });
  });
});

describe('the diary', () => {
  const base = { today, hasCrop: true, sowing: '2026-11-30', transplant: null, harvest: '2027-04-24', previous: { name: 'Rice', harvested: '2026-11-27' }, tasks: [task('done', '2026-12-10', { status: 'completed', completed_at: '2026-12-11T05:00:00Z' }), task('open', '2026-12-18')], next: task('water', '2027-01-15'), satellite: '2026-12-24', photos: ['2026-12-20T01:00:00Z', '2026-12-20T03:00:00Z'], added: '2026-08-18T08:01:35Z' };
  it('runs from harvest down to the day the field was added, and calls nothing done that is not', () => {
    const d = buildDiary(base);
    expect(d.ahead.map((x) => x.kind)).toEqual(['harvest_due', 'task_next']);
    expect(d.past.map((x) => `${x.kind} ${x.date}`)).toEqual(['satellite 2026-12-24', 'photo 2026-12-20', 'task_done 2026-12-11', 'sown 2026-11-30', 'harvested 2026-11-27', 'added 2026-08-18']);
  });
  it('without a crop leaves out sowing and harvest', () => { expect(buildDiary({ ...base, hasCrop: false, next: null, tasks: [] }).past.map((x) => x.kind)).toEqual(['satellite', 'photo', 'harvested', 'added']); });
});
