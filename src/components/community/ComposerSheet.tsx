import { useRef, useState } from 'react';
import { ImagePlus, Loader2, Sparkles, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useRefreshCommunity } from '@/hooks/useCommunity';
import { cn } from '@/lib/utils';
import { CommunityError, communityApi } from '@/services/communityApi';
import type { PostKind } from '@/types/community';
import { compressImageForStorage } from '@/utils/chatImageStorage';
import { KINDS } from './communityLook';
import { MicButton } from './MicButton';

interface Props { startWith: PostKind; language: string; onClose: () => void; onPosted: () => void }

const readFile = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

/** Write, speak or show a photo. The text stays here until the server has taken it. */
export function ComposerSheet({ startWith, language, onClose, onPosted }: Props) {
  const { t } = useTranslation();
  const refresh = useRefreshCommunity();
  const [kind, setKind] = useState(startWith);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<string | null>(null); // data URL of the small copy that is sent
  const [busy, setBusy] = useState<'photo' | 'improve' | 'post' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const photoData = photo?.split(',')[1];
  const ready = !!text.trim() || !!photo;

  const say = (e: unknown) => setProblem(t(`social.hub.problem.${e instanceof CommunityError ? e.code : 'failed'}`));

  const pick = async (chosen: File | undefined) => {
    if (!chosen) return;
    setBusy('photo');
    setProblem(null);
    try {
      // Drawn again at a small size: less data to send, and the place stored inside the photo is not passed on.
      const { blob } = await compressImageForStorage(await readFile(chosen));
      setPhoto(await readFile(new File([blob], 'photo', { type: blob.type })));
    } catch { setProblem(t('social.hub.problem.photo')); } finally { setBusy(null); }
  };

  const improve = async () => {
    setBusy('improve');
    setProblem(null);
    try {
      const r = await communityApi.improve({ text: text.trim(), image: photoData, language });
      if (r.caption) setText([r.caption, (r.hashtags ?? []).map((h) => `#${h.replace(/^#/, '')}`).join(' ')].filter(Boolean).join('\n\n'));
    } catch (e) { say(e); } finally { setBusy(null); }
  };

  const post = async () => {
    setBusy('post');
    setProblem(null);
    try {
      await communityApi.publish({ text: text.trim(), language, kind, image: photoData });
      toast.success(t('social.hub.posted'));
      void refresh('feed');
      void refresh('topics');
      onPosted();
    } catch (e) { say(e); setBusy(null); }
  };

  return (
    <Sheet open onOpenChange={(v) => !v && busy !== 'post' && onClose()}>
      <SheetContent side="bottom" className="flex flex-col gap-0 p-0">
        <SheetHeader className="px-4 pb-3 pt-4 text-start"><SheetTitle className="lf-head">{t('social.hub.compose')}</SheetTitle></SheetHeader>

        <div role="radiogroup" aria-label={t('social.hub.compose')} className="grid grid-cols-3 gap-2 px-4">
          {KINDS.map(({ key, icon: Icon, tone }) => (
            <button key={key} type="button" role="radio" aria-checked={kind === key} onClick={() => setKind(key)}
              className={cn('flex min-h-[4.5rem] min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border px-1 py-2 text-center',
                kind === key ? 'border-primary bg-primary/10 text-foreground' : 'border-border bg-card text-muted-foreground')}>
              <Icon className="h-5 w-5" style={{ color: `hsl(var(${tone}))` }} aria-hidden />
              <span className="lf-cap font-semibold" style={{ lineHeight: 1.25 }}>{t(`social.hub.kind.${key}`)}</span>
            </button>
          ))}
        </div>

        <div className="mx-4 mt-3 rounded-[var(--lf-r)] border border-border bg-card focus-within:border-primary">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} maxLength={2000}
            placeholder={t(`social.hub.prompt.${kind}`)} aria-label={t(`social.hub.prompt.${kind}`)}
            className="block w-full resize-none bg-transparent px-4 pt-3 text-foreground placeholder:text-muted-foreground focus-visible:outline-none"
            style={{ fontSize: 'max(16px, var(--lf-fs-body))', lineHeight: 1.6 }} />
          {photo && (
            <div className="relative mx-3 mb-3 w-32">
              <img src={photo} alt="" className="aspect-[4/3] w-full rounded-xl object-cover" />
              <button type="button" onClick={() => setPhoto(null)} aria-label={t('social.hub.remove_photo')}
                className="absolute -right-3 -top-3 grid h-11 w-11 place-items-center"><span className="grid h-7 w-7 place-items-center rounded-full bg-foreground text-background"><X className="h-4 w-4" aria-hidden /></span></button>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 border-t border-border p-2.5">
            <MicButton big language={language} onText={(heard) => setText((old) => (old ? `${old} ${heard}` : heard))} />
            <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
            <button type="button" onClick={() => file.current?.click()} disabled={busy !== null}
              className="lf-lab inline-flex min-h-12 items-center gap-2 rounded-full bg-muted px-4 text-foreground disabled:opacity-60">
              {busy === 'photo' ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <ImagePlus className="h-5 w-5" aria-hidden />}{t('social.hub.photo')}
            </button>
            {ready && (
              <button type="button" onClick={() => void improve()} disabled={busy !== null}
                className="lf-lab inline-flex min-h-12 items-center gap-2 rounded-full px-3 text-primary disabled:opacity-60">
                {busy === 'improve' ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Sparkles className="h-5 w-5" aria-hidden />}{t('social.post.improve_ai')}
              </button>
            )}
          </div>
        </div>

        <div className="px-4 pt-3">
          {problem ? <p role="alert" className="lf-cap text-destructive">{problem}</p> : <p className="lf-cap text-muted-foreground">{t('social.hub.any_language')}</p>}
          <button type="button" onClick={() => void post()} disabled={!ready || busy !== null}
            className="mt-3 flex min-h-[var(--lf-tap)] w-full items-center justify-center gap-2 rounded-full bg-primary font-semibold text-primary-foreground disabled:opacity-50" style={{ fontSize: 'var(--lf-fs-body)' }}>
            {busy === 'post' && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
            {t(busy === 'post' ? 'social.hub.posting' : 'social.post.publish')}
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
