/**
 * permissionLedger — the device's durable record of the permission intro.
 *
 * Standard followed (Android/iOS guidance): the operating system owns the real
 * permission state; the app only remembers that the intro was already shown on
 * this device and never shows it again. Later requests happen in context, when
 * a feature needs the permission.
 *
 * The record is written to Capacitor Preferences on a phone (survives WebView
 * storage eviction) and mirrored to localStorage; a copy found in one store is
 * restored into the other. It is per device, not per farmer, so logout keeps it.
 */
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Geolocation } from '@capacitor/geolocation';
import { Camera as CapCamera } from '@capacitor/camera';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';

export const PERMISSIONS_ONBOARDED_KEY = 'ks_permissions_onboarded';
export const PERMISSIONS_STATE_KEY = 'ks_permissions_state';

export type PermKey = 'location' | 'microphone' | 'camera';
export type PermState = 'granted' | 'denied' | 'prompt' | 'blocked';
export const PERM_KEYS: PermKey[] = ['location', 'microphone', 'camera'];

const readLocal = (key: string): string | null => {
  try { return localStorage.getItem(key); } catch { return null; }
};
const writeLocal = (key: string, value: string) => {
  try { localStorage.setItem(key, value); } catch { /* storage unavailable */ }
};

async function read(key: string): Promise<string | null> {
  const local = readLocal(key);
  if (!Capacitor.isNativePlatform()) return local;
  try {
    const { value } = await Preferences.get({ key });
    if (value != null) {
      if (local !== value) writeLocal(key, value);
      return value;
    }
    // Only the WebView copy survived: restore the durable one.
    if (local != null) await Preferences.set({ key, value: local });
  } catch { /* plugin unavailable */ }
  return local;
}

async function write(key: string, value: string): Promise<void> {
  writeLocal(key, value);
  if (!Capacitor.isNativePlatform()) return;
  try { await Preferences.set({ key, value }); } catch { /* plugin unavailable */ }
}

export async function isPermissionIntroDone(): Promise<boolean> {
  return (await read(PERMISSIONS_ONBOARDED_KEY)) === 'true';
}

export function markPermissionIntroDone(): Promise<void> {
  return write(PERMISSIONS_ONBOARDED_KEY, 'true');
}

export async function loadPermissionStates(): Promise<Partial<Record<PermKey, PermState>>> {
  try {
    const raw = await read(PERMISSIONS_STATE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function savePermissionStates(state: Partial<Record<PermKey, PermState>>): Promise<void> {
  return write(PERMISSIONS_STATE_KEY, JSON.stringify(state));
}

export const mapCapState = (s: string | undefined): PermState =>
  s === 'granted' ? 'granted' : s === 'denied' ? 'blocked' : 'prompt';

/** Live operating-system state; null when this device cannot report it. */
export async function checkLivePermission(key: PermKey): Promise<PermState | null> {
  try {
    if (Capacitor.isNativePlatform()) {
      if (key === 'location') return mapCapState((await Geolocation.checkPermissions()).location);
      if (key === 'camera') return mapCapState((await CapCamera.checkPermissions()).camera);
      const r = await SpeechRecognition.checkPermissions();
      return mapCapState((r as { speechRecognition?: string }).speechRecognition);
    }
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      const name = key === 'location' ? 'geolocation' : key;
      const r = await navigator.permissions.query({ name: name as PermissionName });
      return r.state === 'denied' ? 'blocked' : (r.state as PermState);
    }
  } catch { /* this browser cannot report the permission */ }
  return null;
}

/**
 * The intro is needed only when it was never shown on this device AND the
 * system still has at least one permission the farmer has not answered.
 */
export function needsPermissionIntro(introDone: boolean, live: Array<PermState | null>): boolean {
  if (introDone) return false;
  return live.some((s) => s === null || s === 'prompt');
}

/** Decides the first-run route. Never blocks sign-in for longer than `timeoutMs`. */
export async function shouldShowPermissionIntro(timeoutMs = 1500): Promise<boolean> {
  if (await isPermissionIntroDone()) return false;
  const unknown = PERM_KEYS.map(() => null as PermState | null);
  const live = await Promise.race([
    Promise.all(PERM_KEYS.map(checkLivePermission)),
    new Promise<Array<PermState | null>>((resolve) => setTimeout(() => resolve(unknown), timeoutMs)),
  ]);
  const needed = needsPermissionIntro(false, live);
  // Everything already answered in system settings: record it so we never ask.
  if (!needed) await markPermissionIntroDone();
  return needed;
}
