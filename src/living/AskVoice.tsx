import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, MapPinned, Mic, RotateCcw } from 'lucide-react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition';
import { useLanguageStore } from '@/stores/languageStore';
import './living.css';

interface AskVoiceProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The land the question is about, as shown in the ask panel. Empty when the farmer has no land. */
  landLabel: string;
  /** The farmer's words, as text. The caller sends them to the chat. */
  onAsk: (text: string) => void;
  onType: () => void;
}

/**
 * The farmer speaks a question in the app language; it is turned into text and
 * handed to the chat as the farmer's own message.
 *
 * Speech-to-text is the chat mic's own hook (one engine: the phone's recogniser
 * in the installed app, the browser's on the web). Nothing is sent anywhere from
 * here — the chat does the sending, so a spoken question and a typed one take
 * exactly the same path.
 */
export function AskVoice({ open, onOpenChange, landLabel, onAsk, onType }: AskVoiceProps) {
  const { t } = useTranslation();
  const language = useLanguageStore((s) => s.currentLanguage);
  const [partial, setPartial] = useState('');
  const [finalText, setFinalText] = useState('');
  // True once a listening attempt has started and ended, so "did not hear you" is not shown before the mic opens.
  const [ended, setEnded] = useState(false);
  const wasListening = useRef(false);

  const { isListening, startListening, stopListening } = useSpeechRecognition({
    language,
    onPartial: setPartial,
    onTranscript: (text) => setFinalText(text.trim()),
  });

  const listen = () => {
    setPartial('');
    setFinalText('');
    setEnded(false);
    void startListening().then(() => {
      // The mic did not open (no permission, or no recogniser on this phone).
      window.setTimeout(() => { if (!wasListening.current) setEnded(true); }, 600);
    });
  };

  useEffect(() => {
    if (open) listen();
    else { stopListening(); wasListening.current = false; }
    // Opening and closing are the only triggers; the recogniser's own callbacks drive the rest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (isListening) wasListening.current = true;
    else if (wasListening.current) { wasListening.current = false; setEnded(true); }
  }, [isListening]);

  // A finished sentence is shown for a moment, so the farmer sees what was understood, then sent.
  useEffect(() => {
    if (!open || !finalText) return;
    const id = window.setTimeout(() => onAsk(finalText), 900);
    return () => window.clearTimeout(id);
  }, [open, finalText, onAsk]);

  const heard = finalText || partial;
  const state: 'listening' | 'heard' | 'silent' = finalText ? 'heard' : isListening || !ended ? 'listening' : 'silent';

  const done = () => {
    stopListening();
    if (!finalText && partial.trim()) setFinalText(partial.trim());
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="rounded-t-[28px] border-0">
        <DrawerHeader className="items-center gap-3 pb-0">
          {landLabel && (
            <span className="lf-pill lf-pill-sm mx-auto w-fit max-w-full border border-border bg-background text-foreground">
              <MapPinned size={16} aria-hidden className="shrink-0 text-primary" />
              <span className="truncate">{landLabel}</span>
            </span>
          )}
          <DrawerTitle className="sr-only">{t('living.ask.speak')}</DrawerTitle>
        </DrawerHeader>

        <div className="flex flex-col items-center gap-3 px-[var(--lf-gut)] pt-3" style={{ paddingBottom: 'calc(1.25rem + var(--safe-bottom))' }}>
          <div className="lf-voice" data-state={state} aria-hidden>
            <span className="lf-voice-halo" />
            <span className="lf-voice-halo" />
            <span className="lf-ask-orb"><Mic size={40} strokeWidth={2.2} /></span>
          </div>

          <p className="lf-lab text-primary" role="status" aria-live="polite">
            {t(state === 'heard' ? 'living.ask.heard' : state === 'silent' ? 'living.ask.silent' : 'living.ask.listening')}
          </p>

          <div className="lf-voice-bars" data-state={state} aria-hidden>
            {Array.from({ length: 11 }, (_, i) => <span key={i} style={{ ['--i' as string]: i }} />)}
          </div>

          {/* The farmer's own words, live. Words still being heard are lighter than the ones already settled. */}
          <p className="min-h-[4.2em] max-w-md text-center font-bold leading-snug" style={{ fontSize: 'var(--lf-fs-brief)', overflowWrap: 'anywhere' }}>
            {heard
              ? <span className={finalText ? 'text-foreground' : 'text-muted-foreground'}>{heard}</span>
              : <span className="font-medium text-muted-foreground">{state === 'silent' ? '' : t('living.ask.speakNow')}</span>}
          </p>

          <div className="flex w-full max-w-md flex-wrap justify-center gap-3">
            <button type="button" onClick={onType} className="lf-pill border-2 border-border bg-background font-semibold text-foreground" style={{ minHeight: 52 }}>
              <Keyboard size={20} aria-hidden />
              {t('living.ask.typeInstead')}
            </button>
            {state === 'silent' ? (
              <button type="button" onClick={listen} className="lf-pill bg-primary font-semibold text-primary-foreground" style={{ minHeight: 52 }}>
                <RotateCcw size={20} aria-hidden />
                {t('living.ask.tryAgain')}
              </button>
            ) : (
              <button type="button" onClick={done} disabled={state === 'heard'} className="lf-pill bg-primary font-semibold text-primary-foreground disabled:opacity-60" style={{ minHeight: 52 }}>
                {t('living.ask.done')}
              </button>
            )}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
