import { useState } from 'react';
import { Flag, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { communityApi } from '@/services/communityApi';
import type { CommunityReply, ReportReason } from '@/types/community';
import { Byline } from './Byline';
import { dirOf } from './communityLook';
import { LanguageSwitch } from './LanguageSwitch';
import { ReportReasonSheet } from './ReportReasonSheet';

interface Props {
  what: 'comment' | 'group_message';
  reply: CommunityReply;
  language: string;
  translation: string | null;
  translating: boolean;
  onGone: () => void;
}

/** One reply or group message, readable in the reader's language. The farmer's own words sit on a soft tint. */
export function ReplyRow({ what, reply, language, translation, translating, onGone }: Props) {
  const { t } = useTranslation();
  const [side, setSide] = useState<'from' | 'to'>('to');
  const [reporting, setReporting] = useState(false);
  const translatable = !!reply.language && reply.language !== language;
  const translated = translatable && side === 'to' && !!translation;
  const shownLanguage = translated ? language : reply.language ?? language;

  const act = async (work: () => Promise<unknown>, done: string) => {
    try { await work(); toast.success(t(done)); onGone(); } catch { toast.error(t('social.hub.problem.failed')); }
  };

  return (
    <li className={cn('rounded-[var(--lf-r)] border border-border p-3', reply.mine ? 'bg-primary/5' : 'bg-card')}>
      <div className="flex items-center">
        <Byline author={reply.author} at={reply.created_at} mine={reply.mine} small />
        <button
          type="button"
          onClick={() => (reply.mine ? void act(() => communityApi.remove(what, reply.id), 'social.hub.removed') : setReporting(true))}
          aria-label={t(reply.mine ? 'common.delete' : 'social.hub.report')}
          className="-me-1.5 -mt-1.5 grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground active:bg-muted"
        >
          {reply.mine ? <Trash2 className="h-4 w-4" aria-hidden /> : <Flag className="h-4 w-4" aria-hidden />}
        </button>
      </div>
      <p lang={shownLanguage} dir={dirOf(shownLanguage)} className="lf-read mt-2 whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]">
        {translated ? translation : reply.content}
      </p>
      {translatable && (
        <div className="mt-2">
          <LanguageSwitch from={reply.language!} to={language} showing={side} onShow={setSide} busy={translating && side === 'to'} label={t('social.hub.read_in')} />
        </div>
      )}
      <ReportReasonSheet open={reporting} onClose={() => setReporting(false)}
        onSubmit={(r: ReportReason) => void act(() => communityApi.report(what, reply.id, r), 'social.hub.reported')} />
    </li>
  );
}
