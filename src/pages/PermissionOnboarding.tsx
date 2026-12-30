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
import { App as CapApp } from '@capacitor/app';
import { toast } from '@/hooks/use-toast';
import { EntryFrame, ENTRY_QUIET } from '@/living/EntryFrame';
import {
  checkLivePermission, loadPermissionStates, savePermissionStates, markPermissionIntroDone,
  mapCapState, type PermKey, type PermState,
} from '@/services/permissionLedger';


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
      const stored = await loadPermissionStates();
      const live = await Promise.all(ITEMS.map((i) => checkLivePermission(i.key)));
      // The system's answer wins; the saved one is used only where the device cannot report it.
      const next: Record<PermKey, PermState> = {
        location: live[0] ?? stored.location ?? 'prompt',
        microphone: live[1] ?? stored.microphone ?? 'prompt',
        camera: live[2] ?? stored.camera ?? 'prompt',
      };
      setStates(next);
      savePermissionStates(next);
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
      await savePermissionStates(updated);
      // An answered request counts as the intro being done, even if the app closes before Continue.
      await markPermissionIntroDone();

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

  const finish = async () => {
    await markPermissionIntroDone();
    stop();
    navigate('/auth', { replace: true });
  };

  return (
    <EntryFrame
      compact
      icon={ShieldCheck}
      title={t('perm.center.title', 'App Permissions')}
      subtitle={t('perm.center.subtitle', 'Turn on what you need. Change any time in Settings.')}
      footer={(
        <Button onClick={finish} className={ENTRY_QUIET}>
          {t('perm.continue', 'Continue')}
        </Button>
      )}
    >
      <ul className="space-y-2">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const state = states[item.key];
          const isOn = state === 'granted';
          const isBlocked = state === 'blocked';
          const narration = t(item.sayKey, item.bodyFallback);

          return (
            <li
              key={item.key}
              className={`rounded-xl border p-3 ${isOn ? 'border-primary/40 bg-primary/5' : 'border-border bg-background'}`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                    isOn ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-base font-semibold leading-tight text-foreground">
                    {t(item.titleKey, item.titleFallback)}
                  </span>
                  <span
                    className={`mt-0.5 block text-xs font-medium leading-tight ${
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
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => speak(narration)}
                  className="h-10 w-10 shrink-0 rounded-full"
                  title={`${t('common.listen', 'Listen')}: ${t(item.titleKey, item.titleFallback)}`}
                  aria-label={`${t('common.listen', 'Listen')}: ${t(item.titleKey, item.titleFallback)}`}
                >
                  <Volume2 className="h-5 w-5" aria-hidden="true" />
                </Button>
                {isBlocked && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={openNativeSettings}
                    className="h-10 w-10 shrink-0 rounded-full text-destructive"
                    title={t('perm.openSettings', 'Open Settings')}
                    aria-label={t('perm.openSettings', 'Open Settings')}
                  >
                    <SettingsIcon className="h-5 w-5" aria-hidden="true" />
                  </Button>
                )}
                {/* The switch keeps its size; the label around it gives the thumb a full-height target. */}
                <label className="grid min-h-[44px] min-w-[48px] shrink-0 place-items-center">
                  <Switch
                    checked={isOn}
                    disabled={busy === item.key}
                    onCheckedChange={() => handleToggle(item)}
                    aria-label={t(item.titleKey, item.titleFallback)}
                  />
                </label>
              </div>

              <p className="mt-2 text-sm text-muted-foreground leading-snug">
                {t(item.bodyKey, item.bodyFallback)}
              </p>
            </li>
          );
        })}
      </ul>

      <p className="text-center text-xs leading-snug text-muted-foreground">
        {Capacitor.isNativePlatform()
          ? t('perm.nativeNote', 'You can change this any time in phone Settings.')
          : t('perm.webNote', 'You can change this any time in your browser settings.')}
      </p>
    </EntryFrame>
  );
}
