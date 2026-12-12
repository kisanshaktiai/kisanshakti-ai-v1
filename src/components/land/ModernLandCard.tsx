import React, { useState, memo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useCropNames } from '@/hooks/useCropNames';
import { landAttributeLabel } from '@/lib/landLabels';
import { 
  MapPin, 
  Mountain, 
  Droplets, 
  Trash2,
  Edit3,
  Wheat,
  TreePine,
  Globe,
  ChevronRight,
  Clock,
  Satellite,
  Activity,
  Percent
} from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { LandThumbnail } from './LandThumbnail';
import '@/living/living.css';
import { useLocalizedPlace } from '@/hooks/useLocalizedPlace';

interface ModernLandCardProps {
  land: {
    id: string;
    name: string;
    area_acres: number;
    area_guntas?: number;
    village?: string;
    district?: string;
    state?: string;
    survey_number?: string;
    ownership_type?: string;
    soil_type?: string;
    water_source?: string;
    irrigation_type?: string;
    current_crop?: string;
    current_crop_id?: string | null;
    previous_crop_id?: string | null;
    previous_crop?: string;
    planting_date?: string;
    expected_harvest_date?: string;
    boundary_polygon_old?: any;
    center_point_old?: any;
    updated_at?: string;
    created_at?: string;
  };
  onRefresh: () => void;
}

