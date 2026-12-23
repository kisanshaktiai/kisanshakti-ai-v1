import { describe, expect, it } from 'vitest';
import { formFromRow, modeOf, patchFromForm, type IrrigationForm } from './irrigationSetupForm';

const blank = (mode: IrrigationForm['mode']): IrrigationForm => formFromRow(null, mode);

describe('irrigation system form', () => {
  it('reads the way of delivering water from the saved fields', () => {
    expect(modeOf(null)).toBe('open');
    expect(modeOf({ measured_fill_volume_l: 200, measured_fill_seconds: 40 })).toBe('open');
    expect(modeOf({ emitter_discharge_lph: 4, emitter_count: 5000 })).toBe('emitters');
    expect(modeOf({ pipe_discharge_lph_per_m: 50, lateral_total_length_m: 200 })).toBe('rain_pipe');
    expect(modeOf({ lateral_total_length_m: 200 })).toBe('rain_pipe');
  });

  it('stores a dripper gap in cm and a lateral gap in feet as metres, and shows them back unchanged', () => {
    const result = patchFromForm({ ...blank('emitters'), emitterLph: '4', emitterGapCm: '40', lateralGapFt: '4.5' });
    if (!('patch' in result)) throw new Error('expected a patch');
    expect(result.patch.emitter_spacing_m).toBe(0.4);
    expect(result.patch.lateral_spacing_m).toBe(1.3716);
    const back = formFromRow(result.patch as never);
    expect(back.emitterGapCm).toBe('40');
    expect(back.lateralGapFt).toBe('4.5');
    expect(back.mode).toBe('emitters');
  });

  it('clears the boxes of the other ways of delivering water', () => {
    const result = patchFromForm({ ...blank('open'), emitterLph: '4', pipeLengthM: '200', drumLitres: '200', drumSeconds: '40' });
    if (!('patch' in result)) throw new Error('expected a patch');
    expect(result.patch.emitter_discharge_lph).toBeNull();
    expect(result.patch.lateral_total_length_m).toBeNull();
    expect(result.patch.measured_fill_volume_l).toBe(200);
    expect(result.patch.measured_fill_seconds).toBe(40);
  });

  it('an empty box is saved as empty, never as zero', () => {
    const result = patchFromForm(blank('emitters'));
    if (!('patch' in result)) throw new Error('expected a patch');
    expect(Object.values(result.patch).every((v) => v === null)).toBe(true);
  });

  it('names the boxes that hold an unusable value', () => {
    expect(patchFromForm({ ...blank('emitters'), emitterLph: 'four', emitterCount: '10.5', powerHours: '30' }))
      .toEqual({ badFields: ['emitterLph', 'emitterCount', 'powerHours'] });
    expect(patchFromForm({ ...blank('emitters'), emitterLph: '0' })).toEqual({ badFields: ['emitterLph'] });
    expect(patchFromForm({ ...blank('emitters'), emitterLph: '-2' })).toEqual({ badFields: ['emitterLph'] });
  });

  it('accepts a comma as the decimal mark', () => {
    const result = patchFromForm({ ...blank('open'), plateLps: '6,5' });
    if (!('patch' in result)) throw new Error('expected a patch');
    expect(result.patch.pump_rated_discharge_lps).toBe(6.5);
  });
});
