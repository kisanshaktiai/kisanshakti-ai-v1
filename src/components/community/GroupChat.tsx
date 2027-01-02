import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, LogOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CropImage } from '@/components/crops/CropImage';
import { useGroupMessages, useTranslations } from '@/hooks/useCommunity';
import { communityApi } from '@/services/communityApi';
import { ListSkeleton, LoadProblem, Nothing } from './ListStates';
import { ReplyBar } from './ReplyBar';
import { ReplyRow } from './ReplyRow';

export interface OpenGroup { id: string; name: string; cropId: string | null; icon: string | null; canLeave: boolean }

/** A group's talk over the whole screen, newest at the bottom, every message in the reader's language. */
export function GroupChat({ group, language, onClose, onLeave }: { group: OpenGroup; language: string; onClose: () => void; onLeave: () => void }) {
  const { t } = useTranslation();
  const { data, isLoading, isError, refetch } = useGroupMessages(group.id, language);
  const { translationOf, isTranslating } = useTranslations('group_message', data, language);

  const list = useRef<HTMLDivElement>(null);
  const newest = data?.[data.length - 1]?.id;
  const placed = useRef(false);
  useEffect(() => {
    const el = list.current;
    if (!el || !newest) return;
    // Follow new messages only when the farmer is already at the bottom, so reading older ones is not disturbed.
    if (!placed.current || el.scrollHeight - el.scrollTop - el.clientHeight < 320) el.scrollTop = el.scrollHeight;
    placed.current = true;
  }, [newest]);

  // Escape closes the talk, not the page.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const round = 'lf-round shrink-0 border border-border bg-card text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={group.name} className="fixed inset-0 flex flex-col bg-background" style={{ paddingTop: 'var(--safe-top, 0px)', zIndex: 60 }}>
      <header className="flex shrink-0 items-center gap-3 border-b border-border px-3 py-2">
        <button type="button" onClick={onClose} aria-label={t('common.back')} className={round}><ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden /></button>
        {(group.cropId || group.icon) && <CropImage cropId={group.cropId} cropName="" fallbackIcon={group.icon} size={44} thumbOnly />}
        <h2 className="lf-head min-w-0 flex-1 truncate text-foreground">{group.name}</h2>
        {group.canLeave && <button type="button" onClick={onLeave} aria-label={t('social.groups.leave')} className={round}><LogOut className="h-5 w-5" aria-hidden /></button>}
      </header>
      <div ref={list} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3">
        {isLoading ? <ListSkeleton small /> : isError ? <LoadProblem onRetry={() => void refetch()} /> : !data?.length ? (
          <Nothing title={t('social.groups.no_messages')} />
        ) : (
          <ul className="mx-auto max-w-2xl space-y-2.5">
            {data.map((m) => (
              <ReplyRow key={m.id} what="group_message" reply={m} language={language} translation={translationOf(m)} translating={isTranslating(m)} onGone={() => void refetch()} />
            ))}
          </ul>
        )}
      </div>
      <ReplyBar language={language} placeholder={t('social.groups.type_message')}
        onSend={async (text) => { await communityApi.message(group.id, text, language); await refetch(); if (list.current) list.current.scrollTop = list.current.scrollHeight; }} />
    </div>,
    document.body,
  );
}
