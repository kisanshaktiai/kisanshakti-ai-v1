import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { AlertTriangle, Calendar, Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';

interface BackdatedConsentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  onCancel: () => void;
  sowingDate: Date;
  daysAgo: number;
  cropName: string;
}

export default function BackdatedConsentDialog({
  open,
  onOpenChange,
  onConfirm,
  onCancel,
  sowingDate,
  daysAgo,
  cropName,
}: BackdatedConsentDialogProps) {
  const { t } = useTranslation();
  const consequences = [1, 2, 3, 4].map((i) => t(`schedule.backdated.consequence_${i}`));
  
  const [consentChecked, setConsentChecked] = useState(false);

  const handleConfirm = () => {
    if (consentChecked) {
      onConfirm();
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md w-[calc(100vw-2rem)] max-h-[calc(100dvh-2rem)] overflow-hidden p-0 gap-0 rounded-[var(--lf-r)] border border-border flex flex-col">
        {/* Warning Header */}
        <div className="border-b border-border p-4">
          <div className="flex items-start gap-3">
            <div className="shrink-0 w-12 h-12 rounded-full bg-warning/15 flex items-center justify-center">
              <AlertTriangle className="h-6 w-6 text-warning dark:text-warning" />
            </div>
            <div>
              <DialogTitle className="lf-head text-foreground">
                {t('schedule.backdated.title')}
              </DialogTitle>
              <DialogDescription className="lf-cap text-muted-foreground mt-1">
                {t('schedule.backdated.description')}
              </DialogDescription>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4 overflow-y-auto mobile-scroll-container min-h-0">
          {/* Date Info */}
          <div className="flex items-center gap-3 p-3 rounded-[var(--lf-r)] border border-border bg-card">
            <Calendar className="h-5 w-5 text-primary" />
            <div className="flex-1">
              <span className="lf-lab text-foreground">
                {t('schedule.backdated.days_line', { days: daysAgo })}
              </span>
              <p className="lf-cap text-muted-foreground">{cropName}</p>
            </div>
          </div>

          {/* Consequences */}
          <div className="space-y-2">
            {consequences.map((consequence, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.1 }}
                className="lf-cap flex items-start gap-2 text-foreground"
              >
                <span className="shrink-0 w-1.5 h-1.5 rounded-full bg-warning mt-2" />
                <span>{consequence}</span>
              </motion.div>
            ))}
          </div>

          {/* Important Note */}
          <div className="flex items-start gap-3 p-3 bg-info/10 border border-info/20 rounded-[var(--lf-r)]">
            <Info className="h-5 w-5 text-info shrink-0 mt-0.5" />
            <div>
              <p className="lf-cap font-semibold text-info">{t('schedule.backdated.important')}</p>
              <p className="lf-cap text-foreground">{t('schedule.backdated.important_note')}</p>
            </div>
          </div>

          {/* Consent Checkbox */}
          <div className="flex items-start gap-3 p-4 bg-card border border-warning/50 rounded-[var(--lf-r)]">
            <Checkbox
              id="consent"
              checked={consentChecked}
              onCheckedChange={(checked) => setConsentChecked(checked === true)}
              className="mt-0.5 h-6 w-6 border-warning data-[state=checked]:bg-warning data-[state=checked]:border-warning"
            />
            <label htmlFor="consent" className="lf-lab text-foreground cursor-pointer">
              {t('schedule.backdated.consent')}
            </label>
          </div>
        </div>

        {/* Footer */}
        <DialogFooter className="flex flex-col gap-2 p-4 border-t border-border bg-background shrink-0">
          <Button
            onClick={handleConfirm}
            disabled={!consentChecked}
            className={cn(
              "w-full h-14 rounded-full text-base font-bold",
              consentChecked
                ? "bg-warning hover:bg-warning text-warning-foreground"
                : "bg-muted text-muted-foreground cursor-not-allowed"
            )}
          >
            {t('schedule.backdated.confirm')}
          </Button>
          <Button
            variant="ghost"
            onClick={onCancel}
            className="w-full h-12 rounded-full text-base text-muted-foreground"
          >
            {t('schedule.backdated.cancel')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
