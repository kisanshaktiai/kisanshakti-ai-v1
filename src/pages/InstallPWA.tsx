import React, { useState, useEffect } from 'react';
import {
  Download, Smartphone, Monitor, CheckCircle, Share, Plus, Chrome, Apple,
  Zap, WifiOff, Bell, Gauge, type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EntryFrame, ENTRY_PRIMARY } from '@/living/EntryFrame';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useTenant } from '@/hooks/useTenant';
import { useTranslation } from 'react-i18next';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export default function InstallPWA() {
  const { t } = useTranslation();
  const { branding } = useTenant();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [platform, setPlatform] = useState<'ios' | 'android' | 'desktop' | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    // Check if already installed
    const standalone = window.matchMedia('(display-mode: standalone)').matches ||
                      (window.navigator as any).standalone ||
                      document.referrer.includes('android-app://');
    
    setIsInstalled(standalone);

    // Detect platform
    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIOS = /iphone|ipad|ipod/.test(userAgent);
    const isAndroid = /android/.test(userAgent);
    const isSafari = /safari/.test(userAgent) && !/chrome/.test(userAgent);
    
    if (isIOS && isSafari) {
      setPlatform('ios');
    } else if (isAndroid) {
      setPlatform('android');
    } else {
      setPlatform('desktop');
    }

    // FIX: Use correct global variable name from App.tsx
    const globalPrompt = window.__capturedPwaPrompt;
    if (globalPrompt) {
      console.log('✅ [InstallPWA] Found captured prompt');
      setDeferredPrompt(globalPrompt as BeforeInstallPromptEvent);
    }

    // FIX: Listen for correct event name from App.tsx
    const handlePromptCaptured = (e: Event) => {
      const customEvent = e as CustomEvent;
      const prompt = customEvent.detail || window.__capturedPwaPrompt;
      if (prompt) {
        console.log('✅ [InstallPWA] Received prompt from event');
        setDeferredPrompt(prompt as BeforeInstallPromptEvent);
      }
    };

    window.addEventListener('pwa-prompt-captured', handlePromptCaptured);
    
    return () => {
      window.removeEventListener('pwa-prompt-captured', handlePromptCaptured);
    };
  }, []);

  // FIX: Call prompt() IMMEDIATELY in click handler to preserve user gesture
  const handleInstall = () => {
    if (!deferredPrompt) {
      console.error('❌ [InstallPWA] No deferred prompt available');
      return;
    }

    setInstalling(true);
    console.log('🚀 [InstallPWA] Install triggered (direct user gesture)');

    // CRITICAL: Call prompt() IMMEDIATELY - no await before this
    deferredPrompt.prompt();

    // Handle result asynchronously
    deferredPrompt.userChoice.then(choiceResult => {
      console.log('👤 [InstallPWA] User choice:', choiceResult.outcome);
      
      if (choiceResult.outcome === 'accepted') {
        setIsInstalled(true);
      }
      
      setDeferredPrompt(null);
    }).catch(error => {
      console.error('❌ [InstallPWA] Install error:', error);
    }).finally(() => {
      setInstalling(false);
    });
  };

  const benefits: { icon: LucideIcon; title: string; desc: string }[] = [
    { icon: Zap, title: t('pwa.benefits.faster_access.title'), desc: t('pwa.benefits.faster_access.description') },
    { icon: WifiOff, title: t('pwa.benefits.work_offline.title'), desc: t('pwa.benefits.work_offline.description') },
    { icon: Bell, title: t('pwa.benefits.get_notifications.title'), desc: t('pwa.benefits.get_notifications.description') },
    { icon: Gauge, title: t('pwa.benefits.save_data.title'), desc: t('pwa.benefits.save_data.description') },
  ];
  const iosSteps: { icon: LucideIcon; title: string; desc: string }[] = [
    { icon: Share, title: t('pwa.ios.step_1'), desc: t('pwa.ios.step_1_desc') },
    { icon: Plus, title: t('pwa.ios.step_2'), desc: t('pwa.ios.step_2_desc') },
    { icon: Smartphone, title: t('pwa.ios.step_3'), desc: t('pwa.ios.step_3_desc') },
  ];
  const canPrompt = !!deferredPrompt && !isInstalled && (platform === 'android' || platform === 'desktop');
  const PlatformIcon = platform === 'desktop' ? Monitor : Chrome;

  return (
    <EntryFrame
      icon={Download}
      title={t('pwa.install_title', { appName: branding?.company_name || 'KisanShakti' })}
      subtitle={t('pwa.full_experience')}
      footer={canPrompt ? (
        <div className="space-y-2">
          <Button onClick={handleInstall} disabled={installing} className={ENTRY_PRIMARY}>
            <Download className="w-5 h-5 mr-2" aria-hidden="true" />
            {installing ? t('pwa.android.installing') : t('pwa.android.install_now')}
          </Button>
          {platform === 'desktop' && (
            <p className="text-sm text-muted-foreground text-center">
              {t('pwa.desktop.look_for_icon')} <Download className="inline w-4 h-4" aria-hidden="true" />
            </p>
          )}
        </div>
      ) : undefined}
    >
      {/* Install Status */}
      {isInstalled && (
        <Alert className="rounded-2xl bg-success/10 border-success/40">
          <CheckCircle className="w-5 h-5 text-success" aria-hidden="true" />
          <AlertDescription className="text-base text-foreground">
            <strong>{t('pwa.app_installed')}</strong> {t('pwa.access_home_screen')}
          </AlertDescription>
        </Alert>
      )}

      {/* Benefits */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">{t('pwa.why_install')}</h2>
        <ul className="rounded-2xl border border-border divide-y divide-border">
          {benefits.map(({ icon: Icon, title, desc }) => (
            <li key={title} className="flex items-center gap-3 p-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[32%] bg-primary/10 text-primary">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-base font-semibold text-foreground">{title}</span>
                <span className="block text-sm text-muted-foreground">{desc}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Platform-specific instructions */}
      {canPrompt && (
        <div className="flex items-center gap-3">
          <PlatformIcon className="w-6 h-6 shrink-0 text-primary" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-foreground">
            {platform === 'desktop' ? t('pwa.desktop.title') : t('pwa.android.title')}
          </h2>
        </div>
      )}

      {platform === 'ios' && !isInstalled && (
        <section className="space-y-3">
          <div className="flex items-center gap-3">
            <Apple className="w-6 h-6 shrink-0 text-primary" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-foreground">{t('pwa.ios.title')}</h2>
          </div>
          <ol className="rounded-2xl border border-border divide-y divide-border">
            {iosSteps.map(({ icon: Icon, title, desc }) => (
              <li key={title} className="flex items-center gap-3 p-4">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[32%] bg-info/15 text-info">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-base font-semibold text-foreground">{title}</span>
                  <span className="block text-sm text-muted-foreground">{desc}</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="text-sm text-muted-foreground">{t('pwa.ios.note')}</p>
        </section>
      )}

      {/* Manual fallback */}
      {!deferredPrompt && !isInstalled && platform !== 'ios' && (
        <Alert className="rounded-2xl bg-muted">
          <AlertDescription className="text-base">
            <strong>{t('pwa.alternative_method')}</strong> {t('pwa.alternative_desc')}
          </AlertDescription>
        </Alert>
      )}
    </EntryFrame>
  );
}
