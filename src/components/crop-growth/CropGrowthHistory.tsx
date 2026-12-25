import React from 'react';
import { TrendingUp, TrendingDown, Minus, Calendar } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { formatFarmerDate } from '@/lib/dateFormat';

interface Upload {
  id: string;
  file_url: string;
  file_type: 'image' | 'video';
  upload_timestamp: string;
  is_processed: boolean;
  notes?: string;
}

interface Analysis {
  id: string;
  upload_id: string;
  crop_current_status: string;
  detected_growth_stage?: string;
  growth_stage_deviation?: string;
  canopy_health_score?: number;
  risk_level?: string;
  created_at: string;
}

interface CropGrowthHistoryProps {
  uploads: Upload[];
  analyses: Analysis[];
  onViewAnalysis: (analysisId: string) => void;
  onAnalyze: (upload: Upload) => void;
  isAnalyzing?: boolean;
  className?: string;
}

export function CropGrowthHistory({ 
  uploads, 
  analyses,
  onAnalyze,
  isAnalyzing,
  className 
}: CropGrowthHistoryProps) {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language || 'en').split('-')[0];
  const timeOf = (value: string) => {
    try { return new Intl.DateTimeFormat(`${lang}-IN`, { hour: 'numeric', minute: '2-digit', numberingSystem: 'latn' }).format(new Date(value)); }
    catch { return ''; }
  };

  const getAnalysisForUpload = (uploadId: string) => {
    return analyses.find(a => a.upload_id === uploadId);
  };

  const getTrendIcon = (deviation?: string) => {
    if (deviation === 'ahead') return <TrendingUp className="h-4 w-4 shrink-0 text-primary" aria-hidden />;
    if (deviation?.includes('delayed')) return <TrendingDown className="h-4 w-4 shrink-0 text-destructive" aria-hidden />;
    return <Minus className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />;
  };

  const chip = 'inline-flex items-center rounded-full border px-2.5 py-0.5 lf-cap font-semibold';
  const getRiskBadge = (risk?: string) => (
    <span className={cn(chip, risk === 'critical' || risk === 'high'
      ? 'border-destructive/40 bg-destructive/10 text-destructive' : 'border-border bg-muted/50 text-muted-foreground')}>
      {t('cropGrowth.riskWord', 'Risk')}: {t(`cropGrowth.levels.${(risk || 'low').toLowerCase()}`, risk || '')}
    </span>
  );

  if (uploads.length === 0) {
    return (
      <div className={cn('flex flex-col items-center gap-2 rounded-[var(--lf-r)] border border-dashed border-border bg-card px-4 py-8 text-center', className)}>
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
          <Calendar className="h-6 w-6" aria-hidden />
        </span>
        <p className="lf-lab text-foreground">{t('cropGrowth.noHistory', 'No uploads yet')}</p>
        <p className="lf-cap text-muted-foreground">{t('cropGrowth.startTracking', 'Upload crop photos to start tracking growth')}</p>
      </div>
    );
  }

  // The dot on the rail carries the same reading as the badge: high risk, a weak canopy, or fine.
  const railTone = (analysis?: Analysis, health?: number | null) =>
    analysis?.risk_level === 'critical' || analysis?.risk_level === 'high' ? 'bg-destructive'
      : health != null && health < 70 ? 'bg-warning'
      : analysis ? 'bg-primary' : 'bg-border';

  return (
    <section className={cn('rounded-[var(--lf-r)] border border-border bg-card p-3', className)}>
      <h3 className="flex items-center gap-2 lf-lab text-foreground">
        <Calendar className="h-4 w-4 text-primary" aria-hidden />
        {t('cropGrowth.journey')}
      </h3>
      {/* One rail, newest photo first: each check is a stop on it */}
      <ul className="relative mt-2 pl-6 before:absolute before:bottom-3 before:left-[7px] before:top-3 before:w-0.5 before:rounded-full before:bg-border">
        {uploads.map((upload) => {
          const analysis = getAnalysisForUpload(upload.id);
          const healthScore = analysis?.canopy_health_score
            ? Math.round(analysis.canopy_health_score * 100)
            : null;

          return (
            <li key={upload.id} className="relative flex gap-3 border-t border-border py-3 first:border-t-0">
              <span className={cn('absolute -left-6 top-5 h-4 w-4 rounded-full border-2 border-card', railTone(analysis, healthScore))} aria-hidden />
              {/* Thumbnail */}
              <div className="relative h-[72px] w-[72px] shrink-0 overflow-hidden rounded-2xl bg-muted">
                {upload.file_type === 'video' ? (
                  <video src={upload.file_url} className="h-full w-full object-cover" preload="metadata" />
                ) : (
                  <img src={upload.file_url} alt={t('cropGrowth.photoAlt')} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                )}
                {healthScore !== null && (
                  <div className={cn('absolute inset-x-0 bottom-0 py-0.5 text-center lf-cap font-bold',
                    healthScore >= 70 ? 'bg-primary text-primary-foreground' :
                    healthScore >= 40 ? 'bg-warning text-warning-foreground' :
                    'bg-destructive text-destructive-foreground')}>
                    {healthScore}%
                  </div>
                )}
              </div>

              {/* Info */}
              <div className="min-w-0 flex-1">
                <p className="lf-lab text-foreground">
                  {formatFarmerDate(new Date(upload.upload_timestamp), lang)}
                  <span className="ml-1.5 lf-cap font-normal text-muted-foreground">{timeOf(upload.upload_timestamp)}</span>
                </p>

                {analysis ? (
                  <div className="mt-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {getTrendIcon(analysis.growth_stage_deviation)}
                      {analysis.detected_growth_stage && <span className="min-w-0 break-words lf-cap font-semibold text-foreground">{analysis.detected_growth_stage}</span>}
                      {getRiskBadge(analysis.risk_level)}
                    </div>
                    <p className="line-clamp-2 lf-cap text-muted-foreground">{analysis.crop_current_status}</p>
                  </div>
                ) : (
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className={cn(chip, 'border-border text-muted-foreground')}>
                      {upload.is_processed ? t('cropGrowth.checked') : t('cropGrowth.waiting')}
                    </span>
                    {upload.notes && <span className="min-w-0 truncate lf-cap text-muted-foreground">{upload.notes}</span>}
                  </div>
                )}
              </div>

              {/* Actions */}
              {!analysis && !upload.is_processed && (
                <Button
                  variant="outline"
                  className="h-11 shrink-0 self-center rounded-full border-border px-4"
                  onClick={() => onAnalyze(upload)}
                  disabled={isAnalyzing}
                >
                  {t('cropGrowth.analyze', 'Analyze')}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
