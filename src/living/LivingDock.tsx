import { lazy, Suspense, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Sprout, SunMedium, Layers, LayoutGrid, Mic, Camera, Keyboard, Navigation, MapPinned } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { AskVoice } from './AskVoice';
import { useFeatures } from '@/hooks/useFeatures';
import { useLands } from '@/hooks/useLands';
import { useCropNames } from '@/hooks/useCropNames';
import { readChosenLand } from './useChosenLand';
import './living.css';

// The photo flow carries the camera and QR code; it is fetched the first time the farmer opens it, not with the app shell.
const InstaScanFlow = lazy(() => import('@/components/InstaScan/InstaScanFlow').then((m) => ({ default: m.InstaScanFlow })));

interface DockItem { path: string; icon: LucideIcon; labelKey: string; tour?: string; guide: string; match: (pathname: string) => boolean }

const ITEMS: DockItem[] = [
  { path: '/app', icon: Sprout, labelKey: 'living.dock.field', guide: 'dock-field', match: (p) => p === '/app' || p === '/app/' || p === '/app/home' },
  { path: '/app/day', icon: SunMedium, labelKey: 'living.dock.day', tour: 'schedule', guide: 'dock-day', match: (p) => p.startsWith('/app/day') || p.startsWith('/app/schedule') },
  { path: '/app/land', icon: Layers, labelKey: 'living.dock.land', tour: 'ndvi', guide: 'dock-land', match: (p) => p.startsWith('/app/land') },
  { path: '/app/all', icon: LayoutGrid, labelKey: 'living.dock.all', tour: 'market community', guide: 'dock-all', match: (p) => p.startsWith('/app/all') },
];

/**
 * Bottom dock for the farmer shell: Field, Day, the voice button, Land, All.
 * The voice button opens one sheet with the three ways to ask that the app
 * already has: voice mode, photo scan and the chat page.
 */
