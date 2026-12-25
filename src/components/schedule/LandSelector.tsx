import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useCropNames } from '@/hooks/useCropNames';
import { useLandCropIds } from '@/hooks/useLandCropIcons';
import { resolveCrop } from '@/lib/cropNames';
import { Button } from '@/components/ui/button';
import { Plus, Trees, ChevronRight, CalendarCheck, Calendar, Edit, Trash2 } from 'lucide-react';
import { CropImage } from '@/components/crops/CropImage';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';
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

interface Land {
  id: string;
  name: string;
  area_acres: number;
  area_guntas?: number;
  village?: string;
  taluka?: string;
  district?: string;
  state?: string;
  survey_number?: string;
  soil_type?: string;
  water_source?: string;
  irrigation_type?: string;
  current_crop?: string;
  current_crop_id?: string | null;
  /** Set on a crop block: the plot this land is a part of. */
  parent_land_id?: string | null;
  stage_uuid?: string | null;
  soil_ph?: number;
  organic_carbon_percent?: number;
}

interface LandSelectorProps {
  lands: Land[];
  onSelectLand: (land: Land) => void;
  onViewSchedule?: (landId: string) => void;
  onEditSchedule?: (landId: string) => void;
}

interface LandScheduleStatus {
  landId: string;
  hasSchedule: boolean;
  cropName?: string;
  cropId?: string | null;
  scheduleId?: string;
}

/**
 * Localize a raw DB enum value (e.g. lands.soil_type = 'black', 'Well') through the
 * EXISTING land-wizard value keys. Fails open: unknown values render raw, never blank.
 */
const localizeLandValue = (
  t: (key: string, opts?: Record<string, unknown>) => string,
  group: 'soil_types' | 'water_sources' | 'irrigation_types',
  raw?: string | null,
): string => {
  if (!raw) return '';
  const slug = String(raw).trim().toLowerCase().replace(/[\s-]+/g, '_');
  return t(`lands.wizard.${group}.${slug}`, { defaultValue: raw });
};


