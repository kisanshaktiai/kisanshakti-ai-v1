/**
 * ReferencePhotoThumb - a real photo of the sign, beside its card.
 * A tap opens it large, with the caption and the photo credit that its licence asks for.
 * It never selects the card: only the card itself is the farmer's answer.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ZoomIn } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import type { ReferencePhoto } from './types';

interface Props {
  photo: ReferencePhoto;
  signLabel: string;
}

export function ReferencePhotoThumb({ photo, signLabel }: Props) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  // No signal or a missing file: the card works by its text, as before.
  if (failed || !photo.url) return null;

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label={`${t('chat.chat_shell.reference_photo_view')}: ${signLabel}`}
          className="relative shrink-0 w-20 overflow-hidden rounded-xl border border-border bg-muted touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <img src={photo.url} alt="" loading="lazy" onError={() => setFailed(true)} className="absolute inset-0 h-full w-full object-cover" />
          <span className="absolute bottom-1 right-1 rounded-md bg-background/80 p-1 text-foreground">
            <ZoomIn className="h-3.5 w-3.5" />
          </span>
        </button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle dir="auto">{signLabel}</DialogTitle>
          <DialogDescription dir="auto">{photo.caption || t('chat.chat_shell.reference_photo_hint')}</DialogDescription>
        </DialogHeader>
        <img src={photo.url} alt={photo.caption || signLabel} className="max-h-[60dvh] w-full rounded-xl object-contain" />
        {photo.credit && (
          <p className="text-xs text-muted-foreground break-words">
            {t('chat.chat_shell.reference_photo_credit')}:{' '}
            {photo.source_page_url
              ? <a href={photo.source_page_url} target="_blank" rel="noopener noreferrer" className="underline">{photo.credit}</a>
              : photo.credit}
            {photo.licence_url && (
              <>{' · '}<a href={photo.licence_url} target="_blank" rel="noopener noreferrer license" className="underline">{photo.licence}</a></>
            )}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
