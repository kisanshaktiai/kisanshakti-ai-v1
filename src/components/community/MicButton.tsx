import { Mic, Square } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition';
import { cn } from '@/lib/utils';

/** Speak instead of typing. Uses the phone's own speech service, like the Ask panel. */
export function MicButton({ language, onText, big }: { language: string; onText: (text: string) => void; big?: boolean }) {
  const { t } = useTranslation();
  const { isListening, isSupported, startListening, stopListening } = useSpeechRecognition({ language, onTranscript: (text) => onText(text.trim()) });
  const tap = () => {
    if (isListening) stopListening();
    else if (isSupported) void startListening();
    else toast.error(t('social.post.recording_error'));
  };
  const Icon = isListening ? Square : Mic;
  return (
    <button
      type="button"
      onClick={tap}
      aria-pressed={isListening}
      aria-label={isListening ? undefined : t('social.hub.speak')}
      className={cn(
        'inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        big ? 'lf-lab px-5' : 'w-12',
        isListening ? 'bg-destructive text-destructive-foreground' : 'bg-primary/10 text-primary',
      )}
    >
      <Icon className={cn('h-5 w-5', isListening && 'fill-current')} aria-hidden />
      {big && <span>{t(isListening ? 'social.hub.listening' : 'social.hub.speak')}</span>}
    </button>
  );
}