// PERFORMANCE: Memoize component to prevent unnecessary re-renders
export const ModernLandCard = memo(function ModernLandCard({ land, onRefresh }: ModernLandCardProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { t, i18n } = useTranslation();
  const cropNameOf = useCropNames();
  const { join: joinPlace, place: placeName } = useLocalizedPlace();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  
  // Removed inline map URL generation - now using LandThumbnail component
  
  // PERFORMANCE: Memoize callbacks to prevent child re-renders
  const handleEdit = useCallback(() => {
    navigate(`/app/lands/${land.id}/edit`);
  }, [navigate, land.id]);
  
  const handleDelete = useCallback(async () => {
    setIsDeleting(true);
    try {
      console.log('🗑️ [ModernLandCard] Starting delete for land:', land.id, land.name);
      const { landsApi } = await import('@/services/landsApi');
      await landsApi.deleteLand(land.id);
      
      console.log('✅ [ModernLandCard] Delete successful for land:', land.id);
      toast({
        title: t('lands.card.toast.removed_title'),
        description: t('lands.card.toast.removed_message', { name: land.name }),
      });
      
      onRefresh();
    } catch (error: any) {
      console.error('❌ [ModernLandCard] Error deleting land:', {
        landId: land.id,
        landName: land.name,
        error: error?.message || error,
        stack: error?.stack
      });
      toast({
        title: t('lands.details.error.not_found_title'),
        description: error?.message || t('lands.card.toast.error'),
        variant: 'destructive',
      });
    } finally {
      setIsDeleting(false);
      setDeleteDialogOpen(false);
    }
  }, [land.id, land.name, onRefresh, t, toast]);
  
  const handleShare = useCallback(() => {
    if (navigator.share) {
      navigator.share({
        title: land.name,
        text: `Check out my land parcel: ${land.name}`,
        url: window.location.href,
      });
    } else {
      navigator.clipboard.writeText(window.location.href);
      toast({
        title: t('lands.card.toast.link_copied'),
        description: t('lands.card.toast.link_copied_message'),
      });
    }
  }, [land.name, t, toast]);
  
  const formatArea = useCallback(() => {
    let areaText = `${land.area_acres.toFixed(2)} ${t('common.acres')}`;
    if (land.area_guntas && land.area_guntas > 0) {
      areaText += ` ${land.area_guntas} ${t('living.land.guntas')}`;
    }
    return areaText;
  }, [land.area_acres, land.area_guntas, t]);

  const updatedOn = land.updated_at
    ? new Date(land.updated_at).toLocaleDateString(`${i18n.language || 'en'}-IN-u-nu-latn`, { day: 'numeric', month: 'short' })
    : null;
  const place = joinPlace(land, ['village', 'district', 'state']);
  const openDetails = () => navigate(`/app/lands/${land.id}`);
  type Fact = { label: string; value: string; icon?: typeof Wheat; tone?: string; main?: boolean };
  const facts = ([
    land.current_crop ? { label: t('lands.smartConfirm.currentCrop'), value: cropNameOf(land.current_crop, land.current_crop_id), icon: Wheat, tone: 'text-primary', main: true } : null,
    land.previous_crop ? { label: t('lands.smartConfirm.previousCrop'), value: cropNameOf(land.previous_crop, land.previous_crop_id), icon: TreePine } : null,
    land.soil_type ? { label: t('lands.smartConfirm.soil'), value: landAttributeLabel(t, 'soil_type', land.soil_type), icon: Globe } : null,
    land.water_source ? { label: t('lands.smartConfirm.water'), value: landAttributeLabel(t, 'water_source', land.water_source), icon: Droplets, tone: 'text-info' } : null,
    land.irrigation_type ? { label: t('lands.smartConfirm.irrigation'), value: landAttributeLabel(t, 'irrigation_type', land.irrigation_type), icon: Droplets, tone: 'text-info' } : null,
    land.ownership_type ? { label: t('lands.wizard.review_labels.ownership'), value: landAttributeLabel(t, 'ownership_type', land.ownership_type) } : null,
  ] as Array<Fact | null>).filter((f): f is Fact => !!f);
  const action = 'flex min-w-0 flex-col items-center justify-center gap-1 rounded-2xl bg-muted/60 px-1 py-1.5 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
  const actionWord = 'lf-cap line-clamp-2 w-full break-words text-center font-semibold leading-tight';
  const tap = { minHeight: 'calc(var(--lf-tap) + 8px)' } as const;

  return (
    <>
      <article className="flex h-full flex-col overflow-hidden rounded-[var(--lf-r)] border border-border bg-card">
        {/* The farmer's own field from above, with its size. The frame is 16:9, the shape of the picture, so the whole field shows. */}
        <button type="button" onClick={openDetails} aria-label={t('lands.card.view_details')} className="relative block aspect-video w-full overflow-hidden bg-muted">
          <LandThumbnail
            boundary={land.boundary_polygon_old}
            centerPoint={land.center_point_old}
            landName={land.name}
            className="h-full w-full"
          />
          <span className="lf-cap absolute bottom-2 start-2 inline-flex max-w-[60%] items-center gap-1 rounded-full bg-card px-2.5 py-1 font-bold text-foreground" style={{ fontVariantNumeric: 'tabular-nums' }}>
            <Mountain size={14} className="shrink-0" aria-hidden />
            <span className="min-w-0 truncate">{formatArea()}</span>
          </span>
        </button>

        <div className="flex flex-1 flex-col gap-2.5" style={{ padding: 'clamp(10px, 3.2vw, 16px)' }}>
          <button type="button" onClick={openDetails} className="flex w-full items-center gap-2 text-start">
            <span className="min-w-0 flex-1">
              <span className="lf-head block" style={{ overflowWrap: 'anywhere' }}>{land.name}</span>
              {(place || land.survey_number) && (
                <span className="lf-cap mt-0.5 flex items-center gap-1 text-muted-foreground">
                  <MapPin size={14} className="shrink-0" aria-hidden />
                  <span className="min-w-0 truncate">
                    {[place, land.survey_number ? t('lands.card.survey_no', { number: land.survey_number }) : null].filter(Boolean).join(' · ')}
                  </span>
                </span>
              )}
            </span>
            <ChevronRight size={22} className="shrink-0 text-muted-foreground rtl:rotate-180" aria-hidden />
          </button>

          {/* every stored value under its own name, so a new farmer knows what each one is.
              The current crop comes from the land's active schedule; without one there is none to show. */}
          {facts.length > 0 && (
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-2xl bg-muted/60 p-2.5">
              {facts.map((f) => (
                <div key={f.label} className={f.main ? 'col-span-2 min-w-0' : 'min-w-0'}>
                  <dt className="lf-cap break-words text-muted-foreground">{f.label}</dt>
                  <dd className={`flex items-center gap-1.5 break-words text-foreground ${f.main ? 'lf-lab' : 'lf-cap font-semibold'}`}>
                    {f.icon && <f.icon size={f.main ? 18 : 14} className={`shrink-0 ${f.tone ?? 'text-muted-foreground'}`} aria-hidden />}
                    <span className="min-w-0">{f.value}</span>
                  </dd>
                </div>
              ))}
            </dl>
          )}

          {/* four equal actions, each an icon over its word */}
          <div className="mt-auto grid grid-cols-4 gap-1.5">
            <button type="button" className={action} style={tap} onClick={() => navigate(`/app/lands/${land.id}/soil`)}>
              <Activity size={20} className="shrink-0 text-primary" aria-hidden /><span className={actionWord}>{t('lands.card.soil_health')}</span>
            </button>
            <button type="button" className={action} style={tap} onClick={() => navigate(`/app/lands/${land.id}/ndvi`)}>
              <Satellite size={20} className="shrink-0 text-primary" aria-hidden /><span className={actionWord}>{t('lands.card.ndvi_data')}</span>
            </button>
            <button type="button" className={action} style={tap} onClick={handleEdit}>
              <Edit3 size={20} className="shrink-0 text-foreground" aria-hidden /><span className={actionWord}>{t('lands.card.edit')}</span>
            </button>
            <button type="button" className={action} style={tap} onClick={() => setDeleteDialogOpen(true)}>
              <Trash2 size={20} className="shrink-0 text-destructive" aria-hidden /><span className={actionWord}>{t('lands.card.delete')}</span>
            </button>
          </div>

          {updatedOn && (
            <p className="lf-cap flex items-center gap-1 text-muted-foreground">
              <Clock size={13} className="shrink-0" aria-hidden /><span className="min-w-0 truncate">{t('lands.card.updated', { date: updatedOn })}</span>
            </p>
          )}
        </div>
      </article>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent className="max-w-[90vw] sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>{t('lands.card.delete_dialog.title')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('lands.card.delete_dialog.description', { name: land.name })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col-reverse sm:flex-row gap-2 sm:gap-0">
            <AlertDialogCancel className="w-full sm:w-auto">{t('lands.card.delete_dialog.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={isDeleting}
              className="w-full sm:w-auto bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? t('lands.card.delete_dialog.removing') : t('lands.card.delete_dialog.remove')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
});