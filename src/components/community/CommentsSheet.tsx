import { useTranslation } from 'react-i18next';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useComments, useTranslations } from '@/hooks/useCommunity';
import { communityApi } from '@/services/communityApi';
import { ReplyBar } from './ReplyBar';
import { ReplyRow } from './ReplyRow';
import { ListSkeleton, LoadProblem, Nothing } from './ListStates';

interface Props { postId: string; language: string; onClose: () => void; onCount: (change: number) => void }

export function CommentsSheet({ postId, language, onClose, onCount }: Props) {
  const { t } = useTranslation();
  const { data, isLoading, isError, refetch } = useComments(postId, language, true);
  const { translationOf, isTranslating } = useTranslations('comment', data, language);

  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="bottom" className="flex h-[86dvh] flex-col gap-0 overflow-hidden p-0 pb-0">
        <SheetHeader className="shrink-0 border-b border-border px-4 py-3.5 text-start"><SheetTitle className="lf-head">{t('social.hub.replies')}</SheetTitle></SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3">
          {isLoading ? <ListSkeleton small /> : isError ? <LoadProblem onRetry={() => void refetch()} /> : !data?.length ? (
            <Nothing title={t('social.hub.no_replies')} />
          ) : (
            <ul className="mx-auto max-w-2xl space-y-2.5">
              {data.map((c) => (
                <ReplyRow key={c.id} what="comment" reply={c} language={language} translation={translationOf(c)} translating={isTranslating(c)}
                  onGone={() => { onCount(-1); void refetch(); }} />
              ))}
            </ul>
          )}
        </div>
        <ReplyBar language={language} placeholder={t('social.hub.write_reply')}
          onSend={async (text) => { await communityApi.comment(postId, text, language); onCount(1); await refetch(); }} />
      </SheetContent>
    </Sheet>
  );
}
