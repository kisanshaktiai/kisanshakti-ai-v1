/**
 * FeatureWalkthrough — the first-run tour of the Living Farm home.
 *
 * Six short steps, each pointing at something that is really on the home screen (weather chip,
 * the dock's Day / Land / All buttons, the Ask button). Every word comes from the language
 * bundles (`tour.*`), and the same text is read aloud in the farmer's language. A step whose
 * target is not on screen is shown as a centred card. No animation library, no blur.
 */

import { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Volume2, VolumeX, ChevronRight, ChevronLeft, X, Sparkles, CloudSun, SunMedium, Layers, Mic, LayoutGrid, Check, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTextToSpeech } from '@/hooks/useTextToSpeech';
import { useFeatureWalkthrough } from '@/hooks/useFeatureWalkthrough';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { hapticFeedback } from '@/lib/haptics';
import { cn } from '@/lib/utils';

/** `target` is a `data-tour` word on the home screen; '' = no target (centred card). `id` picks the text. */
const STEPS: Array<{ id: string; target: string; Icon: LucideIcon }> = [
  { id: 'welcome', target: '', Icon: Sparkles },
  { id: 'weather', target: 'weather', Icon: CloudSun },
  { id: 'schedule', target: 'schedule', Icon: SunMedium },
  { id: 'ndvi', target: 'ndvi', Icon: Layers },
  { id: 'mic', target: 'mic', Icon: Mic },
  { id: 'market', target: 'market', Icon: LayoutGrid },
];

const GAP = 14;
const PAD = 8;
const CARD_H = 210;

export function FeatureWalkthrough() {
  const { shouldShow, finish } = useFeatureWalkthrough();
  const { t, i18n } = useTranslation();
  const reduce = useReducedMotion();
  const lang = (i18n.language || 'en').split('-')[0];
  const { speak, stop } = useTextToSpeech({ language: lang });
  const [index, setIndex] = useState(0);
  const [muted, setMuted] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [vh, setVh] = useState(window.innerHeight);

  const step = STEPS[index];
  const title = t(`tour.steps.${step.id}.title`);
  const body = t(`tour.steps.${step.id}.body`);

  /* Follow the target element while the layout settles, scrolls or resizes. */
  useLayoutEffect(() => {
    if (!shouldShow) return;
    const find = () => (step.target ? document.querySelector<HTMLElement>(`[data-tour~="${step.target}"]`) : null);
    const measure = () => { setRect(find()?.getBoundingClientRect() ?? null); setVh(window.innerHeight); };
    const el = find();
    try { el?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }); } catch { /* noop */ }
    measure();
    let raf = 0;
    const t0 = performance.now();
    const burst = () => { measure(); if (performance.now() - t0 < 600) raf = requestAnimationFrame(burst); };
    raf = requestAnimationFrame(burst);
    const ro = new ResizeObserver(measure);
    if (el) ro.observe(el);
    ro.observe(document.body);
    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('scroll', measure); window.removeEventListener('resize', measure); };
  }, [shouldShow, step.target, reduce]);

  /* Read the step aloud when it changes. */
  useEffect(() => {
    if (!shouldShow || muted) return;
    const id = setTimeout(() => { speak(`${title}. ${body}`).catch(() => null); }, 350);
    return () => { clearTimeout(id); stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldShow, index, muted, title, body]);

  /* Keyboard */
  useEffect(() => {
    if (!shouldShow) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleSkip();
      else if (e.key === 'ArrowRight') handleNext();
      else if (e.key === 'ArrowLeft') handleBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldShow, index]);

  if (!shouldShow) return null;

  const isLast = index === STEPS.length - 1;
  const handleNext = () => {
    hapticFeedback('light');
    stop();
    if (!isLast) setIndex(index + 1);
    else { hapticFeedback('success'); finish(); }
  };
  const handleBack = () => { hapticFeedback('light'); stop(); if (index > 0) setIndex(index - 1); };
  const handleSkip = () => { hapticFeedback('light'); stop(); finish(); };
  const handleToggleMute = () => { if (!muted) stop(); setMuted((m) => !m); };

  // The card sits under the target when there is room, else over it, else in the middle of the screen.
  const top = !rect
    ? Math.max(16, vh / 2 - CARD_H / 2)
    : vh - rect.bottom >= CARD_H + GAP + 16
      ? rect.bottom + GAP
      : rect.top >= CARD_H + GAP + 16
        ? rect.top - CARD_H - GAP
        : Math.max(16, vh / 2 - CARD_H / 2);
  const Icon = step.Icon;

  return createPortal(
    <div className="fixed inset-0 z-[9999]" role="dialog" aria-modal="true" aria-label={t('tour.label')}>
      {/* Dimmed screen with a clear window on the thing being explained */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
        <defs>
          <mask id="tour-mask">
            <rect width="100%" height="100%" fill="white" />
            {rect && <rect x={Math.max(0, rect.left - PAD)} y={Math.max(0, rect.top - PAD)} width={rect.width + PAD * 2} height={rect.height + PAD * 2} rx={18} ry={18} fill="black" />}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="hsl(var(--foreground))" fillOpacity="0.72" mask="url(#tour-mask)" />
        {rect && <rect x={Math.max(0, rect.left - PAD)} y={Math.max(0, rect.top - PAD)} width={rect.width + PAD * 2} height={rect.height + PAD * 2} rx={18} ry={18} fill="none" stroke="hsl(var(--primary))" strokeWidth="2.5" />}
      </svg>

      {/* Skip, always in the same corner */}
      <button type="button" onClick={handleSkip}
        className="absolute end-3 flex h-11 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-sm font-semibold text-foreground"
        style={{ top: 'calc(var(--safe-top, 0px) + 12px)' }}>
        {t('tour.skip')}<X className="h-4 w-4" aria-hidden />
      </button>

      {/* The step */}
      <div className="absolute inset-x-3 mx-auto max-w-sm rounded-3xl border border-border bg-card p-4" style={{ top }} aria-live="polite">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"><Icon className="h-5 w-5" aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold leading-snug text-foreground">{title}</h2>
            <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{body}</p>
          </div>
          <button type="button" onClick={handleToggleMute} aria-pressed={muted} aria-label={muted ? t('tour.unmute') : t('tour.mute')}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border text-foreground">
            {muted ? <VolumeX className="h-5 w-5" aria-hidden /> : <Volume2 className="h-5 w-5" aria-hidden />}
          </button>
        </div>

        <div className="mt-3 flex gap-1" aria-hidden>
          {STEPS.map((s, i) => <span key={s.id} className={cn('h-1.5 flex-1 rounded-full', i <= index ? 'bg-primary' : 'bg-muted')} />)}
        </div>

        <div className="mt-3 flex items-center gap-2">
          <span className="lf-cap text-muted-foreground" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>{t('tour.step_of', { current: index + 1, total: STEPS.length })}</span>
          <span className="flex-1" />
          {index > 0 && (
            <button type="button" onClick={handleBack} className="flex h-12 items-center gap-1 rounded-full border border-border px-4 text-base font-semibold text-foreground">
              <ChevronLeft className="h-5 w-5 rtl:rotate-180" aria-hidden />{t('tour.prev')}
            </button>
          )}
          <button type="button" onClick={handleNext} className="flex h-12 items-center gap-1 rounded-full bg-primary px-5 text-base font-semibold text-primary-foreground">
            {isLast ? <>{t('tour.done')}<Check className="h-5 w-5" aria-hidden /></> : <>{t('tour.next')}<ChevronRight className="h-5 w-5 rtl:rotate-180" aria-hidden /></>}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default FeatureWalkthrough;
