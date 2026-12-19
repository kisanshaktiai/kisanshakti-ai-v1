import { Outlet, useLocation } from 'react-router-dom';
import { LivingDock } from '@/living/LivingDock';
import { HindenburgMenu } from './HindenburgMenu';
import { useEffect, useRef, useState } from 'react';
import { useProactiveAlerts } from '@/hooks/useProactiveAlerts';
import { ModernVoiceProvider } from '@/contexts/ModernVoiceContext';
import { ModernVoiceAssistant } from '@/components/voice';
import { VoiceIndicator } from '@/components/VoiceIndicator';
import { NativeVoiceButton } from '@/components/voice/NativeVoiceButton';
import { SubscriptionProvider } from '@/contexts/SubscriptionContext';
import { SubscriptionStatusBanner } from '@/components/subscription/SubscriptionStatusBanner';
import { AppBootGate } from '@/components/subscription/AppBootGate';
import { FeatureRouteGate } from '@/components/subscription/FeatureRouteGate';
import { TenantThemeRealtimeSync } from '@/components/tenant/TenantThemeRealtimeSync';

import { BrandBlock } from '@/components/header/BrandBlock';
import { StatusPill } from '@/components/header/StatusPill';
import { SpeakPageButton } from '@/components/header/SpeakPageButton';
import { LanguageSelector } from '@/components/LanguageSelector';
import { ScrollContext } from './layout/ScrollContext';
import { GuideOverlay } from '@/living/helper/GuideOverlay';
import { HelperButton } from '@/living/helper/HelperButton';
import { HarvestConfirmPopup } from '@/components/proactive/HarvestConfirmPopup';
import { ImdWarningPopup } from '@/components/weather/ImdWarningPopup';

export function AppLayout() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);

  // Global real-time alert listener — fires toasts + WhatsApp nudges on ALL pages
  useProactiveAlerts();

  // Scroll the actual scroll container (not window) to top on route change.
  // The single source of truth for app scrolling is <main>.
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, left: 0 });
  }, [location.pathname]);

  const isAIChat = location.pathname === '/app/chat';
  const isCommunityChat =
    location.pathname.includes('/app/community/') && location.pathname.includes('/chat');
  // Add Land / Edit Land map drawer needs full viewport (no header, no bottom nav)
  const isLandMapRoute =
    location.pathname === '/app/lands/add' ||
    /^\/app\/lands\/[^/]+\/edit$/.test(location.pathname);

  const isFullScreenRoute = isAIChat || isCommunityChat || isLandMapRoute;
  // Field, Day and Land fit one screen, so nothing can scroll out from under a floating button. There the voice-navigation
  // button stays mounted but tucked away until it is started from the dock's Ask sheet.
  const isFieldHome = /^\/app\/?(home|day|land)?$/.test(location.pathname);
  // The brand bar belongs to those first screens. Every other page gives its whole height to its own content:
  // one top row (the page's own), with the listen and language buttons floating at its end.
  const isInnerPage = !isFullScreenRoute && !isFieldHome;
  const [utilHidden, setUtilHidden] = useState(false);
  useEffect(() => {
    const main = mainRef.current;
    if (!main || !isInnerPage) return;
    setUtilHidden(false);
    let last = main.scrollTop;
    const onScroll = () => {
      const now = main.scrollTop;
      // Gone on a downward scroll, back on an upward one or at the top of the page.
      if (now < 8) setUtilHidden(false);
      else if (now - last > 6) setUtilHidden(true);
      else if (last - now > 6) setUtilHidden(false);
      last = now;
    };
    main.addEventListener('scroll', onScroll, { passive: true });
    return () => main.removeEventListener('scroll', onScroll);
  }, [isInnerPage, location.pathname]);

  return (
    <ModernVoiceProvider>
      <SubscriptionProvider>
        <ScrollContext.Provider value={mainRef}>
          <div className={isInnerPage ? 'lf-inner flex flex-col h-mobile-screen bg-background' : 'flex flex-col h-mobile-screen bg-background'}>
            {/* 2030-ready compact glass header — 56px tall, single StatusPill */}
            {isInnerPage && (
              <div className="lf-util" data-hidden={utilHidden}>
                <HelperButton />
                <span data-guide="language" className="inline-flex"><LanguageSelector /></span>
              </div>
            )}
            {!isFullScreenRoute && !isInnerPage && (
              <header
                className="glass-header fixed top-0 left-0 right-0 z-40 flex items-center gap-1.5 px-3"
                // The bar is 56px plus the phone's top inset, so its row never spills onto the page on notched phones.
                style={{ height: 'var(--app-header-h)', paddingTop: 'var(--safe-top)' }}
              >
                <BrandBlock />
                <div className="flex items-center gap-1.5 shrink-0">
                  <HelperButton />
                  <span data-guide="language" className="inline-flex"><LanguageSelector /></span>
                  <StatusPill />
                </div>
              </header>
            )}

            {/* Subscription Status Banner — only renders when warning state.
                Publishes its measured height to --banner-h so <main> offsets precisely. */}
            {!isFullScreenRoute && (
              <div className="fixed left-0 right-0 z-30" style={{ top: 'var(--app-header-h)' }}>
                <SubscriptionStatusBanner />
              </div>
            )}

            {/* Main Content - the SINGLE scroll container for the entire app.
                Pages must NOT add their own scrollers. Use <PageShell>.
                Top padding = header (56px) + dynamic banner height var. */}
            <main
              ref={mainRef}
              className={
                isFullScreenRoute
                  ? 'flex-1 min-h-0'
                  : 'lf-pb-dock mobile-scroll-container'
              }
              style={
                isFullScreenRoute
                  ? undefined
                  : isInnerPage
                    // A margin, not padding: the page's sticky row then stays below the phone's top inset and the banner.
                    ? { marginTop: 'calc(var(--app-header-h) + var(--banner-h, 0px))' }
                    : { paddingTop: 'calc(var(--app-header-h) + var(--banner-h, 0px))' }
              }
            >
              <AppBootGate>
                <FeatureRouteGate>
                  <TenantThemeRealtimeSync />
                  <Outlet />
                </FeatureRouteGate>

              </AppBootGate>
            </main>

            {/* Voice Assistant */}
            <ModernVoiceAssistant />
            <VoiceIndicator />

            {/* Voice navigation. The dock's ask panel starts it ("Go by voice"); the button itself is
                out of sight on every page until it is listening or showing its panel, so no screen
                carries a second mic beside the dock. */}
            {!isFullScreenRoute && (
              <NativeVoiceButton
                className="right-4 bottom-[calc(var(--lf-dock-h)+var(--safe-bottom)+0.75rem)] lf-voice-tucked"
                size="md"
                showTranscript={true}
                showExamples={true}
              />
            )}

            {/* Bottom Navigation - Hidden on full-screen routes */}
            <LivingDock hidden={isFullScreenRoute} />

            {/* Hindenburg Menu */}
            <HindenburgMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />

            {/* First-run voice-narrated walkthrough — shows once per install */}
            <GuideOverlay />

            {/* Harvest card — on app open, after a crop's harvest date until its land is freed
                (not over the land-boundary drawing screens) */}
            <HarvestConfirmPopup hidden={isLandMapRoute} />
            {/* IMD district weather warning (2026-12-19): opens once per new warning */}
            <ImdWarningPopup hidden={isLandMapRoute} />
          </div>
        </ScrollContext.Provider>
      </SubscriptionProvider>
    </ModernVoiceProvider>
  );
}
