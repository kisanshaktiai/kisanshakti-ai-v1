import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface AddProductDialogProps {
  open: boolean;
  onClose: () => void;
  sellerId: string;
  onSuccess: () => void;
}

export function AddProductDialog({ open, onClose, onSuccess }: AddProductDialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('market.seller_dashboard.add_product')}</DialogTitle>
          <DialogDescription>
            {t('market.ui.add_product_soon')}
          </DialogDescription>
        </DialogHeader>
        <Button className="h-12 w-full rounded-full" onClick={onClose}>{t('common.close')}</Button>
      </DialogContent>
    </Dialog>
  );
}