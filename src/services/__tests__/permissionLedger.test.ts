import { describe, it, expect, beforeEach } from 'vitest';
import {
  needsPermissionIntro, isPermissionIntroDone, markPermissionIntroDone,
  shouldShowPermissionIntro, PERMISSIONS_ONBOARDED_KEY,
} from '@/services/permissionLedger';

describe('permission intro is shown once per device', () => {
  beforeEach(() => localStorage.clear());

  it('is needed on a new device with unanswered permissions', () => {
    expect(needsPermissionIntro(false, ['prompt', 'prompt', 'prompt'])).toBe(true);
    expect(needsPermissionIntro(false, ['granted', null, 'granted'])).toBe(true);
  });

  it('is never needed again once the farmer has been through it', () => {
    expect(needsPermissionIntro(true, ['prompt', 'prompt', 'prompt'])).toBe(false);
  });

  it('is skipped when the system already holds an answer for every permission', () => {
    expect(needsPermissionIntro(false, ['granted', 'blocked', 'granted'])).toBe(false);
  });

  it('remembers the answer across app restarts', async () => {
    expect(await isPermissionIntroDone()).toBe(false);
    await markPermissionIntroDone();
    expect(localStorage.getItem(PERMISSIONS_ONBOARDED_KEY)).toBe('true');
    expect(await isPermissionIntroDone()).toBe(true);
    expect(await shouldShowPermissionIntro()).toBe(false);
  });
});
