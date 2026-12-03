import React from 'react';
import { AlertTriangle, Bell, CheckCircle, Eye, Clock, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { formatFarmerDate } from '@/lib/dateFormat';

interface Alert {
  id: string;
  land_id: string;
  alert_type: 'observation' | 'action_required' | 'critical_risk';
  alert_category: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'danger';
  recommended_action?: string;
  action_deadline?: string;
  is_read: boolean;
  is_actioned: boolean;
  created_at: string;
}

interface CropGrowthAlertsProps {
  alerts: Alert[];
  onMarkRead: (alertId: string) => void;
  onMarkActioned: (alertId: string) => void;
  className?: string;
}

export function CropGrowthAlerts({ 
  alerts, 
  onMarkRead, 
  onMarkActioned,
  className 
}: CropGrowthAlertsProps) {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language || 'en').split('-')[0];

  if (alerts.length === 0) {
    return (
      <div className={cn('flex items-center gap-3 rounded-[var(--lf-r)] border border-success/40 bg-success/10 p-3', className)}>
        <CheckCircle className="h-6 w-6 shrink-0 text-success" aria-hidden />
        <div className="min-w-0">
          <p className="lf-lab text-foreground">{t('cropGrowth.noAlerts', 'All Clear!')}</p>
          <p className="lf-cap text-muted-foreground">{t('cropGrowth.noAlertsDesc', 'Your crops are healthy with no issues detected.')}</p>
        </div>
      </div>
    );
  }

  const isDanger = (a: Alert) => a.alert_type === 'critical_risk' || a.severity === 'danger';
  const isWarning = (a: Alert) => a.alert_type === 'action_required' || a.severity === 'warning';

  return (
    <section className={cn('space-y-2', className)}>
      <h3 className="flex items-center gap-2 px-1 lf-lab text-foreground">
        <Bell className="h-4 w-4" aria-hidden />
        {t('cropGrowth.alerts', 'Alerts')}
        <span className="rounded-full border border-border bg-card px-2 lf-cap font-semibold text-muted-foreground">{alerts.length}</span>
      </h3>

      {alerts.map((alert) => {
        const danger = isDanger(alert);
        const warning = !danger && isWarning(alert);
        const Icon = danger ? AlertTriangle : warning ? Bell : Eye;
        return (
          <article
            key={alert.id}
            className={cn('rounded-[var(--lf-r)] border p-3',
              danger ? 'border-destructive/40 bg-destructive/5' : warning ? 'border-warning/50 bg-warning/10' : 'border-border bg-card',
              alert.is_read && 'opacity-70')}
          >
            <div className="flex items-start gap-3">
              <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-2xl',
                danger ? 'bg-destructive/15 text-destructive' : warning ? 'bg-warning/20 text-warning' : 'bg-primary/10 text-primary')}>
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="lf-lab break-words text-foreground">{alert.title}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span className={cn('inline-flex items-center rounded-full border px-2.5 py-0.5 lf-cap font-semibold',
                    danger ? 'border-destructive/40 text-destructive' : warning ? 'border-warning/50 text-foreground' : 'border-border text-muted-foreground')}>
                    {t(`cropGrowth.alertType.${alert.alert_type}`, alert.alert_type.replace(/_/g, ' '))}
                  </span>
                  <span className="inline-flex items-center gap-1 lf-cap text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" aria-hidden />
                    {formatFarmerDate(new Date(alert.created_at), lang)}
                  </span>
                </div>

                <p className="mt-1.5 break-words lf-cap text-foreground">{alert.message}</p>

                {alert.recommended_action && (
                  <p className="mt-1.5 flex items-start gap-1 lf-cap font-semibold text-primary">
                    <ChevronRight className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    <span className="min-w-0 break-words">{alert.recommended_action}</span>
                  </p>
                )}
              </div>
            </div>

            {(!alert.is_read || (!alert.is_actioned && alert.alert_type !== 'observation')) && (
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                {!alert.is_read && (
                  <Button variant="outline" className="h-11 rounded-full border-border px-4" onClick={() => onMarkRead(alert.id)}>
                    {t('cropGrowth.markRead', 'Mark Read')}
                  </Button>
                )}
                {!alert.is_actioned && alert.alert_type !== 'observation' && (
                  <Button className="h-11 gap-1.5 rounded-full px-4" onClick={() => onMarkActioned(alert.id)}>
                    <CheckCircle className="h-4 w-4" aria-hidden />
                    {t('cropGrowth.done', 'Done')}
                  </Button>
                )}
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}
