import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Check, ChevronRight, ListChecks, Wheat } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { schedulesApi } from '@/services/schedulesApi';
import { formatSkyDay } from '@/hooks/useFieldSky';
import { scheduleLink } from '@/lib/scheduleDeepLink';
import type { TaskLite } from '@/lib/fieldYear';
import { taskIcon } from './taskIcon';

/** The one job for this field now, with "done" beside it, and the next one coming. Same call as the Work page to mark it done. */
export function TodayJob({ landId, job, daysLate, next, overdue, onChanged }: { landId: string; job: TaskLite | null; daysLate: number; next: TaskLite | null; /** the harvest date has passed: then the page does not say that nothing is left to do */ overdue?: string | null; onChanged: () => Promise<unknown> }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const day = (d: string) => formatSkyDay(d.slice(0, 10), i18n.language, 'long');

  const markDone = async () => {
    if (!job) return;
    setSaving(true);
    try {
      await schedulesApi.setTaskCompletion(job.id, true, new Date().toISOString(), null);
      await Promise.all([onChanged(), queryClient.invalidateQueries({ queryKey: ['schedules'] })]);
    } catch { toast({ title: t('schedule.toast.sync_failed'), variant: 'destructive' }); } finally { setSaving(false); }
  };
  const Icon = taskIcon(job?.task_type);
  const NextIcon = taskIcon(next?.task_type);
  const when = !job ? null : daysLate === 0 ? t('lands.page.job_today') : daysLate === 1 ? t('lands.page.job_yesterday') : t('lands.page.job_late', { date: day(job.task_date) });

  return (
    <section data-guide="land-job" className={`rounded-[var(--lf-r)] border p-3 ${job ? 'border-accent bg-accent/15' : 'border-border bg-card'}`}>
      {job ? <>
        <button type="button" onClick={() => navigate(scheduleLink(landId, { taskId: job.id, date: job.task_date }))} className="flex w-full items-center gap-3 text-start">
          <span className="lf-tile bg-card text-primary"><Icon size={26} aria-hidden /></span>
          <span className="min-w-0 flex-1">
            <span className={`lf-cap block font-bold ${daysLate ? 'text-warning' : 'text-primary'}`}>{when}</span>
            <span className="lf-head block leading-snug text-foreground" style={{ overflowWrap: 'anywhere' }}>{job.task_name}</span>
          </span>
          <ChevronRight size={20} aria-hidden className="shrink-0 text-muted-foreground rtl:rotate-180" />
        </button>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={saving} onClick={() => void markDone()} className="flex min-w-fit flex-1 items-center justify-center gap-2 rounded-full bg-primary px-3 lf-lab font-bold text-primary-foreground disabled:opacity-60" style={{ minHeight: 'var(--lf-tap)' }}><Check size={20} aria-hidden />{t('living.day.mark_done')}</button>
          <button type="button" onClick={() => navigate(scheduleLink(landId, { view: 'all' }))} className="flex min-w-fit flex-1 items-center justify-center gap-2 rounded-full border border-border bg-card px-3 lf-lab font-bold text-foreground" style={{ minHeight: 'var(--lf-tap)' }}><ListChecks size={19} aria-hidden />{t('lands.page.all_jobs')}</button>
        </div>
      </> : (
        <button type="button" onClick={() => navigate(scheduleLink(landId, { view: 'all' }))} className="flex w-full items-center gap-3 text-start">
          <span className={`lf-tile ${overdue ? 'bg-warning/10 text-warning' : 'bg-success/15 text-success'}`}>{overdue ? <Wheat size={26} aria-hidden /> : <Check size={26} aria-hidden />}</span>
          <span className="min-w-0 flex-1"><span className="lf-lab block font-bold text-foreground">{overdue ?? t('living.brief.all_clear')}</span><span className="lf-cap block font-bold text-primary">{t('lands.page.all_jobs')}</span></span>
          <ChevronRight size={20} aria-hidden className="shrink-0 text-muted-foreground rtl:rotate-180" />
        </button>
      )}
      {next && (
        <p className="mt-3 flex items-start gap-2 border-t border-dashed border-foreground/20 pt-2.5 lf-cap font-semibold text-foreground"><NextIcon size={18} aria-hidden className="mt-0.5 shrink-0 text-info" /><span style={{ overflowWrap: 'anywhere' }}>{t('lands.page.job_next', { date: day(next.task_date), task: next.task_name })}</span></p>
      )}
    </section>
  );
}
