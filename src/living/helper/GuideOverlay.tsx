/**
 * The helper's pointing guide. Dims the screen, opens a clear window on one part of the page,
 * and the robot explains that part in a card (and aloud, unless its voice is off). Mounted once
 * in the app shell; any page's guide runs here when the helper store names it.
 *
 * Also starts the home guide by itself the first time a farmer reaches the home screen; that is
 * the app tour for new farmers.
 */
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Check, Volume2, VolumeX, X } from 'lucide-react';
import { useSpeech } from '@/hooks/useSpeech';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { hapticFeedback } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { GUIDES, guideFor, guideTarget } from './guides';
import { useHelperStore } from './helperStore';
import { RobotFace } from './RobotFace';

const GAP = 14;
const PAD = 8;
const CARD_H = 230;

export function GuideOverlay() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const reduce = useReducedMotion();
  const running = useHelperStore((s) => s.running);
  const muted = useHelperStore((s) => s.muted);
  const { setMuted, stop: stopGuide, start, homeTourDone, finishHomeTour, markSeen } = useHelperStore();
  const { speak, stop, isSpeaking } = useSpeech();
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [vh, setVh] = useState(window.innerHeight);

  const guide = running ? GUIDES.find((g) => g.key === running) ?? null : null;
  // The parts that are on screen when the guide starts; a missing part is skipped, never shown empty.
  const steps = useMemo(() => (guide ? guide.steps.filter((s) => guideTarget(s)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [guide?.key]);

  /* New farmer: the home guide starts by itself once the home screen has drawn. */
  useEffect(() => {
    if (homeTourDone || running || guideFor(pathname)?.key !== 'home') return;
    let cancelled = false;
    const startedAt = Date.now();
    const poll = () => {
      if (cancelled) return;
      if (guideTarget('field') && guideTarget('dock')) { setTimeout(() => { if (!cancelled) start('home'); }, 500); return; }
      if (Date.now() - startedAt < 8000) setTimeout(poll, 250);
    };
    poll();
    return () => { cancelled = true; };
  }, [pathname, homeTourDone, running, start]);

  /* Leaving the page ends its guide. */
  useEffect(() => {
    if (running && guide && !guide.match(pathname)) { stop(); stopGuide(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => { setIndex(0); }, [running]);

  const step = steps[index];
  const textKey = guide && step ? `helper.guides.${guide.key}.${step}` : '';
  const title = textKey ? t(`${textKey}.title`) : '';
  const body = textKey ? t(`${textKey}.body`) : '';

  /* Follow the part being explained while the page settles, scrolls or resizes. */
  useLayoutEffect(() => {
    if (!step) return;
    const el = guideTarget(step);
    try { el?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }); } catch { /* noop */ }
    const measure = () => { setRect(guideTarget(step)?.getBoundingClientRect() ?? null); setVh(window.innerHeight); };
    measure();
    let raf = 0;
    const t0 = performance.now();
    const burst = () => { measure(); if (performance.now() - t0 < 700) raf = requestAnimationFrame(burst); };
    raf = requestAnimationFrame(burst);
    const ro = new ResizeObserver(measure);
    if (el) ro.observe(el);
    ro.observe(document.body);
    window.addEventListener('scroll', measure, { passive: true, capture: true });
    window.addEventListener('resize', measure);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('scroll', measure, { capture: true }); window.removeEventListener('resize', measure); };
  }, [step, reduce]);

  /* The robot says each part aloud. */
  useEffect(() => {
    if (!step || muted) return;
    const id = setTimeout(() => { void speak(`${title}. ${body}`); }, 350);
    return () => { clearTimeout(id); stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, muted, title, body]);

  const close = () => {
    stop();
    if (guide?.key === 'home') finishHomeTour();
    if (guide) markSeen(guide.key);
    stopGuide();
  };

  /* Keyboard */
  useEffect(() => {
    if (!step) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // A guide whose parts are all off screen ends quietly.
  useEffect(() => { if (running && guide && steps.length === 0) close(); });

  if (!guide || !step) return null;

  const isLast = index === steps.length - 1;
  function next() { hapticFeedback('light'); stop(); if (isLast) { hapticFeedback('success'); close(); } else setIndex((i) => i + 1); }
  function back() { hapticFeedback('light'); stop(); setIndex((i) => Math.max(0, i - 1)); }

  // The card sits under the part when there is room, else over it. A part too tall for either
  // (the field picture) gets the card on its roomier side, kept on screen, so most of it stays visible.
  const clampTop = (v: number) => Math.min(Math.max(16, v), vh - CARD_H - 16);
  const top = !rect
    ? clampTop(vh / 2 - CARD_H / 2)
    : vh - rect.bottom >= CARD_H + GAP + 16
      ? rect.bottom + GAP
      : rect.top >= CARD_H + GAP + 16
        ? rect.top - CARD_H - GAP
        : vh - rect.bottom > rect.top ? clampTop(rect.bottom + GAP) : clampTop(rect.top - CARD_H - GAP);
  const hole = rect && { x: Math.max(0, rect.left - PAD), y: Math.max(0, rect.top - PAD), w: rect.width + PAD * 2, h: rect.height + PAD * 2 };

  return createPortal(
    <div className="fixed inset-0 z-[9999]" role="dialog" aria-modal="true" aria-label={t('helper.name')}>
      <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
        <defs>
          <mask id="helper-guide-mask">
            <rect width="100%" height="100%" fill="white" />
            {hole && <rect x={hole.x} y={hole.y} width={hole.w} height={hole.h} rx={18} ry={18} fill="black" />}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="hsl(var(--foreground))" fillOpacity="0.72" mask="url(#helper-guide-mask)" />
        {hole && <rect x={hole.x} y={hole.y} width={hole.w} height={hole.h} rx={18} ry={18} fill="none" stroke="hsl(var(--primary))" strokeWidth="3" />}
      </svg>

      {/* Taps on the dim area do nothing; only the card's buttons move the guide. */}
      <div className="absolute inset-0" aria-hidden onClick={(e) => e.stopPropagation()} />

      <div className="absolute inset-x-3 mx-auto max-w-sm rounded-3xl border border-border bg-card p-4" style={{ top }} aria-live="polite">
        <div className="flex items-start gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary/10"><RobotFace size={40} talking={isSpeaking} /></span>
          <div className="min-w-0 flex-1">
            <p className="lf-cap font-semibold text-primary">{t('helper.name')}</p>
            <h2 className="text-lg font-bold leading-snug text-foreground">{title}</h2>
            <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{body}</p>
          </div>
          <button type="button" onClick={() => { if (!muted) stop(); setMuted(!muted); }} aria-pressed={muted} aria-label={muted ? t('tour.unmute') : t('tour.mute')}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border text-foreground">
            {muted ? <VolumeX className="h-5 w-5" aria-hidden /> : <Volume2 className="h-5 w-5" aria-hidden />}
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <div className="flex flex-1 gap-1" aria-hidden>
            {steps.map((s, i) => <span key={s} className={cn('h-1.5 flex-1 rounded-full', i <= index ? 'bg-primary' : 'bg-muted')} />)}
          </div>
          <span className="lf-cap shrink-0 text-muted-foreground" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>{t('tour.step_of', { current: index + 1, total: steps.length })}</span>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <button type="button" onClick={close} className="flex h-12 items-center gap-1 rounded-full px-2 text-sm font-semibold text-muted-foreground">
            <X className="h-4 w-4" aria-hidden />{t('tour.skip')}
          </button>
          <span className="flex-1" />
          {index > 0 && (
            <button type="button" onClick={back} className="flex h-12 items-center gap-1 rounded-full border border-border px-4 text-base font-semibold text-foreground">
              <ChevronLeft className="h-5 w-5 rtl:rotate-180" aria-hidden />{t('tour.prev')}
            </button>
          )}
          <button type="button" onClick={next} className="flex h-12 items-center gap-1 rounded-full bg-primary px-5 text-base font-semibold text-primary-foreground">
            {isLast ? <>{t('tour.done')}<Check className="h-5 w-5" aria-hidden /></> : <>{t('tour.next')}<ChevronRight className="h-5 w-5 rtl:rotate-180" aria-hidden /></>}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
