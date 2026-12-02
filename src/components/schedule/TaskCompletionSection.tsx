import React from 'react';
import { Button } from '@/components/ui/button';
import { Flag, CheckCircle2, Clock, RotateCcw, Loader2 } from 'lucide-react';
import { format } from 'date-fns';
import { useTranslation } from 'react-i18next';

interface TaskCompletionSectionProps {
  taskId: string;
  status: string;
  completedAt?: string;
  onComplete: (taskId: string, workDate?: string) => void;
  onUnmark?: (taskId: string) => void;
  /** Kept for callers; the extra "done" badge it hid is no longer drawn. */
  isCompacting?: boolean;
  /** Past card the farmer has not confirmed yet: ask the day he did the work (yyyy-MM-dd). */
  askWorkDate?: boolean;
  /** Planned day of the task (yyyy-MM-dd); default answer for askWorkDate. */
  plannedDate?: string;
  /** Set while the card's day has not come: shown instead of the done button (the server refuses it too). */
  notDueText?: string;
}

export function TaskCompletionSection({
  taskId,
  status,
  completedAt,
  onComplete,
  onUnmark,
  askWorkDate = false,
  plannedDate,
  notDueText,
}: TaskCompletionSectionProps) {
  const { t, i18n } = useTranslation();
  const [isCompleting, setIsCompleting] = React.useState(false);
  const [optimisticStatus, setOptimisticStatus] = React.useState(status);
  const today = format(new Date(), 'yyyy-MM-dd');
  const [workDate, setWorkDate] = React.useState(() => plannedDate && plannedDate.slice(0, 10) < today ? plannedDate.slice(0, 10) : today);
  // Only the day is known for confirmed past work, so show the day in the farmer's language, never a time.
  const completedDay = (() => {
    if (!completedAt) return t('schedule.completion.just_now');
    try { return new Intl.DateTimeFormat(`${i18n.language || 'en'}-IN`, { day: '2-digit', month: 'short', year: 'numeric', numberingSystem: 'latn' }).format(new Date(completedAt)); }
    catch { return format(new Date(completedAt), 'dd MMM yyyy'); }
  })();
  const isCompleted = optimisticStatus === 'completed';
  const isPending = optimisticStatus === 'pending';
  const isExpired = optimisticStatus === 'expired';

  // Sync optimistic state with prop changes
  React.useEffect(() => {
    setOptimisticStatus(status);
  }, [status]);

  const handleComplete = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    console.log('Mark Done button clicked for task:', taskId);
    
    if (isCompleting) return;
    
    // Optimistically set to completed
    setOptimisticStatus('completed');
    setIsCompleting(true);
    
    try {
      await onComplete(taskId, askWorkDate ? workDate : undefined);
    } catch (error) {
      // Rollback on error
      setOptimisticStatus(status);
    } finally {
      setIsCompleting(false);
    }
  };

  const handleUnmark = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    console.log('Unmark button clicked for task:', taskId);
    
    if (isCompleting) return;
    
    // Optimistically set back to pending
    setOptimisticStatus('pending');
    setIsCompleting(true);
    
    try {
      if (onUnmark) {
        await onUnmark(taskId);
      }
    } catch (error) {
      // Rollback on error
      setOptimisticStatus(status);
    } finally {
      setIsCompleting(false);
    }
  };

  return (
    <div id={`task-completion-${taskId}`} className="space-y-3 border-t border-border pt-4">
      {/* Status Line */}
      <p className="flex items-center gap-2">
        {isPending ? (
          <>
            <Clock className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="lf-lab text-foreground">
              {notDueText ?? (askWorkDate ? t('schedule.completion.confirm_past') : t('schedule.completion.mark_when_finished'))}
            </span>
          </>
        ) : isCompleted ? (
          <>
            <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden />
            <span className="lf-lab text-success">
              {t('schedule.completion.completed_on', { date: completedDay })}
            </span>
          </>
        ) : (
          <span className="lf-cap text-muted-foreground">
            {t('schedule.completion.status', { status: optimisticStatus })}
          </span>
        )}
      </p>

      {/* Action Section */}
      {isCompleted ? (
        <Button
          type="button"
          variant="outline"
          onClick={handleUnmark}
          disabled={isCompleting || !onUnmark}
          className="pointer-events-auto h-12 w-full gap-2 rounded-full border-border lf-lab"
        >
          {isCompleting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              {t('schedule.completion.undoing')}
            </>
          ) : (
            <>
              <RotateCcw className="h-4 w-4" aria-hidden />
              {t('schedule.completion.unmark')}
            </>
          )}
        </Button>
      ) : isExpired || notDueText ? null : (
        <div className="space-y-3">
          {askWorkDate && (
            <div className="space-y-1.5">
              <label className="lf-lab block text-foreground" htmlFor={`work-date-${taskId}`}>
                {t('schedule.completion.work_date_label')}
              </label>
              <input
                id={`work-date-${taskId}`}
                type="date"
                max={today}
                value={workDate}
                onChange={(event) => setWorkDate(event.target.value && event.target.value <= today ? event.target.value : today)}
                className="h-12 w-full rounded-full border border-input bg-background px-4 text-base font-semibold text-foreground"
              />
            </div>
          )}
          <Button
            type="button"
            variant="default"
            onClick={handleComplete}
            disabled={isCompleting}
            className="pointer-events-auto h-14 w-full gap-2 rounded-full lf-lab font-bold active:scale-[0.98] motion-reduce:active:scale-100"
          >
            {isCompleting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                {t('schedule.completion.syncing')}
              </>
            ) : (
              <>
                <Flag className="h-5 w-5" aria-hidden />
                {t('schedule.completion.mark_done')}
              </>
            )}
          </Button>
        </div>
      )}
    </div>
  );
}
