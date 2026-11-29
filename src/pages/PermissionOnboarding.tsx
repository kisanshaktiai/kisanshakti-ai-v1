/**
 * PermissionOnboarding - Single-page permission center.
 * Shows Location, Microphone, Camera as toggles. Each toggle triggers the
 * native OS permission prompt (via Capacitor on device, Web APIs in browser),
 * persists the granted/denied state to Capacitor Preferences + localStorage,
 * and offers a "Open Settings" path when a permission is blocked.
 */

import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, Mic, Camera, Volume2, Settings as SettingsIcon, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useTranslation } from 'react-i18next';
import { useTextToSpeech } from '@/hooks/useTextToSpeech';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { Camera as CapCamera } from '@capacitor/camera';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import { Preferences } from '@capacitor/preferences';
import { App as CapApp } from '@capacitor/app';
import { toast } from '@/hooks/use-toast';
import { EntryFrame, ENTRY_PRIMARY } from '@/living/EntryFrame';

const STORAGE_KEY = 'ks_permissions_onboarded';
const PREF_KEY = 'ks_permissions_state';

type PermKey = 'location' | 'microphone' | 'camera';
type PermState = 'granted' | 'denied' | 'prompt' | 'blocked';

interface PermItem {
  key: PermKey;
  icon: typeof MapPin;
  titleKey: string;
  titleFallback: string;
  bodyKey: string;
  bodyFallback: string;
  /** What the Listen button reads out, in the farmer's language. */
  sayKey: string;
}

const ITEMS: PermItem[] = [
  {
    key: 'location',
    icon: MapPin,
    titleKey: 'perm.location.title',
    titleFallback: 'Location',
    bodyKey: 'perm.location.body',
    sayKey: 'perm.location.say',
    bodyFallback: 'For accurate weather, mandi prices and village-level advice.',
  },
  {
    key: 'microphone',
    icon: Mic,
    titleKey: 'perm.mic.title',
    titleFallback: 'Microphone',
    bodyKey: 'perm.mic.body',
    sayKey: 'perm.mic.say',
    bodyFallback: 'Talk to the app in your own language to ask farming questions.',
  },
  {
    key: 'camera',
    icon: Camera,
    titleKey: 'perm.camera.title',
    titleFallback: 'Camera',
    bodyKey: 'perm.camera.body',
    sayKey: 'perm.camera.say',
    bodyFallback: 'Snap a crop photo to detect pests and diseases instantly.',
  },
];

