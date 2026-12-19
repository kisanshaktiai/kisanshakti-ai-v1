import { beforeEach, describe, expect, it } from 'vitest';
import type { CurrentWeatherAlert } from '@/stores/weatherStore';
import {
  displayDistrict, imdAlertKey, imdAlertLevel, imdAlertTypes, isPopupAlert, markImdAlertSeen, wasImdAlertSeen,
} from './imdAlert';

const now = new Date('2026-12-20T06:00:00Z');
const alert = (over: Partial<CurrentWeatherAlert> = {}): CurrentWeatherAlert => ({
  provider: 'IMD', district: 'KOLHAPUR', alert_types: ['THUNDERSTORM'], severity: 'moderate',
  color_code: 3, valid_from: '2026-12-20T03:00:00.000Z', valid_to: '2026-12-21T03:00:00.000Z', ...over,
});

describe('IMD alert popup rules', () => {
  beforeEach(() => localStorage.clear());

  it('pops up red, orange and yellow warnings', () => {
    expect(imdAlertLevel(alert({ color_code: 1 }))).toBe('red');
    expect(imdAlertLevel(alert({ color_code: 2 }))).toBe('orange');
    expect(isPopupAlert(alert(), now)).toBe(true);
  });

  it('does not pop up green, unknown colour, no hazard, ended or non-IMD alerts', () => {
    expect(isPopupAlert(alert({ color_code: 4 }), now)).toBe(false);
    expect(isPopupAlert(alert({ color_code: null }), now)).toBe(false);
    expect(isPopupAlert(alert({ alert_types: ['NO_WARNING'] }), now)).toBe(false);
    expect(isPopupAlert(alert({ valid_to: '2026-12-20T05:00:00.000Z' }), now)).toBe(false);
    expect(isPopupAlert(alert({ provider: 'OTHER' }), now)).toBe(false);
    expect(isPopupAlert(null, now)).toBe(false);
  });

  it('drops NO_WARNING from the hazards shown', () => {
    expect(imdAlertTypes(alert({ alert_types: ['NO_WARNING', 'HEAVY_RAIN'] }))).toEqual(['HEAVY_RAIN']);
  });

  it('shows a closed warning once, but again when it changes', () => {
    const a = alert();
    expect(wasImdAlertSeen(a)).toBe(false);
    markImdAlertSeen(a, now);
    expect(wasImdAlertSeen(a)).toBe(true);
    expect(wasImdAlertSeen(alert({ color_code: 2 }))).toBe(false);
    expect(wasImdAlertSeen(alert({ alert_types: ['THUNDERSTORM', 'HAILSTORM'] }))).toBe(false);
    expect(imdAlertKey(alert({ alert_types: ['HAILSTORM', 'THUNDERSTORM'] })))
      .toBe(imdAlertKey(alert({ alert_types: ['THUNDERSTORM', 'HAILSTORM'] })));
  });

  it('forgets warnings that have ended', () => {
    markImdAlertSeen(alert({ valid_to: '2026-12-20T05:00:00.000Z' }), new Date('2026-12-20T04:00:00Z'));
    markImdAlertSeen(alert(), now);
    const stored = JSON.parse(localStorage.getItem('ks_imd_alert_seen') ?? '{}');
    expect(Object.keys(stored)).toHaveLength(1);
  });

  it('shows the district as a name', () => {
    expect(displayDistrict('KOLHAPUR')).toBe('Kolhapur');
    expect(displayDistrict('NORTH GOA')).toBe('North Goa');
  });
});
