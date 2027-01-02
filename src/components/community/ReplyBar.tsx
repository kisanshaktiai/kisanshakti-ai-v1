import { useState } from 'react';
import { Loader2, SendHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CommunityError } from '@/services/communityApi';
import { MicButton } from './MicButton';

/** One line to write or speak in, for replies and group messages. The text stays until the server has taken it. */
export function ReplyBar({ language, placeholder, onSend }: { language: string; placeholder: string; onSend: (text: string) => Promise<unknown> }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const send = async () => {
    const value = text.trim();
    if (!value || sending) return;
    setSending(true);
    setProblem(null);
    try {
      await onSend(value);
      setText('');
    } catch (e) {
      setProblem(t(`social.hub.problem.${e instanceof CommunityError ? e.code : 'failed'}`));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="shrink-0 border-t border-border bg-background px-3 pt-2.5" style={{ paddingBottom: 'calc(0.625rem + var(--safe-bottom, 0px))' }}>
      {problem && <p role="alert" className="lf-cap mb-2 text-destructive">{problem}</p>}
      <div className="mx-auto flex max-w-2xl items-end gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={Math.min(4, text.split('\n').length + Math.floor(text.length / 34))}
          maxLength={2000}
          placeholder={placeholder}
          aria-label={placeholder}
          className="min-h-12 min-w-0 flex-1 resize-none rounded-3xl border border-border bg-card px-4 py-2.5 text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          style={{ fontSize: 'max(16px, var(--lf-fs-body))' }}
        />
        {text.trim() ? (
          <button
            type="button"
            onClick={() => void send()}
            disabled={sending}
            aria-label={t('social.groups.send')}
            className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-60"
          >
            {sending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <SendHorizontal className="h-5 w-5 rtl:rotate-180" aria-hidden />}
          </button>
        ) : (
          <MicButton language={language} onText={(heard) => setText((old) => (old ? `${old} ${heard}` : heard))} />
        )}
      </div>
    </div>
  );
}
