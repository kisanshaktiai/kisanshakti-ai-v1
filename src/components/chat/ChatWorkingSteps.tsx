import { Check } from 'lucide-react';
import { useShownWorkingSteps, type WorkingStep } from '@/hooks/useChatWorkingSteps';

function DoneRow({ label, detail }: { label: string; detail?: string }) {
  return (
    <li className="flex items-start gap-2.5">
      <span className="mt-0.5 grid h-5 w-5 flex-none place-items-center rounded-full bg-primary/15 text-primary" aria-hidden>
        <Check className="h-3 w-3" strokeWidth={3} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold leading-snug text-foreground">{label}</span>
        {detail && <span className="block break-words text-xs leading-snug text-muted-foreground">{detail}</span>}
      </span>
    </li>
  );
}

/**
 * Shown while the farmer waits: finished steps as ticks, the step in hand on the turning ring.
 * `fallback` is the one thinking line the chat showed before; it is used whenever no step is in hand.
 */
export function ChatWorkingCard({ steps, fallback }: { steps: WorkingStep[]; fallback: string }) {
  const { t, shown } = useShownWorkingSteps(steps);
  const done = shown.filter((s) => s.state === 'done');
  const current = shown.find((s) => s.state === 'start');
  return (
    <div className="rounded-2xl border border-border bg-background px-4 py-3" role="status" aria-live="polite">
      {done.length > 0 && (
        <ul className="mb-2.5 flex flex-col gap-2">
          {done.map((s) => (
            <DoneRow key={s.key} label={t(`chat.working.done.${s.key}`)} detail={s.detail} />
          ))}
        </ul>
      )}
      <div className="flex items-center gap-3">
        <span className="lf-think" aria-hidden><span className="lf-spark" /></span>
        <p className="lf-lab min-w-0 flex-1 font-medium text-foreground">
          {current ? t(`chat.working.doing.${current.key}`) : fallback}
        </p>
      </div>
    </div>
  );
}

/** Opened from the answer's button row: what the answer was based on. */
export function ChatWorkingList({ steps }: { steps: WorkingStep[] }) {
  const { t, shown } = useShownWorkingSteps(steps);
  if (shown.length === 0) return null;
  return (
    <div className="mt-2 rounded-2xl border border-border bg-background px-4 py-3">
      <p className="mb-2 text-xs font-semibold text-muted-foreground">{t('chat.working.title')}</p>
      <ul className="flex flex-col gap-2">
        {shown.map((s) => (
          <DoneRow key={s.key} label={t(`chat.working.done.${s.key}`)} detail={s.detail} />
        ))}
      </ul>
    </div>
  );
}
