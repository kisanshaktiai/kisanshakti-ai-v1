import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';

/** "Remove", said in a word and not only by a picture, with one question before it happens. */
export function RemoveServiceButton({ title, onRemove, disabled, className }: {
  title: string; onRemove: () => void; disabled?: boolean; className?: string;
}) {
  const { t } = useTranslation();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" className={cn('h-12 gap-1.5 whitespace-normal rounded-full px-2 text-base font-semibold leading-tight', className)} disabled={disabled}>
          <Trash2 className="h-5 w-5 shrink-0" aria-hidden="true" />{t('provider.common.remove')}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('provider.services.removeTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{t('provider.services.removeDescription', { title })}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-12">{t('provider.common.cancel')}</AlertDialogCancel>
          <AlertDialogAction className="h-12" onClick={onRemove}>{t('provider.common.remove')}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
