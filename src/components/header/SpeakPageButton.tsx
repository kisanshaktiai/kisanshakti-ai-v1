import { useCallback, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Volume2, VolumeX, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSpeech } from '@/hooks/useSpeech';
import { useLanguageStore } from '@/stores/languageStore';
import { usePageReader } from '@/hooks/usePageReader';
import { hapticFeedback } from '@/lib/haptics';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

/**
 * Speak-this-page — header TTS for low-literacy users.
 *
 * Reads the text currently visible inside the <main> scroll container in the
 * user's selected language (Hindi / Marathi / English / ...).
 *
 *  - Tap once  → speak visible viewport
 *  - Tap again → stop
 *  - Auto-stops on route change
 *
 * Production hardening:
 *  - getBoundingClientRect-based visibility (offset chain bugs fixed)
 *  - includes interactive cards (button/a) so card titles get read
 *  - haptic + toast feedback
 *  - distinct loading vs speaking icon state
 *  - clean sentence-boundary truncation at ~1500 chars
 *  - aria-pressed for toggle semantics
 */

export function SpeakPageButton() {
  const { t } = useTranslation();
  const { currentLanguage } = useLanguageStore();
  const location = useLocation();

  const { speak, stop, isSpeaking, isLoading } = useSpeech({
    language: currentLanguage,
  });

  // Auto-stop on route change so speech doesn't bleed across pages.
  useEffect(() => {
    if (isSpeaking || isLoading) stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  const collectVisibleText = usePageReader();

  const onClick = useCallback(async () => {
    hapticFeedback('light');

    if (isSpeaking || isLoading) {
      stop();
      return;
    }

    const text = collectVisibleText();
    if (!text) {
      toast({
        title: t('common.no_readable_text', 'Nothing to read here'),
        description: t(
          'common.no_readable_text_hint',
          'Scroll to a section with text and try again.'
        ),
      });
      return;
    }

    const result = await speak(text, currentLanguage);
    if (!result.success) {
      hapticFeedback('error');
      toast({
        title: t('common.tts_failed', 'Could not read this page'),
        description: result.error,
        variant: 'destructive',
      });
    }
  }, [
    collectVisibleText,
    currentLanguage,
    isLoading,
    isSpeaking,
    speak,
    stop,
    t,
  ]);

  const active = isSpeaking || isLoading;

  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      aria-label={
        active
          ? t('common.stop_speaking', 'Stop speaking')
          : t('common.speak_this_page', 'Speak this page')
      }
      className={cn(
        'shrink-0 h-9 w-9 rounded-full flex items-center justify-center',
        'bg-card/80 border border-border/60',
        'hover:bg-accent/50 active:scale-95 transition-all',
        active && 'bg-primary/10 border-primary/40 text-primary'
      )}
    >
      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : isSpeaking ? (
        <VolumeX className="h-4 w-4 motion-safe:animate-pulse" />
      ) : (
        <Volume2 className="h-4 w-4" />
      )}
    </button>
  );
}
