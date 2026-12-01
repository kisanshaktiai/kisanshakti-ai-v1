import React, { useState, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Plus, X, ChevronLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CropImage } from '@/components/crops/CropImage';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { CentralizedCropSelector } from '@/components/crops/CentralizedCropSelector';
import { Progress } from '@/components/ui/progress';

export interface IntercropData {
  cropName: string;
  localizedCropName: string;
  cropVariety: string;
  areaPercent: number;
}

interface MultiIntercropSelectorProps {
  majorCropName: string;
  intercrops: IntercropData[];
  onIntercropsChange: (intercrops: IntercropData[]) => void;
  maxIntercrops?: number;
}

export default function MultiIntercropSelector({
  majorCropName,
  intercrops,
  onIntercropsChange,
  maxIntercrops = 3,
}: MultiIntercropSelectorProps) {
  const { t } = useTranslation();
  // Photo lookup for crops added in this visit (the saved intercrop keeps only names, as before).
  const [photoIds, setPhotoIds] = useState<Record<string, string>>({});

  const [showDialog, setShowDialog] = useState(false);
  const [selectedCropId, setSelectedCropId] = useState('');
  const [selectedCropName, setSelectedCropName] = useState('');
  const [selectedLocalizedName, setSelectedLocalizedName] = useState('');
  const [variety, setVariety] = useState('');
  const [areaPercent, setAreaPercent] = useState(15);

  // Calculate total area used
  const totalAreaUsed = useMemo(() => {
    return intercrops.reduce((sum, ic) => sum + (ic.areaPercent || 0), 0);
  }, [intercrops]);

  const remainingArea = 100 - totalAreaUsed;
  const canAddMore = intercrops.length < maxIntercrops && remainingArea > 0;

  const handleCropSelect = (id: string, name: string, localized: string) => {
    setSelectedCropId(id);
    setSelectedCropName(name);
    setSelectedLocalizedName(localized || name);
  };

  const handleConfirm = () => {
    if (selectedCropName && areaPercent > 0) {
      const clampedArea = Math.min(remainingArea, Math.max(5, areaPercent));
      const newIntercrop: IntercropData = {
        cropName: selectedCropName,
        localizedCropName: selectedLocalizedName,
        cropVariety: variety,
        areaPercent: clampedArea,
      };
      if (selectedCropId) setPhotoIds((prev) => ({ ...prev, [selectedCropName]: selectedCropId }));
      onIntercropsChange([...intercrops, newIntercrop]);
      setShowDialog(false);
      resetForm();
    }
  };

  const handleRemove = (index: number) => {
    const updated = intercrops.filter((_, i) => i !== index);
    onIntercropsChange(updated);
  };

  const resetForm = () => {
    setSelectedCropId('');
    setSelectedCropName('');
    setSelectedLocalizedName('');
    setVariety('');
    setAreaPercent(15);
  };

  return (
    <div className="space-y-3">
      {/* Area Progress Bar */}
      {intercrops.length > 0 && (
        <div className="space-y-2">
          <div className="lf-cap flex items-center justify-between gap-2">
            <span className="text-muted-foreground">{t('schedule.intercrop.total_area')}</span>
            <span className={cn(
              "font-semibold",
              totalAreaUsed > 50 ? "text-warning" : "text-success"
            )}>
              {t('schedule.intercrop.used_remaining', { used: totalAreaUsed, remaining: remainingArea })}
            </span>
          </div>
          <Progress value={totalAreaUsed} className="h-2" />
        </div>
      )}

      {/* Intercrop Cards */}
      <AnimatePresence mode="popLayout">
        {intercrops.map((intercrop, index) => {
          return (
            <motion.div
              key={`${intercrop.cropName}-${index}`}
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
              className="flex items-center gap-3 p-2.5 rounded-[var(--lf-r)] border border-border bg-card"
            >
              <CropImage
                cropId={photoIds[intercrop.cropName]}
                cropName={intercrop.localizedCropName || intercrop.cropName}
                className="h-12 w-12 rounded-2xl border border-border text-xl"
                thumbOnly
              />

              {/* Content */}
              <div className="flex-1 min-w-0">
                <p className="lf-cap text-muted-foreground">{t('schedule.intercrop.numbered', { number: index + 1 })}</p>
                <p className="lf-lab text-foreground truncate">
                  {intercrop.localizedCropName || intercrop.cropName}
                </p>
                <p className="lf-cap text-muted-foreground truncate">
                  {intercrop.cropVariety ? `${intercrop.cropVariety} • ` : ''}
                  <span className="font-semibold text-foreground">{t('schedule.intercrop.area_of_field', { percent: intercrop.areaPercent })}</span>
                </p>
              </div>

              {/* Remove Button */}
              <Button
                variant="ghost"
                size="icon"
                onClick={() => handleRemove(index)}
                aria-label={t('schedule.intercrop.remove')}
                className="h-11 w-11 shrink-0 text-destructive rounded-full"
              >
                <X className="h-4 w-4" />
              </Button>
            </motion.div>
          );
        })}
      </AnimatePresence>

      {/* Add Button */}
      {canAddMore ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.1 }}
        >
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowDialog(true)}
            className="w-full h-12 border-dashed rounded-full text-base border-primary/50 text-primary active:scale-[0.98]"
          >
            <Plus className="h-4 w-4 mr-2" />
            {t('schedule.intercrop.add_count', { count: intercrops.length, max: maxIntercrops })}
          </Button>
        </motion.div>
      ) : intercrops.length >= maxIntercrops ? (
        <div className="text-center py-2">
          <p className="lf-cap text-muted-foreground">{t('schedule.intercrop.max_reached', { max: maxIntercrops })}</p>
        </div>
      ) : null}

      {/* Full-screen picker — identical shell to the crop / variety steps
          (opaque background, no backdrop-blur, header bar + footer action bar). */}
      <AnimatePresence>
        {showDialog && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-[60] bg-background flex flex-col"
            style={{ paddingTop: 'var(--safe-top)', paddingBottom: 'var(--safe-bottom)' }}
          >
            {/* Header bar */}
            <div className="px-[var(--lf-gut)] py-2 bg-background border-b border-border shrink-0">
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => { setShowDialog(false); resetForm(); }}
                  className="h-11 w-11 shrink-0 rounded-full border border-border bg-card"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <div className="min-w-0">
                  <h3 className="lf-head text-foreground truncate">
                    {t('schedule.intercrop.title')}
                  </h3>
                  <p className="lf-cap text-muted-foreground truncate">
                    {t('schedule.intercrop.description')}
                  </p>
                </div>
              </div>
            </div>

            {/* Crop picker fills the remaining height */}
            <div className="flex-1 min-h-0 overflow-hidden">
              <CentralizedCropSelector
                selectedCropId={selectedCropId}
                onSelect={handleCropSelect}
                className="h-full"
                showHeader={false}
                variant="compact"
                showSearch={true}
              />
            </div>

            {/* Selected crop details */}
            <AnimatePresence>
              {selectedCropName && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="shrink-0 px-[var(--lf-gut)] py-3 border-t border-border space-y-3 bg-background overflow-hidden"
                >
                  <div className="flex items-center gap-3">
                    <CropImage cropId={selectedCropId} cropName={selectedLocalizedName || selectedCropName} className="h-12 w-12 rounded-2xl border border-border text-xl"
                thumbOnly />
                    <span className="lf-lab flex-1 text-foreground truncate">
                      {selectedLocalizedName || selectedCropName}
                    </span>
                    <span className="lf-cap shrink-0 text-muted-foreground">{t('schedule.intercrop.remaining', { remaining: remainingArea })}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="lf-cap text-muted-foreground">{t('schedule.intercrop.variety')}</Label>
                      <Input
                        placeholder={t('schedule.intercrop.variety_placeholder')}
                        value={variety}
                        onChange={(e) => setVariety(e.target.value)}
                        className="h-12 text-base rounded-full px-4 bg-card border-border focus:border-primary"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="lf-cap text-muted-foreground">{t('schedule.intercrop.area_percent')}</Label>
                      <Input
                        type="number"
                        min={5}
                        max={remainingArea}
                        placeholder="15"
                        value={areaPercent}
                        onChange={(e) => setAreaPercent(parseInt(e.target.value) || 15)}
                        className="h-12 text-base rounded-full px-4 bg-card border-border focus:border-primary"
                      />
                    </div>
                  </div>

                </motion.div>
              )}
            </AnimatePresence>

            {/* Footer action bar */}
            <div className="shrink-0 px-[var(--lf-gut)] py-3 border-t border-border bg-background">
              <Button
                onClick={handleConfirm}
                disabled={!selectedCropName || areaPercent <= 0}
                className="w-full h-14 rounded-full text-base font-bold"
              >
                <Plus className="h-4 w-4 mr-2" />
                {t('schedule.intercrop.confirm')}
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}