export function LivingDock({ hidden = false }: { hidden?: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { features } = useFeatures();
  const { lands: rawLands } = useLands();
  const lands = (rawLands ?? []) as Array<{ id: string; name?: string | null; is_active?: boolean | null; current_crop?: string | null; current_crop_id?: string | null }>;
  const cropNameOf = useCropNames();
  const [askOpen, setAskOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  // While the farmer scrolls down a long page the dock steps aside (only the orb stays); it returns on scrolling up.
  const [tucked, setTucked] = useState(false);
  // Stays true after the first open so the flow keeps its own closing behaviour.
  const [scanLoaded, setScanLoaded] = useState(false);
  useEffect(() => { if (scanOpen) setScanLoaded(true); }, [scanOpen]);

  useEffect(() => { setAskOpen(false); setVoiceOpen(false); setTucked(false); }, [pathname]);

  // The helper robot's "Ask a question" opens this same panel.
  useEffect(() => {
    const open = () => { setTucked(false); setAskOpen(true); };
    window.addEventListener('living:ask', open);
    return () => window.removeEventListener('living:ask', open);
  }, []);

  useEffect(() => {
    if (hidden) return;
    const scroller = document.querySelector<HTMLElement>('main.mobile-scroll-container');
    if (!scroller) return;
    let last = scroller.scrollTop;
    const onScroll = () => {
      const top = scroller.scrollTop;
      const atEnd = top + scroller.clientHeight >= scroller.scrollHeight - 8;
      if (top < 48 || atEnd) setTucked(false);
      else if (top - last > 12) setTucked(true);
      else if (last - top > 12) setTucked(false);
      else return;
      last = top;
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }, [hidden, pathname]);

  if (hidden) return null;

  // Same plan rule as the feature list: a locked or disabled destination opens the subscription page.
  const go = (path: string) => {
    // Day shows schedule work and Land shows a land, so they follow those features' locks.
    const feature = features.find((f) => f.path === (path === '/app/day' ? '/app/schedule' : path === '/app/land' ? '/app/lands' : path));
    navigate(feature && (feature.locked || !feature.enabled) ? '/app/subscription' : path);
  };

  const item = (it: DockItem) => {
    const Icon = it.icon;
    const active = it.match(pathname);
    return (
      <button key={it.path} type="button" className="lf-dock-item" tabIndex={tucked ? -1 : undefined} data-tour={it.tour} data-guide={it.guide} aria-current={active ? 'page' : undefined} onClick={() => go(it.path)}>
        <Icon size={24} aria-hidden />
        <span>{t(it.labelKey)}</span>
      </button>
    );
  };

  const voiceNav = askOpen && typeof document !== 'undefined' && !!document.querySelector('[data-voice-nav]');
  const ways: Array<{ key: string; icon: LucideIcon; primary?: boolean; run: () => void }> = [
    { key: 'photo', icon: Camera, run: () => { setAskOpen(false); setScanOpen(true); } },
    { key: 'speak', icon: Mic, primary: true, run: () => { setAskOpen(false); setVoiceOpen(true); } },
    { key: 'type', icon: Keyboard, run: () => { setAskOpen(false); go('/app/chat'); } },
    // Voice navigation ("show my lands"): starts the app's existing voice-navigation button. Offered only where that button exists.
    ...(voiceNav ? [{ key: 'go', icon: Navigation, run: () => { setAskOpen(false); window.dispatchEvent(new Event('voice-navigation:start')); } }] : []),
  ];

  const primaryWay = ways.find((w) => w.primary);
  const otherWays = ways.filter((w) => !w.primary);
  // The land the question will be about: the one chosen on Field / Day / Land, else the first active one (the chat's own rule).
  const chosenId = readChosenLand();
  const askLand = lands.find((l) => l.id === chosenId) ?? lands.find((l) => l.is_active !== false) ?? lands[0] ?? null;
  const askLandLabel = askLand
    ? [askLand.name || t('home.unnamed_land'), askLand.current_crop ? cropNameOf(askLand.current_crop, askLand.current_crop_id) : null].filter(Boolean).join(' · ')
    : '';

  const askByVoice = (text: string) => {
    setVoiceOpen(false);
    const chat = features.find((f) => f.path === '/app/chat');
    if (chat && (chat.locked || !chat.enabled)) { navigate('/app/subscription'); return; }
    const query = new URLSearchParams({ voiceAsk: text });
    if (askLand) query.set('landId', askLand.id);
    navigate(`/app/chat?${query.toString()}`);
  };

  return (
    <>
      <nav className="lf-dock" data-tour="nav" data-guide="dock" data-tucked={tucked ? '' : undefined} aria-label={t('living.dock.label')}>
        <div className="lf-dock-bar">
          {item(ITEMS[0])}
          {item(ITEMS[1])}
          <div className="lf-orb-wrap">
            <button type="button" className="lf-orb" data-tour="chat scan mic" data-guide="ask" aria-label={t('living.dock.ask')} aria-haspopup="dialog" onClick={() => setAskOpen(true)}>
              <Mic size={30} strokeWidth={2.2} aria-hidden />
            </button>
          </div>
          {item(ITEMS[2])}
          {item(ITEMS[3])}
        </div>
      </nav>

      {/* Ask panel: the dock's orb, grown. Speaking is the one large action; the other ways sit under it. */}
      <Drawer open={askOpen} onOpenChange={setAskOpen}>
        <DrawerContent className="rounded-t-[28px] border-0">
          <DrawerHeader className="items-center gap-3 pb-0">
            {askLand && (
              <span className="lf-pill lf-pill-sm mx-auto w-fit max-w-full border border-border bg-background text-foreground">
                <MapPinned size={16} aria-hidden className="shrink-0 text-primary" />
                <span className="truncate">{askLandLabel}</span>
              </span>
            )}
            <DrawerTitle className="lf-head text-center">{t('living.ask.title')}</DrawerTitle>
          </DrawerHeader>

          <div className="flex flex-col items-center gap-4 px-[var(--lf-gut)] pt-2" style={{ paddingBottom: 'calc(1.25rem + var(--safe-bottom))' }}>
            {primaryWay && (
              <button type="button" onClick={primaryWay.run} className="lf-ask-hero" aria-label={t('living.ask.speak')}>
                <span className="lf-ask-ring" aria-hidden />
                <span className="lf-ask-ring" aria-hidden />
                <span className="lf-ask-orb"><Mic size={40} strokeWidth={2.2} aria-hidden /></span>
              </button>
            )}
            <span className="lf-lab -mt-2 text-primary" aria-hidden>{t('living.ask.speak')}</span>

            <div className="grid w-full max-w-md gap-2" style={{ gridTemplateColumns: `repeat(${otherWays.length}, minmax(0, 1fr))` }}>
              {otherWays.map(({ key, icon: Icon, run }, i) => (
                <button key={key} type="button" onClick={run} className="lf-ask-way" style={{ ['--i' as string]: i }}>
                  <Icon size={24} aria-hidden className="text-primary" />
                  <span className="lf-cap max-w-full text-center font-semibold leading-tight text-foreground" style={{ overflowWrap: 'anywhere' }}>{t(`living.ask.${key}`)}</span>
                </button>
              ))}
            </div>
          </div>
        </DrawerContent>
      </Drawer>

      {/* Speak: the farmer's words become text and go to the chat as his own message, on the land named above. */}
      <AskVoice
        open={voiceOpen}
        onOpenChange={setVoiceOpen}
        landLabel={askLandLabel}
        onType={() => { setVoiceOpen(false); go('/app/chat'); }}
        onAsk={askByVoice}
      />

      {scanLoaded && (
        <Suspense fallback={null}>
          <InstaScanFlow isOpen={scanOpen} onClose={() => setScanOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
