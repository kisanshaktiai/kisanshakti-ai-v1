import { memo, useState } from 'react';
import { Bookmark, Flag, MessageCircle, MoreHorizontal, Share2, Square, Trash2, Volume2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { usePostActions, useRefreshCommunity } from '@/hooks/useCommunity';
import { useSpeech } from '@/hooks/useSpeech';
import { cn } from '@/lib/utils';
import { communityApi } from '@/services/communityApi';
import type { CommunityPost, ReportReason } from '@/types/community';
import { Byline } from './Byline';
import { CommentsSheet } from './CommentsSheet';
import { dirOf, KINDS, REACTIONS } from './communityLook';
import { ImageLightbox } from './ImageLightbox';
import { LanguageSwitch } from './LanguageSwitch';
import { ReportReasonSheet } from './ReportReasonSheet';

interface Props {
  post: CommunityPost;
  language: string;
  translation: string | null;
  translating: boolean;
  onTag: (tag: string) => void;
}

const LONG_TEXT = 260;
const round = 'grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export const PostCard = memo(function PostCard({ post, language, translation, translating, onTag }: Props) {
  const { t } = useTranslation();
  const [side, setSide] = useState<'from' | 'to'>('to');
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState<'comments' | 'report' | 'delete' | 'photo' | null>(null);
  const { react, save, patch } = usePostActions();
  const refresh = useRefreshCommunity();
  const { speak, stop, isSpeaking, isLoading } = useSpeech();

  const original = post.content ?? '';
  const translatable = !!post.language && post.language !== language && !!original.trim();
  const translated = translatable && side === 'to' && !!translation;
  const shown = translated ? translation! : original;
  const shownLanguage = translated ? language : post.language ?? language;
  const kind = KINDS.find((k) => k.key === post.kind);
  const photo = post.images[0];

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ text: shown, url: `${window.location.origin}/app/community` });
      else { await navigator.clipboard.writeText(shown); toast.success(t('social.post.share_copied')); }
    } catch { /* closed by the farmer */ }
  };
  const remove = async () => {
    try {
      if (!(await communityApi.remove('post', post.id))) throw new Error('not removed');
      patch(post.id, () => null);
      toast.success(t('social.hub.removed'));
    } catch { toast.error(t('social.hub.problem.failed')); }
  };
  const report = async (reason: ReportReason) => {
    try {
      await communityApi.report('post', post.id, reason);
      patch(post.id, () => null);
      toast.success(t('social.hub.reported'));
    } catch { toast.error(t('social.hub.problem.failed')); }
  };

  return (
    <article className="overflow-hidden rounded-[var(--lf-r)] border border-border bg-card [contain-intrinsic-size:auto_340px] [content-visibility:auto]">
      <header className="flex items-center gap-1 py-3 pl-4 pr-1.5 rtl:pl-1.5 rtl:pr-4">
        <Byline author={post.author} at={post.created_at} mine={post.mine} />
        <DropdownMenu>
          <DropdownMenuTrigger aria-label={t('common.more')} className={round}><MoreHorizontal className="h-5 w-5" aria-hidden /></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {post.mine ? (
              <DropdownMenuItem onSelect={() => setSheet('delete')} className="lf-lab min-h-12 gap-2 text-destructive">
                <Trash2 className="h-5 w-5" aria-hidden />{t('social.hub.remove')}
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={() => setSheet('report')} className="lf-lab min-h-12 gap-2 text-destructive">
                <Flag className="h-5 w-5" aria-hidden />{t('social.post.report')}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      {(kind || translatable) && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 pb-2.5">
          {kind && (
            <span className="lf-cap inline-flex items-center gap-1.5 font-semibold text-foreground">
              <kind.icon className="h-4 w-4" style={{ color: `hsl(var(${kind.tone}))` }} aria-hidden />
              {t(`social.hub.kind.${kind.key}`)}
            </span>
          )}
          {translatable && (
            <LanguageSwitch from={post.language!} to={language} showing={side} onShow={setSide} busy={translating && side === 'to'} label={t('social.hub.read_in')} />
          )}
        </div>
      )}

      {original && (
        <div className="px-4 pb-3">
          <p lang={shownLanguage} dir={dirOf(shownLanguage)} className={cn('lf-read whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]', !open && shown.length > LONG_TEXT && 'line-clamp-6')}>
            {shown}
          </p>
          {shown.length > LONG_TEXT && (
            <button type="button" onClick={() => setOpen((v) => !v)} className="lf-lab min-h-11 text-primary">
              {t(open ? 'social.post.show_less' : 'social.post.read_more')}
            </button>
          )}
        </div>
      )}

      {photo && (
        <button type="button" onClick={() => setSheet('photo')} className="block w-full bg-muted" aria-label={t('social.hub.open_photo')}>
          <img src={photo} alt="" loading="lazy" decoding="async" className="aspect-[4/3] w-full object-cover" />
        </button>
      )}

      {post.tags.length > 0 && (
        <div className="flex flex-wrap gap-x-3 px-4 pt-1">
          {post.tags.map((tag) => (
            <button key={tag} type="button" onClick={() => onTag(tag)} className="lf-cap min-h-11 max-w-full truncate font-semibold text-primary">#{tag}</button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-3 gap-2 px-3 pt-2">
        {REACTIONS.map(({ key, icon: Icon }) => {
          const on = post.my_reactions.includes(key);
          return (
            <button
              key={key}
              type="button"
              aria-pressed={on}
              onClick={() => react.mutate({ id: post.id, type: key, on: !on })}
              className={cn(
                'flex min-h-12 min-w-0 flex-col items-center justify-center rounded-2xl px-1 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                on ? 'bg-primary/10 text-primary ring-1 ring-primary/40' : 'bg-muted/60 text-foreground',
              )}
            >
              <span className="flex items-center gap-1.5">
                <Icon className={cn('h-4 w-4 shrink-0', on && 'fill-current')} aria-hidden />
                {post[key] > 0 && <span className="lf-cap font-bold tabular-nums" style={{ lineHeight: 1.2 }}>{post[key]}</span>}
              </span>
              <span className="lf-cap line-clamp-1 max-w-full [overflow-wrap:anywhere]" style={{ lineHeight: 1.45 }}>{t(`social.reactions.${key}`)}</span>
            </button>
          );
        })}
      </div>

      <footer className="flex items-center px-2 py-1.5">
        <button type="button" onClick={() => setSheet('comments')} className="lf-lab mr-auto flex min-h-11 min-w-0 items-center gap-2 rounded-full px-3 text-foreground active:bg-muted rtl:ml-auto rtl:mr-0">
          <MessageCircle className="h-5 w-5 shrink-0" aria-hidden />
          <span className="truncate">{t('social.hub.reply')}</span>
          {post.comments > 0 && <span className="tabular-nums text-muted-foreground">{post.comments}</span>}
        </button>
        {original && (
          <button type="button" onClick={() => (isSpeaking ? stop() : void speak(shown, shownLanguage))} disabled={isLoading} aria-pressed={isSpeaking} aria-label={t('social.post.listen')} className={cn(round, isSpeaking && 'text-primary')}>
            {isSpeaking ? <Square className="h-4 w-4 fill-current" aria-hidden /> : <Volume2 className={cn('h-5 w-5', isLoading && 'opacity-40')} aria-hidden />}
          </button>
        )}
        <button type="button" onClick={() => void share()} aria-label={t('social.post.share')} className={round}><Share2 className="h-5 w-5" aria-hidden /></button>
        <button type="button" onClick={() => save.mutate({ id: post.id, on: !post.saved })} aria-pressed={post.saved} aria-label={t('social.post.save')} className={cn(round, post.saved && 'text-primary')}>
          <Bookmark className={cn('h-5 w-5', post.saved && 'fill-current')} aria-hidden />
        </button>
      </footer>

      {sheet === 'comments' && (
        <CommentsSheet postId={post.id} language={language} onClose={() => setSheet(null)}
          onCount={(n) => patch(post.id, (p) => ({ ...p, comments: Math.max(0, p.comments + n) }))} />
      )}
      <ReportReasonSheet open={sheet === 'report'} onClose={() => setSheet(null)} onSubmit={(r) => void report(r)} />
      <ImageLightbox src={sheet === 'photo' ? photo : null} onClose={() => setSheet(null)} />
      <AlertDialog open={sheet === 'delete'} onOpenChange={(v) => !v && setSheet(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{t('social.hub.remove_ask')}</AlertDialogTitle></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => { void remove().then(() => refresh('topics')); }}>{t('social.hub.remove')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </article>
  );
});
