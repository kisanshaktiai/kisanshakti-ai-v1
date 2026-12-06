import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Sprout, RefreshCw, Loader2, Camera } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTranslation } from 'react-i18next';
import { useCropNames } from '@/hooks/useCropNames';
import { useAuthStore } from '@/stores/authStore';
import { useTenant } from '@/contexts/TenantContext';
import { useCropGrowthTracking } from '@/hooks/useCropGrowthTracking';
import { useFieldSky } from '@/hooks/useFieldSky';
import { resolveCrop } from '@/lib/cropNames';
import { CropStage3D } from '@/components/crop-growth/CropStage3D';
import { CropPhotoEvidenceCard } from '@/components/crop-growth/CropPhotoEvidenceCard';
import { CropPhotoCapture } from '@/components/Photo/CropPhotoCapture';
import { CropGrowthAnalysisCard } from '@/components/crop-growth/CropGrowthAnalysisCard';
import { CropGrowthAlerts } from '@/components/crop-growth/CropGrowthAlerts';
import { CropGrowthHistory } from '@/components/crop-growth/CropGrowthHistory';
import { useQuery } from '@tanstack/react-query';
import { landsApi } from '@/services/landsApi';
import { cn } from '@/lib/utils';

export default function CropGrowthTracking() {
  const { t } = useTranslation();
  const cropNameOf = useCropNames();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { tenant } = useTenant();
  const [selectedLandId, setSelectedLandId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [captureOpen, setCaptureOpen] = useState(false);

  // Fetch user's lands
  const { data: lands, isLoading: landsLoading } = useQuery({
    queryKey: ['farmer-lands', user?.id, user?.tenantId],
    queryFn: async () => {
      if (!user?.id) return [];
      return (await landsApi.fetchLands()).filter((land): land is typeof land & { id: string } => !!land.id);
    },
    enabled: !!user?.id
  });

  // Auto-select first land
  useEffect(() => {
    if (lands && lands.length > 0 && !selectedLandId) {
      setSelectedLandId(lands[0].id);
    }
  }, [lands, selectedLandId]);

  const {
    uploads,
    uploadsLoading,
    latestAnalysis,
    analysisLoading,
    latestEvidence,
    analysisHistory,
    alerts,
    isAnalyzing,
    analyzeUpload,
    markAlertRead,
    markAlertActioned,
    refetch
  } = useCropGrowthTracking(selectedLandId || undefined, user?.id, tenant?.id);

  const selectedLand = lands?.find(l => l.id === selectedLandId);

  // The crop's stage for this land (phenology engine) and its lane in the stage table — the same model the land page uses.
  const sky = useFieldSky(selectedLandId);
  const selectedCropId = (selectedLand as { current_crop_id?: string | null } | undefined)?.current_crop_id;
  const selectedCropName = selectedLand?.current_crop ? cropNameOf(selectedLand.current_crop, selectedCropId) : undefined;
  // How this kind of plant is built, when the crops row says so (metadata.plant_form); otherwise the default form is drawn.
  const plantForm = (resolveCrop(selectedLand?.current_crop, selectedCropId)?.metadata as { plant_form?: string } | null | undefined)?.plant_form ?? null;

  return (
    <div className="min-h-full">
      {/* Header: one row */}
      <header className="sticky top-0 z-40 border-b border-border bg-background">
        <div className="lf-pagebar flex items-center gap-1 py-1.5 pl-1 pr-3">
          <Button variant="ghost" size="icon" className="h-12 w-12 shrink-0 rounded-full" onClick={() => navigate(-1)} aria-label={t('common.back')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="lf-lab truncate text-foreground">{t('cropGrowth.title', 'Crop Growth Tracking')}</h1>
            <p className="lf-cap truncate text-muted-foreground">{t('cropGrowth.subtitle', 'AI-powered monitoring & predictions')}</p>
          </div>
          <Button
            variant="outline"
            size="icon"
            className="h-11 w-11 shrink-0 rounded-full border-border"
            aria-label={t('common.refresh')}
            onClick={() => refetch()}
            disabled={uploadsLoading || analysisLoading}
          >
            <RefreshCw className={cn("h-5 w-5", (uploadsLoading || analysisLoading) && "animate-spin")} />
          </Button>
        </div>
      </header>

      <main className="space-y-3 px-[var(--lf-gut)] pb-nav-safe pt-3">
        {/* Land Selection: pills that wrap, each with its crop */}
        {lands && lands.length > 0 ? (
          <div className="flex flex-wrap gap-2" role="group" aria-label={t('cropGrowth.chooseLand')}>
            {lands.map((land) => {
              const active = selectedLandId === land.id;
              const cropId = (land as { current_crop_id?: string | null }).current_crop_id;
              return (
                <button
                  key={land.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => { setCaptureOpen(false); setSelectedLandId(land.id); }}
                  className={cn('flex min-h-11 max-w-full items-center gap-1.5 rounded-full border px-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground hover:bg-muted/60')}
                >
                  <span className="min-w-0 truncate lf-cap font-semibold">{land.name}</span>
                  {land.current_crop && (
                    <span className={cn('min-w-0 truncate lf-cap', active ? 'text-primary-foreground/85' : 'text-muted-foreground')}>· {cropNameOf(land.current_crop, cropId)}</span>
                  )}
                </button>
              );
            })}
          </div>
        ) : landsLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="mx-auto flex max-w-sm flex-col items-center gap-2 py-10 text-center">
            <span className="grid h-16 w-16 place-items-center rounded-3xl bg-primary/10 text-primary">
              <Sprout className="h-8 w-8" aria-hidden />
            </span>
            <p className="lf-head text-foreground">{t('cropGrowth.noLands', 'No lands found')}</p>
            <p className="lf-cap text-muted-foreground">{t('cropGrowth.addLandFirst', 'Add a land parcel first to start tracking')}</p>
            <Button className="mt-2 h-12 rounded-full px-6 lf-lab" onClick={() => navigate('/app/lands/add')}>
              {t('common.addLand', 'Add Land')}
            </Button>
          </div>
        )}

        {selectedLandId && (
          <>
            {/* What the stage table expects now, as a plant the farmer can turn */}
            <CropStage3D sky={sky} plantForm={plantForm} cropName={selectedCropName} landName={selectedLand?.name} />

            {/* Upload Section: the drawing is an estimate; the farmer's photo is the evidence */}
            <div className="rounded-[var(--lf-r)] border border-primary/40 bg-primary/5 p-3">
              <p className="lf-head">{t('cropGrowth.ask.title', 'Now show us your real crop')}</p>
              <p className="lf-cap text-muted-foreground mt-1">{t('cropGrowth.ask.body', 'The drawing is only an estimate. Your photo shows what is really in the field.')}</p>
              <ol className="lf-grid3 mt-3">
                {(['plant', 'leaf', 'rows'] as const).map((shot, i) => (
                  <li key={shot} className="rounded-2xl bg-card border border-border p-2 text-center">
                    <span className="lf-cap mx-auto grid h-7 w-7 place-items-center rounded-full bg-primary text-primary-foreground font-bold tabular-nums">{i + 1}</span>
                    <span className="lf-cap block mt-1.5" style={{ overflowWrap: 'anywhere' }}>{t(`cropGrowth.ask.shot_${shot}`)}</span>
                  </li>
                ))}
              </ol>
              <Button className="w-full min-h-12 whitespace-normal mt-3 rounded-full lf-lab" onClick={() => setCaptureOpen(true)} disabled={!selectedLand || !user?.tenantId}>
                <Camera className="h-5 w-5 mr-2 shrink-0" />{t('cropGrowth.takePhoto')}
              </Button>
            </div>
            {selectedLand && user?.tenantId && (
              <CropPhotoCapture
                isOpen={captureOpen}
                onClose={() => setCaptureOpen(false)}
                purpose="growth_tracking"
                farmerId={user.id}
                tenantId={user.tenantId}
                landId={selectedLand.id}
                onAnswer={() => refetch()}
              />
            )}

            {/* The newest photo check of this land beside what the stage table expects */}
            {latestEvidence && (
              <CropPhotoEvidenceCard sky={sky} evidence={latestEvidence} cropName={selectedCropName} landName={selectedLand?.name} />
            )}

            {/* Alerts */}
            {alerts && alerts.length > 0 && (
              <CropGrowthAlerts
                alerts={alerts}
                onMarkRead={markAlertRead}
                onMarkActioned={markAlertActioned}
              />
            )}

            {/* Tabs */}
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="grid h-12 w-full grid-cols-2 rounded-full border border-border bg-muted p-1">
                {(['overview', 'history'] as const).map((tab) => (
                  <TabsTrigger key={tab} value={tab} className="h-10 min-w-0 rounded-full px-1 lf-cap font-semibold data-[state=active]:shadow-none data-[state=active]:ring-1 data-[state=active]:ring-border">
                    <span className="truncate">{t(`cropGrowth.${tab}`)}</span>
                  </TabsTrigger>
                ))}
              </TabsList>

              <TabsContent value="overview" className="mt-3">
                {analysisLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  </div>
                ) : latestAnalysis ? (
                  <CropGrowthAnalysisCard analysis={latestAnalysis} />
                ) : (
                  <div className="flex flex-col items-center gap-2 rounded-[var(--lf-r)] border border-dashed border-border bg-card px-4 py-8 text-center">
                    <span className="grid h-12 w-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
                      <Sprout className="h-6 w-6" aria-hidden />
                    </span>
                    <p className="lf-lab text-foreground">{t('cropGrowth.noHistory', 'No analysis yet')}</p>
                    <p className="lf-cap text-muted-foreground">{t('cropGrowth.startTracking', 'Upload crop photos to start tracking growth')}</p>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="history" className="mt-3">
                <CropGrowthHistory
                  uploads={(uploads || []).filter((upload): upload is typeof upload & { file_type: 'image' | 'video' } => upload.file_type === 'image' || upload.file_type === 'video')}
                  analyses={analysisHistory || []}
                  onViewAnalysis={(id) => {
                    console.log('View analysis:', id);
                  }}
                  onAnalyze={(upload) => {
                    const original = uploads?.find((item) => item.id === upload.id);
                    if (original) void analyzeUpload(original);
                  }}
                  isAnalyzing={isAnalyzing}
                />
              </TabsContent>
            </Tabs>
          </>
        )}
      </main>
    </div>
  );
}