// ────────────────────────────────────────────────────────────────────────────
// Persistence (Capacitor Preferences on native, localStorage everywhere)
// ────────────────────────────────────────────────────────────────────────────
async function loadStored(): Promise<Partial<Record<PermKey, PermState>>> {
  try {
    if (Capacitor.isNativePlatform()) {
      const { value } = await Preferences.get({ key: PREF_KEY });
      if (value) return JSON.parse(value);
    }
    const raw = localStorage.getItem(PREF_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

async function persist(state: Partial<Record<PermKey, PermState>>) {
  try {
    const json = JSON.stringify(state);
    localStorage.setItem(PREF_KEY, json);
    if (Capacitor.isNativePlatform()) {
      await Preferences.set({ key: PREF_KEY, value: json });
    }
  } catch {
    /* noop */
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Native + Web permission flows
// ────────────────────────────────────────────────────────────────────────────
const mapCapState = (s: string | undefined): PermState => {
  if (s === 'granted') return 'granted';
  if (s === 'denied') return 'blocked';
  if (s === 'prompt-with-rationale') return 'prompt';
  return 'prompt';
};

async function checkPermission(key: PermKey): Promise<PermState> {
  try {
    if (Capacitor.isNativePlatform()) {
      if (key === 'location') {
        const r = await Geolocation.checkPermissions();
        return mapCapState(r.location);
      }
      if (key === 'camera') {
        const r = await CapCamera.checkPermissions();
        return mapCapState(r.camera);
      }
      if (key === 'microphone') {
        const r = await SpeechRecognition.checkPermissions();
        return mapCapState((r as any).speechRecognition);
      }
    }
    // Web
    if (key === 'location' && 'permissions' in navigator) {
      const r = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
      return r.state as PermState;
    }
    if ((key === 'camera' || key === 'microphone') && 'permissions' in navigator) {
      try {
        const name = key === 'camera' ? 'camera' : 'microphone';
        const r = await navigator.permissions.query({ name: name as PermissionName });
        return r.state as PermState;
      } catch { /* unsupported */ }
    }
  } catch { /* noop */ }
  return 'prompt';
}

async function requestPermission(key: PermKey): Promise<PermState> {
  try {
    if (Capacitor.isNativePlatform()) {
      if (key === 'location') {
        const r = await Geolocation.requestPermissions({ permissions: ['location'] });
        return mapCapState(r.location);
      }
      if (key === 'camera') {
        const r = await CapCamera.requestPermissions({ permissions: ['camera'] });
        return mapCapState(r.camera);
      }
      if (key === 'microphone') {
        const r = await SpeechRecognition.requestPermissions();
        return mapCapState((r as any).speechRecognition);
      }
    }
    // Web fallbacks
    if (key === 'location') {
      return await new Promise<PermState>((resolve) => {
        navigator.geolocation.getCurrentPosition(
          () => resolve('granted'),
          (e) => resolve(e.code === 1 ? 'blocked' : 'denied'),
          { timeout: 10000 }
        );
      });
    }
    if (key === 'camera') {
      const s = await navigator.mediaDevices.getUserMedia({ video: true });
      s.getTracks().forEach((t) => t.stop());
      return 'granted';
    }
    if (key === 'microphone') {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      s.getTracks().forEach((t) => t.stop());
      return 'granted';
    }
  } catch (e: any) {
    if (e?.name === 'NotAllowedError') return 'blocked';
    return 'denied';
  }
  return 'denied';
}

async function openNativeSettings() {
  if (Capacitor.isNativePlatform()) {
    try {
      const url = Capacitor.getPlatform() === 'ios' ? 'app-settings:' : 'package:';
      // openUrl is available at runtime on @capacitor/app; types may lag
      await (CapApp as any).openUrl?.({ url });
      return;
    } catch { /* noop */ }
  }
  toast({
    title: 'Open phone Settings',
    description: 'Open your phone Settings → Apps → KisanShakti → Permissions.',
  });
}

// ────────────────────────────────────────────────────────────────────────────
// Component
// ────────────────────────────────────────────────────────────────────────────
export default function PermissionOnboarding() {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const lang = (i18n.language || 'en').split('-')[0];
  const { speak, stop } = useTextToSpeech({ language: lang });

  const [states, setStates] = useState<Record<PermKey, PermState>>({
    location: 'prompt',
    microphone: 'prompt',
    camera: 'prompt',
  });
  const [busy, setBusy] = useState<PermKey | null>(null);

  // Initial load: merge live OS state with stored state
  useEffect(() => {
    (async () => {
      const stored = await loadStored();
      const live = await Promise.all(ITEMS.map((i) => checkPermission(i.key)));
      const next: Record<PermKey, PermState> = {
        location: live[0] || stored.location || 'prompt',
        microphone: live[1] || stored.microphone || 'prompt',
        camera: live[2] || stored.camera || 'prompt',
      };
      setStates(next);
      persist(next);
    })();
  }, []);

  const handleToggle = useCallback(
    async (item: PermItem) => {
      const current = states[item.key];
      setBusy(item.key);

      // If blocked at OS level, route to settings
      if (current === 'blocked') {
        await openNativeSettings();
        setBusy(null);
        return;
      }

      // If granted, nothing to revoke from inside the app — guide to settings
      if (current === 'granted') {
        toast({
          title: t('perm.alreadyOn', 'Already enabled'),
          description: t(
            'perm.revokeHint',
            'To turn this off, use your phone Settings → Apps → KisanShakti.'
          ),
        });
        setBusy(null);
        return;
      }

      const next = await requestPermission(item.key);
      const updated = { ...states, [item.key]: next };
      setStates(updated);
      await persist(updated);

      if (next === 'granted') {
        toast({
          title: t('perm.granted', 'Permission granted'),
          description: t(item.titleKey, item.titleFallback),
        });
      } else if (next === 'blocked') {
        toast({
          title: t('perm.blocked', 'Permission blocked'),
          description: t('perm.openSettingsHint', 'Open phone Settings to enable it.'),
          variant: 'destructive',
        });
      }
      setBusy(null);
    },
    [states, t]
  );

  const finish = () => {
    localStorage.setItem(STORAGE_KEY, 'true');
    stop();
    navigate('/auth', { replace: true });
  };

  return (
    <EntryFrame
      icon={ShieldCheck}
      title={t('perm.center.title', 'App Permissions')}
      subtitle={t('perm.center.subtitle', 'Turn on what you need. Change any time in Settings.')}
      footer={(
        <Button onClick={finish} className={ENTRY_PRIMARY}>
          {t('perm.continue', 'Continue')}
        </Button>
      )}
    >
      <ul className="space-y-3">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const state = states[item.key];
          const isOn = state === 'granted';
          const isBlocked = state === 'blocked';
          const narration = t(item.sayKey, item.bodyFallback);

          return (
            <li
              key={item.key}
              className={`rounded-2xl border-2 p-4 ${isOn ? 'border-primary/40 bg-primary/5' : 'border-border bg-background'}`}
            >
              <div className="flex items-center gap-3">
                <span
                  className={`grid h-12 w-12 shrink-0 place-items-center rounded-[32%] ${
                    isOn ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                  }`}
                >
                  <Icon className="w-6 h-6" aria-hidden="true" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-lg font-semibold text-foreground">
                    {t(item.titleKey, item.titleFallback)}
                  </span>
                  <span
                    className={`block text-sm font-medium ${
                      isOn ? 'text-primary' : isBlocked ? 'text-destructive' : 'text-muted-foreground'
                    }`}
                  >
                    {isOn
                      ? t('perm.status.on', 'On')
                      : isBlocked
                        ? t('perm.status.blocked', 'Blocked')
                        : t('perm.status.off', 'Off')}
                  </span>
                </span>
                {/* The switch keeps its size; the label around it gives the thumb a full-height target. */}
                <label className="grid min-h-[48px] min-w-[56px] shrink-0 place-items-center">
                  <Switch
                    checked={isOn}
                    disabled={busy === item.key}
                    onCheckedChange={() => handleToggle(item)}
                    aria-label={t(item.titleKey, item.titleFallback)}
                  />
                </label>
              </div>

              <p className="mt-3 text-base text-muted-foreground leading-snug">
                {t(item.bodyKey, item.bodyFallback)}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => speak(narration)}
                  className="h-11 rounded-full px-4 text-base gap-2"
                >
                  <Volume2 className="w-5 h-5" aria-hidden="true" />
                  {t('common.listen', 'Listen')}
                </Button>

                {isBlocked && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={openNativeSettings}
                    className="h-11 rounded-full px-4 text-base gap-2 border-destructive/40 text-destructive"
                  >
                    <SettingsIcon className="w-5 h-5" aria-hidden="true" />
                    {t('perm.openSettings', 'Open Settings')}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <p className="text-sm text-center text-muted-foreground">
        {Capacitor.isNativePlatform()
          ? t('perm.nativeNote', 'You can change this any time in phone Settings.')
          : t('perm.webNote', 'You can change this any time in your browser settings.')}
      </p>
    </EntryFrame>
  );
}
