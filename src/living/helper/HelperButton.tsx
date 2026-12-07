/**
 * The helper robot's button (top corner of every farmer page, where the speaker used to be).
 *
 * Tap: a sheet opens and the robot greets the farmer aloud with the page's name. From there one
 * tap shows the page part by part, reads the page aloud, asks a question (the dock's Ask panel)
 * or replays the whole-app tour. The first time a farmer opens a page that has a guide, the robot
 * offers once, in a small bubble, to explain it.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BookOpen, Compass, Loader2, MessageCircleQuestion, Volume2, VolumeX, X } from 'lucide-react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { useSpeech } from '@/hooks/useSpeech';
import { usePageReader } from '@/hooks/usePageReader';
import { hapticFeedback } from '@/lib/haptics';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { guideFor } from './guides';
import { useHelperStore } from './helperStore';
import { RobotFace } from './RobotFace';

/** The dock listens for this to open its Ask panel. */
export const ASK_EVENT = 'living:ask';

export function HelperButton() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const readPage = usePageReader();
  const { speak, stop, isSpeaking, isLoading } = useSpeech();
  const muted = useHelperStore((s) => s.muted);
  const seen = useHelperStore((s) => s.seen);
  const running = useHelperStore((s) => s.running);
  const { setMuted, markSeen, start, replayHomeTour } = useHelperStore();
  const [open, setOpen] = useState(false);
  const [nudge, setNudge] = useState(false);
  const [reading, setReading] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);
  const [bubble, setBubble] = useState<{ top: number; left: number; width: number; arrow: number } | null>(null);

  /* The bubble is placed against the screen, not the button: the button's distance from the
     screen edge changes with the header's other buttons, the screen width and text direction. */
  useLayoutEffect(() => {
    if (!nudge) { setBubble(null); return; }
    const place = () => {
      const el = anchorRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      const margin = 12;
      const width = Math.min(288, vw - margin * 2);
      const left = Math.min(Math.max(r.right - width, margin), vw - width - margin);
      const arrow = Math.min(Math.max(r.left + r.width / 2 - left - 6, 16), width - 28);
      setBubble({ top: r.bottom + 8, left, width, arrow });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('orientationchange', place);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('orientationchange', place); };
  }, [nudge]);

  const guide = guideFor(pathname);
  const pageName = t(`helper.pages.${guide?.key ?? 'other'}`);
  const greeting = guide ? t('helper.greeting', { page: pageName }) : t('helper.greeting_other');

  /* Leaving a page ends whatever the robot was saying or offering there. */
  useEffect(() => {
    setOpen(false); setNudge(false); setReading(false); stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  /* First visit of a page with a guide: offer once. (Home has its own first-run tour.) */
  useEffect(() => {
    if (!guide || guide.key === 'home' || seen.includes(guide.key) || running) return;
    const id = setTimeout(() => { setNudge(true); markSeen(guide.key); }, 1500);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  /* Opening the sheet: the robot greets aloud. */
  useEffect(() => {
    if (!open || muted) return;
    const id = setTimeout(() => { void speak(greeting); }, 250);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => { if (!isSpeaking && !isLoading) setReading(false); }, [isSpeaking, isLoading]);

  const openSheet = () => { hapticFeedback('light'); setNudge(false); setOpen(true); };
  const showPage = () => { if (!guide) return; stop(); setOpen(false); setNudge(false); setTimeout(() => start(guide.key), 250); };
  const readAloud = async () => {
    hapticFeedback('light');
    if (reading) { stop(); setReading(false); return; }
    stop();
    setOpen(false);
    const text = readPage();
    if (!text) { toast({ title: t('common.no_readable_text', 'Nothing to read here') }); return; }
    setReading(true);
    const r = await speak(text);
    if (!r.success) { setReading(false); toast({ title: t('common.tts_failed', 'Could not read this page'), variant: 'destructive' }); }
  };
  const ask = () => {
    stop();
    setOpen(false);
    if (document.querySelector('.lf-dock')) window.dispatchEvent(new Event(ASK_EVENT));
    else navigate('/app/chat');
  };
  const wholeApp = () => { stop(); setOpen(false); replayHomeTour(); navigate('/app'); };

  const talking = isSpeaking && !reading;

  return (
    <div ref={anchorRef} className="relative shrink-0">
      <button type="button" data-guide="helper" onClick={reading ? () => { stop(); setReading(false); } : openSheet}
        aria-haspopup="dialog" aria-label={reading ? t('helper.actions.stop_read') : t('helper.button')}
        className={cn('grid h-11 w-11 place-items-center rounded-full border bg-card', reading ? 'border-primary bg-primary/10' : 'border-primary/40')}>
        {reading
          ? (isLoading ? <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden /> : <VolumeX className="h-5 w-5 text-primary" aria-hidden />)
          : <RobotFace size={34} talking={talking} />}
      </button>

      {nudge && guide && bubble && createPortal(
        <div data-helper-nudge className="fixed z-50 rounded-3xl border border-border bg-card p-3 text-start" role="status"
          style={{ top: bubble.top, left: bubble.left, width: bubble.width }}>
          <span className="absolute -top-1.5 h-3 w-3 rotate-45 border-l border-t border-border bg-card" style={{ left: bubble.arrow }} aria-hidden />
          <div className="flex items-start gap-2">
            <RobotFace size={32} className="shrink-0" />
            <p className="min-w-0 flex-1 text-sm leading-snug text-foreground">{t('helper.nudge.text')}</p>
            <button type="button" onClick={() => setNudge(false)} aria-label={t('helper.nudge.later')} className="-me-1 -mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted-foreground">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={showPage} className="h-11 flex-1 rounded-full bg-primary px-3 text-sm font-semibold text-primary-foreground">{t('helper.nudge.show')}</button>
            <button type="button" onClick={() => setNudge(false)} className="h-11 flex-1 rounded-full border border-border px-3 text-sm font-semibold text-foreground">{t('helper.nudge.later')}</button>
          </div>
        </div>,
        document.body,
      )}

      <Drawer open={open} onOpenChange={(o) => { setOpen(o); if (!o) stop(); }}>
        <DrawerContent className="rounded-t-[28px] border-0">
          <DrawerHeader className="items-center gap-2 pb-1 text-center">
            <span className="grid h-20 w-20 place-items-center rounded-full bg-primary/10"><RobotFace size={64} talking={talking} /></span>
            <DrawerTitle className="lf-cap font-semibold text-primary">{t('helper.name')}</DrawerTitle>
            <p className="lf-head max-w-sm text-foreground">{greeting}</p>
          </DrawerHeader>

          <div className="mx-auto flex w-full max-w-md flex-col gap-2 px-[var(--lf-gut)] pt-2" style={{ paddingBottom: 'calc(1rem + var(--safe-bottom, 0px))' }}>
            {guide && (
              <SheetAction icon={Compass} primary title={t('helper.actions.show')} sub={t('helper.actions.show_sub')} onClick={showPage} />
            )}
            <SheetAction icon={BookOpen} title={t('helper.actions.read')} sub={t('helper.actions.read_sub')} onClick={() => { void readAloud(); }} />
            <SheetAction icon={MessageCircleQuestion} title={t('helper.actions.ask')} sub={t('helper.actions.ask_sub')} onClick={ask} />
            <button type="button" onClick={wholeApp} className="mt-1 h-11 rounded-full text-sm font-semibold text-primary">{t('helper.actions.tour')}</button>
            <button type="button" onClick={() => { if (!muted) stop(); setMuted(!muted); }} aria-pressed={muted}
              className="flex h-11 items-center justify-center gap-2 rounded-full border border-border text-sm font-semibold text-foreground">
              {muted ? <VolumeX className="h-4 w-4" aria-hidden /> : <Volume2 className="h-4 w-4" aria-hidden />}
              {muted ? t('tour.unmute') : t('tour.mute')}
            </button>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function SheetAction({ icon: Icon, title, sub, onClick, primary = false }: { icon: typeof Compass; title: string; sub: string; onClick: () => void; primary?: boolean }) {
  return (
    <button type="button" onClick={onClick}
      className={cn('flex min-h-[64px] w-full items-center gap-3 rounded-3xl border p-3 text-start', primary ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground')}>
      <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-2xl', primary ? 'bg-primary-foreground/15' : 'bg-primary/10 text-primary')}><Icon className="h-6 w-6" aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold leading-snug">{title}</span>
        <span className={cn('lf-cap block leading-snug', primary ? 'text-primary-foreground/85' : 'text-muted-foreground')}>{sub}</span>
      </span>
    </button>
  );
}
