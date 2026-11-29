import { Volume2, Leaf, CloudSun, Bug, Droplets, ArrowUpRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTextToSpeech } from '@/hooks/useTextToSpeech';
import { useLanguageStore } from '@/stores/languageStore';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';
import '@/living/living.css';

interface GeneralChatWelcomeCardProps {
  onQuickAction?: (action: string) => void;
}

/** Starter topics. The words shown and the question sent both come from the language files. */
const STARTERS = [
  { key: 'crop', icon: Leaf },
  { key: 'weather', icon: CloudSun },
  { key: 'pest', icon: Bug },
  { key: 'irrigation', icon: Droplets },
] as const;

/**
 * Opening panel of the general (no single land) conversation: a greeting, four
 * starter topics and three example questions. Tapping any of them sends that
 * question in the farmer's language.
 */
export function GeneralChatWelcomeCard({ onQuickAction }: GeneralChatWelcomeCardProps) {
  const { t } = useTranslation();
  const langStore = useLanguageStore();
  const language = (langStore as any).selectedLanguage || 'en';
  const { user } = useAuthStore();

  // The verified profile save updates this store immediately, so the greeting
  // cannot show a stale name or depend on a second direct table read.
  const farmerName = user?.fullName || user?.name || '';

  const { speak, isSpeaking, stop } = useTextToSpeech({ language });

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return t('common.goodMorning', 'Good Morning');
    if (hour < 17) return t('common.goodAfternoon', 'Good Afternoon');
    return t('common.goodEvening', 'Good Evening');
  };

  const intro = t('chat.askAgricultureQueries', 'Ask me anything about farming, crops, weather, or pest control. I am here to help!');
  const heading = farmerName ? `${farmerName}!` : t('chat.welcomeTitle', 'Welcome!');

  const handleReadAloud = () => {
    if (isSpeaking) {
      stop();
    } else {
      speak(`${getGreeting()} ${heading} ${intro}`);
    }
  };

  const examples = [
    t('chat.exampleQuestion1', 'What fertilizer should I use for wheat?'),
    t('chat.exampleQuestion2', 'How to identify pest damage?'),
    t('chat.exampleQuestion3', 'Best time to harvest rice?'),
  ];

  return (
    <section className="space-y-5">
      <div className="flex items-start gap-3">
        <span className="lf-spark mt-1.5" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="lf-cap text-muted-foreground">{getGreeting()}</p>
          <h3 className="break-words font-bold leading-snug text-foreground" style={{ fontSize: 'var(--lf-fs-brief)' }}>
            {heading}
          </h3>
        </div>
        <button
          type="button"
          onClick={handleReadAloud}
          aria-pressed={isSpeaking}
          aria-label={t(isSpeaking ? 'living.stop' : 'living.listen')}
          className={cn(
            'lf-round shrink-0 ring-1 ring-inset ring-border',
            isSpeaking ? 'bg-primary text-primary-foreground' : 'bg-background text-primary',
          )}
        >
          <Volume2 className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <p className="leading-relaxed text-muted-foreground" style={{ fontSize: 'var(--lf-fs-body)' }}>{intro}</p>

      <div className="grid grid-cols-2 gap-2">
        {STARTERS.map(({ key, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => onQuickAction?.(t(`chat.starters.${key}.query`))}
            className="flex min-h-[64px] items-center gap-3 rounded-2xl border border-border bg-background px-3 text-start active:bg-muted"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[32%] bg-primary/10 text-primary">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="lf-lab min-w-0 break-words text-foreground">{t(`chat.starters.${key}.label`)}</span>
          </button>
        ))}
      </div>

      <div className="space-y-2">
        <p className="lf-cap font-semibold text-muted-foreground">{t('chat.exampleQuestions', 'Try asking')}</p>
        <ul className="divide-y divide-border rounded-2xl border border-border">
          {examples.map((question) => (
            <li key={question}>
              <button
                type="button"
                onClick={() => onQuickAction?.(question)}
                className="flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-start active:bg-muted"
              >
                <span className="lf-lab min-w-0 flex-1 font-medium text-foreground">{question}</span>
                <ArrowUpRight className="h-5 w-5 shrink-0 text-muted-foreground rtl:-scale-x-100" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
