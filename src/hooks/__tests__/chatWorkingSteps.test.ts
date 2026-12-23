import { describe, it, expect } from 'vitest';
import { cleanWorkingSteps, mergeWorkingStep, type WorkingStep } from '../useChatWorkingSteps';

describe('chat working steps', () => {
  it('adds steps in the order they come and closes the earlier one', () => {
    let list: WorkingStep[] = [];
    list = mergeWorkingStep(list, { key: 'understand', state: 'start' });
    list = mergeWorkingStep(list, { key: 'weather', state: 'start' });
    expect(list).toEqual([{ key: 'understand', state: 'done' }, { key: 'weather', state: 'start' }]);
  });

  it('keeps the step in hand when a finished step arrives late', () => {
    let list: WorkingStep[] = [];
    list = mergeWorkingStep(list, { key: 'land', state: 'done' });
    list = mergeWorkingStep(list, { key: 'understand', state: 'start' });
    list = mergeWorkingStep(list, { key: 'weather', state: 'done' });
    expect(list.find((s) => s.key === 'understand')?.state).toBe('start');
    expect(list.filter((s) => s.state === 'done').map((s) => s.key)).toEqual(['land', 'weather']);
  });

  it('updates a step with the same key and keeps its place', () => {
    let list: WorkingStep[] = [{ key: 'land', state: 'start' }, { key: 'weather', state: 'start' }];
    list = mergeWorkingStep(list, { key: 'land', state: 'done', detail: ' 1.02 acre ' });
    expect(list[0]).toEqual({ key: 'land', state: 'done', detail: '1.02 acre' });
    expect(list).toHaveLength(2);
  });

  it('ignores events that are not well formed', () => {
    const list: WorkingStep[] = [{ key: 'land', state: 'done' }];
    for (const bad of [null, 'x', {}, { key: 5 }, { key: 'Bad Key' }, { key: '<b>' }]) {
      expect(mergeWorkingStep(list, bad)).toBe(list);
    }
  });

  it('cuts long detail text and never holds more than 12 steps', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ key: `s${i}`, state: 'done', detail: 'x'.repeat(200) }));
    const clean = cleanWorkingSteps(many);
    expect(clean).toHaveLength(12);
    expect(clean[0].detail).toHaveLength(80);
    let list: WorkingStep[] = clean;
    list = mergeWorkingStep(list, { key: 'extra', state: 'start' });
    expect(list).toHaveLength(12);
  });

  it('reads a stored list, dropping repeats and bad rows', () => {
    expect(cleanWorkingSteps([{ key: 'land' }, { key: 'land' }, { nope: 1 }, { key: 'write', state: 'start' }]))
      .toEqual([{ key: 'land', state: 'done' }, { key: 'write', state: 'start' }]);
    expect(cleanWorkingSteps(undefined)).toEqual([]);
  });
});