export default function LandSelector({ lands, onSelectLand, onViewSchedule, onEditSchedule }: LandSelectorProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuthStore();
  const { t } = useTranslation();
  const cropNameOf = useCropNames();
  // Crop per land for the photo: current_crop_id, else the crop of the land's resolved stage,
  // else the stored crop text matched in the crops master (same lookup the crop names use).
  const landCropIds = useLandCropIds(lands);
  const [scheduleStatuses, setScheduleStatuses] = useState<LandScheduleStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [scheduleToDelete, setScheduleToDelete] = useState<string | null>(null);

  useEffect(() => {
    if (user?.id && user?.tenantId && lands.length > 0) {
      fetchScheduleStatuses();
    }
  }, [lands, user?.id, user?.tenantId]);

  const fetchScheduleStatuses = async () => {
    if (!user?.id || !user?.tenantId) {
      console.warn('Cannot fetch schedules: Missing user authentication');
      setLoading(false);
      return;
    }

    try {
      const landIds = new Set(lands.map(l => l.id));

      // Direct PostgREST reads of crop_schedules are denied for the anon role;
      // the schedules-api edge function verifies the session and scopes rows server-side.
      const { schedulesApi } = await import('@/services/schedulesApi');
      const all = await schedulesApi.fetchSchedules();
      const data = (all || []).filter(s => s.is_active !== false && landIds.has(s.land_id));

      const statuses: LandScheduleStatus[] = lands.map(land => {
        const schedule = data?.find(s => s.land_id === land.id);
        return {
          landId: land.id,
          hasSchedule: !!schedule,
          cropName: schedule?.crop_name,
          cropId: schedule?.crop_id ?? null,
          scheduleId: schedule?.id
        };
      });

      setScheduleStatuses(statuses);
    } catch (error) {
      console.error('Error fetching schedule statuses:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleLandClick = (land: Land) => {
    const status = scheduleStatuses.find(s => s.landId === land.id);
    
    if (status?.hasSchedule && onViewSchedule) {
      onViewSchedule(land.id);
    } else {
      onSelectLand(land);
    }
  };

  const handleDeleteSchedule = async (landId: string) => {
    setScheduleToDelete(landId);
    setDeleteDialogOpen(true);
  };

  const confirmDeleteSchedule = async () => {
    if (!scheduleToDelete || !user?.id || !user?.tenantId) return;

    try {
      const status = scheduleStatuses.find(s => s.landId === scheduleToDelete);
      if (!status?.scheduleId) return;

      // PHASE 0 (security): deletion runs server-side with ownership checks
      const { schedulesApi } = await import('@/services/schedulesApi');
      await schedulesApi.deleteSchedule(status.scheduleId);


      toast({
        title: t('schedule.land_selector.toast.deleted'),
        description: t('schedule.land_selector.toast.deleted_message'),
        className: 'border-success bg-success text-success-foreground',
      });

      // Refresh schedule statuses
      fetchScheduleStatuses();
    } catch (error) {
      console.error('Error deleting schedule:', error);
      toast({
        title: t('schedule.land_selector.toast.delete_failed'),
        description: t('schedule.land_selector.toast.delete_failed_message'),
        variant: 'destructive',
      });
    } finally {
      setDeleteDialogOpen(false);
      setScheduleToDelete(null);
    }
  };

  const handleCreateSchedule = (land: Land) => {
    onSelectLand(land);
  };

  const handleEditSchedule = (landId: string) => {
    if (onEditSchedule) {
      onEditSchedule(landId);
    }
  };

  return (
    <div className="relative px-[var(--lf-gut)] py-3 lf-pb-dock">
      <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {lands.map((land) => {
          const status = scheduleStatuses.find(s => s.landId === land.id);
          const hasSchedule = status?.hasSchedule || false;
          // The current crop is the crop of this land's active schedule. No schedule, no current crop.
          const cropId = hasSchedule ? (status?.cropId ?? resolveCrop(status?.cropName)?.id ?? landCropIds[land.id] ?? null) : null;
          const landCrop = hasSchedule && (status?.cropName || cropId) ? cropNameOf(status?.cropName ?? null, cropId) : null;
          const place = [land.village, land.district].filter(Boolean).join(', ');
          const area = `${land.area_acres} ${t('schedule.land_selector.acres')}` +
            (land.area_guntas && land.area_guntas > 0 ? ` • ${land.area_guntas} ${t('schedule.land_selector.guntas')}` : '');
          // every stored value is shown under its own name, so a new farmer knows what it is
          const facts: Array<[string, string]> = [
            land.soil_type ? [t('lands.smartConfirm.soil'), localizeLandValue(t, 'soil_types', land.soil_type)] : null,
            land.water_source ? [t('lands.smartConfirm.water'), localizeLandValue(t, 'water_sources', land.water_source)] : null,
            land.irrigation_type ? [t('lands.smartConfirm.irrigation'), localizeLandValue(t, 'irrigation_types', land.irrigation_type)] : null,
            land.survey_number ? [t('lands.wizard.review_labels.survey_number'), String(land.survey_number)] : null,
          ].filter((f): f is [string, string] => !!f);

          return (
            <li key={land.id} className="min-w-0">
              <div
                role="button"
                tabIndex={0}
                aria-label={hasSchedule ? undefined : `${land.name}. ${t('schedule.land_selector.create_schedule')}`}
                onClick={() => handleLandClick(land)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleLandClick(land); } }}
                className={cn(
                  'rounded-[var(--lf-r)] border bg-card p-3 transition-transform duration-150 active:scale-[0.99] motion-reduce:transition-none motion-reduce:active:scale-100',
                  hasSchedule ? 'border-primary/50' : 'border-border'
                )}
              >
                {/* Who the land is: its crop photo, name, size and place, one glance. */}
                <div className="flex items-center gap-3">
                  {cropId ? (
                    <CropImage thumbOnly cropId={cropId} cropName={landCrop || land.name}
                      className="h-14 w-14 rounded-2xl border border-border text-2xl" />
                  ) : (
                    <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-border bg-muted text-muted-foreground">
                      <Trees className="h-6 w-6" aria-hidden />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="lf-lab break-words text-foreground">{land.name}</p>
                    {land.parent_land_id && lands.some(l => l.id === land.parent_land_id) && (
                      <p className="lf-cap break-words text-muted-foreground">
                        {t('schedule.land_share.part_of', 'Part of {{plot}}', { plot: lands.find(l => l.id === land.parent_land_id)?.name })}
                      </p>
                    )}
                    <p className="lf-cap break-words text-muted-foreground" style={{ fontVariantNumeric: 'tabular-nums' }}>
                      {[area, place].filter(Boolean).join(' · ')}
                    </p>
                    {landCrop && (
                      <p className="lf-cap mt-1 inline-flex max-w-full items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-foreground">
                        <span className="shrink-0 text-muted-foreground">{t('lands.smartConfirm.currentCrop')}:</span>
                        <span className="min-w-0 truncate font-bold">{landCrop}</span>
                      </p>
                    )}
                    {/* No schedule yet: the whole card (and the plus beside it) starts one. */}
                    {!hasSchedule && !loading && <p className="lf-cap mt-0.5 font-semibold text-primary">{t('schedule.land_selector.create_schedule')}</p>}
                  </div>
                  {hasSchedule ? (
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground rtl:rotate-180" aria-hidden />
                  ) : (
                    <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
                      <Plus className="h-5 w-5" />
                    </span>
                  )}
                </div>

                {facts.length > 0 && (
                  <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 rounded-2xl bg-muted/60 p-2.5">
                    {facts.map(([label, value]) => (
                      <div key={label} className="min-w-0">
                        <dt className="lf-cap break-words text-muted-foreground">{label}</dt>
                        <dd className="lf-cap break-words font-semibold text-foreground" style={{ fontVariantNumeric: 'tabular-nums' }}>{value}</dd>
                      </div>
                    ))}
                  </dl>
                )}

                {/* What the farmer can do on this land now. */}
                {hasSchedule ? (
                  <div className="mt-3 space-y-2">
                    <p className="lf-cap flex items-start gap-1.5 font-semibold text-primary">
                      <CalendarCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                      <span className="min-w-0 break-words">
                        {t('schedule.land_selector.ai_schedule_ready')}
                      </span>
                    </p>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        className="h-11 min-w-0 flex-1 rounded-full font-semibold"
                        onClick={(e) => { e.stopPropagation(); onViewSchedule?.(land.id); }}
                      >
                        <Calendar className="h-4 w-4" aria-hidden />
                        {t('schedule.land_selector.view')}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        aria-label={t('schedule.land_selector.edit')}
                        className="h-11 w-11 shrink-0 rounded-full border-border p-0"
                        onClick={(e) => { e.stopPropagation(); handleEditSchedule(land.id); }}
                      >
                        <Edit className="h-4 w-4" aria-hidden />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        aria-label={t('schedule.land_selector.delete')}
                        className="h-11 w-11 shrink-0 rounded-full border-border p-0 text-destructive"
                        onClick={(e) => { e.stopPropagation(); handleDeleteSchedule(land.id); }}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      {/* Add land */}
      <div className="mt-4 flex justify-center">
        <Button
          type="button"
          variant="outline"
          onClick={() => navigate('/app/lands/add')}
          className="h-12 rounded-full border-dashed border-primary/50 px-6 text-base font-semibold text-primary"
        >
          <Plus className="h-5 w-5" aria-hidden />
          {t('schedule.land_selector.add_land_btn')}
        </Button>
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent className="w-[calc(100vw-2.5rem)] max-w-sm rounded-3xl border-border/60 bg-card p-6">
          <AlertDialogHeader className="space-y-3">
            <div className="mx-auto h-14 w-14 rounded-full bg-destructive/10 border border-destructive/20 flex items-center justify-center">
              <Trash2 className="h-6 w-6 text-destructive" />
            </div>
            <AlertDialogTitle className="text-center text-lg font-bold text-foreground">
              {t('schedule.land_selector.delete_ai_dialog.title')}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-center text-sm text-muted-foreground leading-relaxed">
              {t('schedule.land_selector.delete_ai_dialog.description')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col gap-2.5 sm:flex-col sm:space-x-0 mt-2">
            <AlertDialogAction
              onClick={confirmDeleteSchedule}
              className="w-full h-12 rounded-full bg-destructive text-destructive-foreground font-semibold border border-border hover:bg-destructive/90 active:scale-[0.98] transition-all"
            >
              {t('schedule.land_selector.delete_dialog.delete')}
            </AlertDialogAction>
            <AlertDialogCancel className="w-full h-12 rounded-full border-primary/30 text-primary font-semibold hover:bg-primary/10 active:scale-[0.98] transition-all mt-0">
              {t('schedule.land_selector.delete_dialog.cancel')}
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}