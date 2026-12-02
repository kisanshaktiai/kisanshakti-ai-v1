import React, { useState, useEffect, useCallback } from 'react';
import { CheckCircle2, Flame, Target, ChevronDown } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

interface TaskStatisticsWidgetProps {
  scheduleId: string;
  className?: string;
  /** Changes whenever the farmer ticks a task, so the numbers refresh at once. */
  refreshKey?: number;
  /** Inside another card: only the done / streak tiles, no card or open-close header of its own. */
  embedded?: boolean;
}

interface TaskStats {
  totalCompleted: number;
  totalTasks: number;
  completionRate: number;
  currentStreak: number;
  longestStreak: number;
}

export function TaskStatisticsWidget({ scheduleId, className, refreshKey, embedded = false }: TaskStatisticsWidgetProps) {
  const { t } = useTranslation();
  const [isExpanded, setIsExpanded] = useState(false);
  const [stats, setStats] = useState<TaskStats>({
    totalCompleted: 0,
    totalTasks: 0,
    completionRate: 0,
    currentStreak: 0,
    longestStreak: 0,
  });
  const [loading, setLoading] = useState(true);

  const fetchTaskStatistics = useCallback(async () => {
    try {
      // Session-verified edge read; direct PostgREST on schedule_tasks is denied for anon.
      const { schedulesApi } = await import('@/services/schedulesApi');
      const tasks = await schedulesApi.fetchTasks(scheduleId);

      if (!tasks || tasks.length === 0) {
        setLoading(false);
        return;
      }

      const totalTasks = tasks.length;
      const completedTasks = tasks.filter(t => t.status === 'completed');
      const totalCompleted = completedTasks.length;
      const completionRate = totalTasks > 0 ? Math.round((totalCompleted / totalTasks) * 100) : 0;

      const streaks = calculateStreaks(completedTasks);

      setStats({
        totalCompleted,
        totalTasks,
        completionRate,
        currentStreak: streaks.current,
        longestStreak: streaks.longest,
      });
    } catch (error) {
      console.error('Error fetching task statistics:', error);
    } finally {
      setLoading(false);
    }
  }, [scheduleId]);

  useEffect(() => { if (refreshKey !== undefined) fetchTaskStatistics(); }, [refreshKey, fetchTaskStatistics]);

  // Initial fetch and real-time subscription
  useEffect(() => {
    fetchTaskStatistics();

    // Subscribe to real-time updates for this schedule's tasks
    const channel = supabase
      .channel(`task-stats-${scheduleId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'schedule_tasks',
          filter: `schedule_id=eq.${scheduleId}`
        },
        () => {
          // Refetch stats when any task changes
          fetchTaskStatistics();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [scheduleId, fetchTaskStatistics]);

  const calculateStreaks = (completedTasks: any[]) => {
    if (completedTasks.length === 0) {
      return { current: 0, longest: 0 };
    }

    const tasksByDate = new Map<string, number>();
    completedTasks.forEach(task => {
      if (task.completed_at) {
        const dateKey = new Date(task.completed_at).toISOString().split('T')[0];
        tasksByDate.set(dateKey, (tasksByDate.get(dateKey) || 0) + 1);
      }
    });

    const sortedDates = Array.from(tasksByDate.keys()).sort();
    
    let currentStreak = 0;
    let longestStreak = 0;
    let tempStreak = 0;
    
    const today = new Date().toISOString().split('T')[0];
    let lastDate: Date | null = null;

    sortedDates.forEach(dateStr => {
      const currentDate = new Date(dateStr);
      
      if (lastDate === null) {
        tempStreak = 1;
      } else {
        const diffDays = Math.floor((currentDate.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24));
        
        if (diffDays === 1) {
          tempStreak++;
        } else {
          longestStreak = Math.max(longestStreak, tempStreak);
          tempStreak = 1;
        }
      }
      
      const diffFromToday = Math.floor((new Date(today).getTime() - currentDate.getTime()) / (1000 * 60 * 60 * 24));
      if (diffFromToday <= 1) {
        currentStreak = tempStreak;
      }
      
      lastDate = currentDate;
    });

    longestStreak = Math.max(longestStreak, tempStreak);
    
    return { current: currentStreak, longest: longestStreak };
  };

  if (loading) {
    return <div className={cn(embedded ? 'h-9 animate-pulse rounded-2xl bg-muted/50' : 'h-14 animate-pulse rounded-[var(--lf-r)] border border-border bg-muted/50', className)} />;
  }

  const details = (
          <div className="space-y-3 border-t border-border p-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-2xl border border-success/40 bg-success/10 p-3">
                <p className="flex items-center gap-1.5 lf-cap font-semibold text-success">
                  <CheckCircle2 className="h-4 w-4" aria-hidden />
                  {t('schedule.task_statistics.completed')}
                </p>
                <p className="lf-head mt-1 text-foreground">{stats.totalCompleted}</p>
              </div>

              <div className={cn('rounded-2xl border p-3', stats.currentStreak >= 3 ? 'border-primary/40 bg-primary/10' : 'border-border bg-muted/40')}>
                <p className={cn('flex items-center gap-1.5 lf-cap font-semibold', stats.currentStreak >= 3 ? 'text-primary' : 'text-muted-foreground')}>
                  <Flame className="h-4 w-4" aria-hidden />
                  {t('schedule.task_statistics.streak')}
                </p>
                <p className="mt-1 flex items-baseline gap-1">
                  <span className="lf-head text-foreground">{stats.currentStreak}</span>
                  <span className="lf-cap text-muted-foreground">{t('schedule.task_statistics.days')}</span>
                </p>
                {stats.longestStreak > stats.currentStreak && (
                  <p className="lf-cap text-muted-foreground">
                    {t('schedule.task_statistics.best_streak', { days: stats.longestStreak })}
                  </p>
                )}
              </div>
            </div>

            <p className="flex items-center justify-between lf-cap text-muted-foreground">
              <span>{t('schedule.task_statistics.completion_rate')}</span>
              <span className="font-semibold text-foreground">{stats.completionRate}%</span>
            </p>

            {/* Achievement Badges */}
            {(stats.completionRate === 100 || stats.currentStreak >= 7) && (
              <div className="flex flex-wrap items-center justify-center gap-2">
                {stats.completionRate === 100 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-success/40 bg-success/10 px-3 py-1 lf-cap font-semibold text-success">
                    <CheckCircle2 className="h-4 w-4" aria-hidden />
                    {t('schedule.task_statistics.perfect_score')}
                  </span>
                )}
                {stats.currentStreak >= 7 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 lf-cap font-semibold text-primary">
                    <Flame className="h-4 w-4" aria-hidden />
                    {t('schedule.task_statistics.on_fire', { days: stats.currentStreak })}
                  </span>
                )}
              </div>
            )}
          </div>
  );

  // Inside the field card the done count and rate are already shown, so only the streak is added.
  if (embedded) {
    return (
      <p className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl bg-muted/50 px-3 py-2 lf-cap text-muted-foreground', className)}>
        <Flame className={cn('h-4 w-4', stats.currentStreak >= 3 ? 'text-primary' : 'text-muted-foreground')} aria-hidden />
        <span>{t('schedule.task_statistics.streak')}</span>
        <span className="font-semibold text-foreground">{stats.currentStreak} {t('schedule.task_statistics.days')}</span>
        {stats.longestStreak > stats.currentStreak && <span>· {t('schedule.task_statistics.best_streak', { days: stats.longestStreak })}</span>}
      </p>
    );
  }

  const rateTone = stats.completionRate >= 70 ? 'bg-success' : stats.completionRate >= 40 ? 'bg-warning' : 'bg-muted-foreground';

  return (
    <div className={cn('overflow-hidden rounded-[var(--lf-r)] border border-border bg-card', className)}>
      <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
        <CollapsibleTrigger asChild>
          <button type="button" className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-muted/40">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
              <Target className="h-5 w-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="lf-lab block truncate text-foreground">{t('schedule.task_statistics.title')}</span>
              {/* Done out of all tasks, as a thin bar the farmer reads at a glance. */}
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                <span className={cn('block h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none', rateTone)} style={{ width: `${stats.completionRate}%` }} />
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <span className="lf-lab text-foreground">{stats.totalCompleted}/{stats.totalTasks}</span>
              <span className="rounded-full border border-border bg-muted px-2 lf-cap font-semibold text-foreground">{stats.completionRate}%</span>
              {stats.currentStreak >= 3 && (
                <span className="inline-flex items-center gap-0.5 lf-cap font-semibold text-primary">
                  <Flame className="h-4 w-4" aria-hidden />{stats.currentStreak}
                </span>
              )}
              <ChevronDown className={cn('h-5 w-5 text-muted-foreground transition-transform motion-reduce:transition-none', isExpanded && 'rotate-180')} aria-hidden />
            </span>
          </button>
        </CollapsibleTrigger>

        <CollapsibleContent>
          {details}
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
