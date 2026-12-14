import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition';

interface LandVoiceCaptureProps {
  language: string; // BCP-47 e.g. "hi-IN", "mr-IN", "en-IN"
  onTranscript: (text: string) => void;
  className?: string;
  /** Round button only; the hint is its label and what is heard shows in a bubble above it. */
  compact?: boolean;
}

const LANG_MAP: Record<string, string> = {
  en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN', pa: 'pa-IN', ta: 'ta-IN',
  te: 'te-IN', kn: 'kn-IN', gu: 'gu-IN', bn: 'bn-IN',
};

export function LandVoiceCapture({ language, onTranscript, className, compact }: LandVoiceCaptureProps) {
  const { t, i18n } = useTranslation();
  const [partial, setPartial] = useState('');
  const bcp47 = LANG_MAP[language] || LANG_MAP[i18n.language?.split('-')[0]] || 'en-IN';
  const finalRef = useRef('');
  // Compact mode: the "hold to talk" hint shows above the button for a few seconds after the page opens.
  const [hint, setHint] = useState(!!compact);
  useEffect(() => {
    if (!compact) return;
    const id = window.setTimeout(() => setHint(false), 6000);
    return () => window.clearTimeout(id);
  }, [compact]);

  const { isListening, isSupported, startListening, stopListening } = useSpeechRecognition({
    language: bcp47,
    onTranscript: (text) => {
      finalRef.current = text;
      setPartial('');
      if (text?.trim()) onTranscript(text.trim());
    },
    onPartial: (text) => setPartial(text),
  });

  // Hold-to-talk: pointerdown starts, pointerup stops.
  const handleDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isSupported) return;
    finalRef.current = '';
    setPartial('');
    if (navigator.vibrate) navigator.vibrate(10);
    startListening();
  };
  const handleUp = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isListening) stopListening();
  };

  useEffect(() => () => { if (isListening) stopListening(); }, [isListening, stopListening]);

  if (!isSupported && compact) return null;
  if (!isSupported) {
    return (
      <button
        type="button"
        disabled
        className={cn(
          'flex items-center justify-center gap-2 rounded-2xl px-4 py-3 bg-muted text-muted-foreground text-sm',
          className,
        )}
      >
        <MicOff className="h-4 w-4" />
        {t('lands.smartConfirm.voiceUnsupported', { defaultValue: 'Voice not supported' })}
      </button>
    );
  }

  if (compact) {
    return (
      <div className={cn('relative shrink-0', className)}>
        {(isListening || hint) && (
          <span role="status" className="lf-cap absolute bottom-full start-0 mb-2 w-max max-w-[70vw] rounded-2xl border border-border bg-card px-3 py-2 text-foreground shadow-sm" style={{ lineHeight: 1.4 }}>
            {isListening
              ? (partial || t('lands.smartConfirm.listening', { defaultValue: 'Listening…' }))
              : t('lands.smartConfirm.holdToTalk', { defaultValue: 'Hold to talk' })}
          </span>
        )}
        <button
          type="button"
          onPointerDown={(e) => { setHint(false); handleDown(e); }}
          onPointerUp={handleUp}
          onPointerCancel={handleUp}
          onPointerLeave={handleUp}
          onContextMenu={(e) => e.preventDefault()}
          className={cn(
            'grid h-14 w-14 place-items-center rounded-full border select-none touch-none transition-colors',
            isListening ? 'border-destructive bg-destructive text-destructive-foreground' : 'border-primary/30 bg-primary/10 text-primary',
          )}
          aria-label={t('lands.smartConfirm.holdToTalk', { defaultValue: 'Hold to talk' })}
          title={t('lands.smartConfirm.holdToTalk', { defaultValue: 'Hold to talk' })}
        >
          <Mic className="h-6 w-6" aria-hidden />
        </button>
      </div>
    );
  }

  return (
    <div className={cn('flex flex-col items-center gap-1', className)}>
      <button
        type="button"
        onPointerDown={handleDown}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
        onPointerLeave={handleUp}
        className={cn(
          'flex items-center justify-center gap-2 rounded-full h-14 w-14',
          'transition-colors select-none touch-none',
          isListening
            ? 'bg-destructive text-destructive-foreground animate-pulse'
            : 'bg-primary text-primary-foreground',
        )}
        aria-label={t('lands.smartConfirm.holdToTalk', { defaultValue: 'Hold to talk' })}
      >
        {isListening ? <Loader2 className="h-6 w-6 animate-spin" /> : <Mic className="h-6 w-6" />}
      </button>
      <span className="lf-fs-cap text-muted-foreground">
        {isListening
          ? (partial || t('lands.smartConfirm.listening', { defaultValue: 'Listening…' }))
          : t('lands.smartConfirm.holdToTalk', { defaultValue: 'Hold to talk' })}
      </span>
    </div>
  );
}
