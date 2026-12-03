import React from 'react';
import {
  Leaf, AlertTriangle, TrendingUp, TrendingDown,
  Calendar, Droplets, Bug, Thermometer, CheckCircle2,
  Clock, Sprout, Lightbulb
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

interface AnalysisData {
  id: string;
  crop_current_status: string;
  detected_growth_stage?: string;
  expected_growth_stage?: string;
  growth_stage_deviation?: string;
  visual_observation_summary: string;
  detected_issues?: Array<{
    type: string;
    name: string;
    severity: string;
    affected_area: string;
    confidence: number;
    symptoms: string[];
  }>;
  canopy_health_score?: number;
  uniformity_score?: number;
  signal_confidence?: string;
  next_7_day_prediction?: string;
  risk_level?: string;
  risk_factors?: Array<{
    factor: string;
    probability: number;
    impact: string;
    timeframe: string;
  }>;
  recommended_actions?: Array<{
    action: string;
    timing: string;
    reason: string;
    priority: string;
    product?: string;
    dosage?: string;
    cost_estimate?: string;
    confidence_score?: number;
    based_on?: string[];
    scientific_reason?: string;
  }>;
  farmer_message: string;
  created_at: string;
  // New scientific metadata fields
  analysis_confidence?: number;
  analysis_based_on?: string[];
  scientific_methodology?: string;
  yield_estimate?: {
    range: string;
    confidence: number;
    assumptions: string[];
  };
}

interface CropGrowthAnalysisCardProps {
  analysis: AnalysisData;
  onActionComplete?: (actionIndex: number) => void;
}

const card = 'rounded-[var(--lf-r)] border bg-card p-3';
const chip = 'inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-0.5 lf-cap font-semibold';
const plainChip = `${chip} border-border bg-muted/50 text-muted-foreground`;

/** Confidence as a chip tone: 80+ good, 60+ caution, else weak. */
const confidenceTone = (pct: number) =>
  pct >= 80 ? 'border-success/40 bg-success/10 text-success'
    : pct >= 60 ? 'border-warning/50 bg-warning/15 text-foreground'
    : 'border-destructive/40 bg-destructive/10 text-destructive';

function Section({ icon: Icon, title, tone, children, aside }: {
  icon: React.ElementType; title: string; tone?: string; children: React.ReactNode; aside?: React.ReactNode;
}) {
  return (
    <section className={cn(card, tone ?? 'border-border')}>
      <div className="mb-2.5 flex items-center gap-2.5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
          <Icon className="h-5 w-5" aria-hidden />
        </span>
        <h3 className="lf-lab min-w-0 flex-1 break-words text-foreground">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function CropGrowthAnalysisCard({ analysis, onActionComplete }: CropGrowthAnalysisCardProps) {
  const { t } = useTranslation();

  // Stored codes (risk, severity, priority, deviation) are translated for display; an unlisted code shows as stored.
  const levelText = (level?: string) => t(`cropGrowth.levels.${(level || 'low').toLowerCase()}`, level || '');
  const riskTone = (risk?: string) =>
    risk === 'critical' || risk === 'high' ? 'border-destructive/40 bg-destructive/10 text-destructive'
      : risk === 'medium' ? 'border-warning/50 bg-warning/15 text-foreground'
      : 'border-success/40 bg-success/10 text-success';

  const getDeviationIcon = (deviation?: string) => {
    if (deviation === 'ahead') return <TrendingUp className="h-4 w-4 text-primary" aria-hidden />;
    if (deviation?.includes('delayed')) return <TrendingDown className="h-4 w-4 text-destructive" aria-hidden />;
    return <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden />;
  };

  const getIssueIcon = (type: string) => {
    switch (type) {
      case 'pest': return <Bug className="h-5 w-5" aria-hidden />;
      case 'disease': return <AlertTriangle className="h-5 w-5" aria-hidden />;
      case 'water_stress': return <Droplets className="h-5 w-5" aria-hidden />;
      case 'nutrient_deficiency': return <Leaf className="h-5 w-5" aria-hidden />;
      case 'weather_damage': return <Thermometer className="h-5 w-5" aria-hidden />;
      default: return <AlertTriangle className="h-5 w-5" aria-hidden />;
    }
  };

  const healthScore = analysis.canopy_health_score ? Math.round(analysis.canopy_health_score * 100) : 0;
  const healthBar = healthScore >= 70 ? 'bg-primary' : healthScore >= 40 ? 'bg-warning' : 'bg-destructive';
  const confidencePct = analysis.analysis_confidence != null ? Math.round(analysis.analysis_confidence * 100) : null;
  const deviation = analysis.growth_stage_deviation;

  return (
    <div className="space-y-3">
      {/* Farmer Message: the plain advice comes first */}
      <section className="flex items-start gap-3 rounded-[var(--lf-r)] border border-primary/40 bg-primary/5 p-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground">
          <Leaf className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h3 className="lf-lab text-foreground">{t('cropGrowth.expertAdvice', 'Expert Advice')}</h3>
          <p className="mt-0.5 break-words text-base leading-relaxed text-foreground">{analysis.farmer_message}</p>
        </div>
      </section>

      {/* Status Overview */}
      <Section icon={Sprout} title={t('cropGrowth.currentStatus', 'Current Status')}>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            <span className={cn(chip, riskTone(analysis.risk_level))}>
              {t('cropGrowth.riskWord', 'Risk')}: {levelText(analysis.risk_level)}
            </span>
            {confidencePct != null && (
              <span className={cn(chip, confidenceTone(confidencePct))}>
                {confidencePct}% {t('cropGrowth.confident', 'confident')}
              </span>
            )}
          </div>

          <p className="break-words text-base leading-relaxed text-foreground">{analysis.crop_current_status}</p>

          {/* Analysis Based On */}
          {analysis.analysis_based_on && analysis.analysis_based_on.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="lf-cap text-muted-foreground">{t('cropGrowth.basedOn', 'Based on')}:</span>
              {analysis.analysis_based_on.map((factor, idx) => (
                <span key={idx} className={plainChip}><span className="min-w-0 break-words">{factor}</span></span>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            {/* Health Score */}
            <div className="rounded-2xl bg-muted/50 p-3">
              <p className="lf-cap text-muted-foreground">{t('cropGrowth.healthScore', 'Health Score')}</p>
              <p className="lf-head mt-0.5 text-foreground">{healthScore}%</p>
              <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                <span className={cn('block h-full rounded-full', healthBar)} style={{ width: `${healthScore}%` }} />
              </span>
            </div>

            {/* Growth Stage */}
            <div className="min-w-0 rounded-2xl bg-muted/50 p-3">
              <p className="lf-cap text-muted-foreground">{t('cropGrowth.growthStage', 'Growth Stage')}</p>
              <p className="lf-lab mt-0.5 break-words text-foreground">{analysis.detected_growth_stage || t('cropGrowth.stageUnknown')}</p>
              {deviation && (
                <p className={cn('mt-1 flex items-center gap-1 lf-cap font-semibold',
                  deviation === 'on_track' ? 'text-primary' : deviation.includes('delayed') ? 'text-destructive' : 'text-foreground')}>
                  {getDeviationIcon(deviation)}
                  {t(`cropGrowth.deviation.${deviation}`, deviation.replace(/_/g, ' '))}
                </p>
              )}
            </div>
          </div>

          {/* Yield Estimate with Context */}
          {analysis.yield_estimate && (
            <div className="rounded-2xl border border-primary/30 bg-primary/5 p-3">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="lf-cap font-semibold text-muted-foreground">{t('cropGrowth.yieldEstimate', 'Expected Yield')}</span>
                <span className={plainChip}>{analysis.yield_estimate.confidence}% {t('cropGrowth.confidence', 'confidence')}</span>
              </div>
              <p className="lf-head mt-1 break-words text-primary">{analysis.yield_estimate.range}</p>
              {analysis.yield_estimate.assumptions && analysis.yield_estimate.assumptions.length > 0 && (
                <div className="mt-2">
                  <p className="lf-cap font-semibold text-muted-foreground">{t('cropGrowth.assumptions', 'Assumptions')}:</p>
                  <ul className="mt-1 space-y-0.5">
                    {analysis.yield_estimate.assumptions.map((assumption, idx) => (
                      <li key={idx} className="lf-cap break-words text-muted-foreground">• {assumption}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </Section>

      {/* Issues Detected */}
      {analysis.detected_issues && analysis.detected_issues.length > 0 && (
        <Section icon={AlertTriangle} title={t('cropGrowth.issuesDetected', 'Issues Detected')} tone="border-warning/50">
          <ul className="space-y-2">
            {analysis.detected_issues.map((issue, idx) => (
              <li key={idx} className="flex items-start gap-3 rounded-2xl bg-muted/50 p-3">
                <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-2xl',
                  issue.severity === 'severe' ? 'bg-destructive/15 text-destructive'
                    : issue.severity === 'moderate' ? 'bg-warning/20 text-warning' : 'bg-muted text-muted-foreground')}>
                  {getIssueIcon(issue.type)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="lf-lab break-words text-foreground">{issue.name}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <span className={plainChip}>{t(`cropGrowth.severity.${issue.severity}`, issue.severity)}</span>
                    <span className={plainChip}>{issue.confidence}% {t('cropGrowth.confidence', 'confidence')}</span>
                  </div>
                  {issue.symptoms?.length > 0 && (
                    <p className="mt-1 lf-cap break-words text-muted-foreground">{issue.symptoms.join(', ')}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* Predictions */}
      {analysis.next_7_day_prediction && (
        <Section icon={Calendar} title={t('cropGrowth.prediction7Day', '7-Day Prediction')}>
          <p className="break-words text-base leading-relaxed text-foreground">{analysis.next_7_day_prediction}</p>

          {analysis.risk_factors && analysis.risk_factors.length > 0 && (
            <div className="mt-3 space-y-2">
              <p className="lf-cap font-semibold text-muted-foreground">{t('cropGrowth.riskFactors', 'Risk Factors')}:</p>
              {analysis.risk_factors.map((risk, idx) => (
                <div key={idx}>
                  <div className="flex items-start justify-between gap-2 lf-cap text-foreground">
                    <span className="min-w-0 break-words">{risk.factor}</span>
                    <span className="shrink-0 font-semibold">{risk.probability}%</span>
                  </div>
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                    <span className="block h-full rounded-full bg-warning" style={{ width: `${Math.max(0, Math.min(100, risk.probability))}%` }} />
                  </span>
                </div>
              ))}
            </div>
          )}
        </Section>
      )}

      {/* Recommended Actions */}
      {analysis.recommended_actions && analysis.recommended_actions.length > 0 && (
        <Section icon={CheckCircle2} title={t('cropGrowth.recommendedActions', 'Recommended Actions')} tone="border-primary/50">
          <ul className="space-y-2">
            {analysis.recommended_actions.map((action, idx) => (
              <li
                key={idx}
                className={cn('rounded-2xl border p-3',
                  action.priority === 'critical' ? 'border-destructive/50 bg-destructive/5'
                    : action.priority === 'high' ? 'border-warning/50 bg-warning/5' : 'border-border')}
              >
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {action.priority && (
                        <span className={cn(chip, action.priority === 'critical' || action.priority === 'high'
                          ? 'border-destructive/40 bg-destructive/10 text-destructive' : 'border-border bg-muted/50 text-muted-foreground')}>
                          {levelText(action.priority)}
                        </span>
                      )}
                      {action.timing && (
                        <span className={plainChip}>
                          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden />
                          <span className="min-w-0 break-words">{action.timing}</span>
                        </span>
                      )}
                      {action.confidence_score != null && (
                        <span className={cn(chip, confidenceTone(Math.round(action.confidence_score * 100)))}>
                          {Math.round(action.confidence_score * 100)}%
                        </span>
                      )}
                    </div>
                    <p className="lf-lab mt-1.5 break-words text-foreground">{action.action}</p>
                    <p className="mt-0.5 lf-cap break-words text-muted-foreground">{action.reason}</p>

                    {/* Scientific basis for action */}
                    {action.based_on && action.based_on.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {action.based_on.map((basis, bIdx) => (
                          <span key={bIdx} className={cn(chip, 'border-primary/30 bg-primary/10 text-primary')}>
                            <span className="min-w-0 break-words">{basis}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {action.scientific_reason && (
                      <p className="mt-2 flex items-start gap-1.5 rounded-2xl bg-muted/50 p-2.5 lf-cap text-muted-foreground">
                        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                        <span className="min-w-0 break-words">{action.scientific_reason}</span>
                      </p>
                    )}

                    {(action.product || action.dosage) && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {[action.product, action.dosage, action.cost_estimate].filter(Boolean).map((text, cIdx) => (
                          <span key={cIdx} className={cn(chip, 'border-border bg-background text-foreground')}>
                            <span className="min-w-0 break-words">{text}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {onActionComplete && (
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-11 w-11 shrink-0 rounded-full border-border"
                      aria-label={t('cropGrowth.done', 'Done')}
                      onClick={() => onActionComplete(idx)}
                    >
                      <CheckCircle2 className="h-5 w-5" aria-hidden />
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
