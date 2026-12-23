import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { useShownWorkingSteps, type WorkingStep } from '@/hooks/useChatWorkingSteps';

/** Time each finished step stays as the line in hand before it becomes a tick. */
const REVEAL_MS = 700;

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
  const allDone = shown.filter((s) => s.state === 'done');
  const current = shown.find((s) => s.state === 'start');
  // The first steps reach the app in one burst. They are shown one after another so the farmer
  // can read each line; nothing is shown that the server did not report.
  const [revealed, setRevealed] = useState(0);
  useEffect(() => {
    if (revealed >= allDone.length) return;
    const timer = setTimeout(() => setRevealed((n) => n + 1), revealed === 0 ? 0 : REVEAL_MS);
    return () => clearTimeout(timer);
  }, [revealed, allDone.length]);
  const done = allDone.slice(0, revealed);
  const catchingUp = revealed < allDone.length;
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
          {catchingUp
            ? t(`chat.working.doing.${allDone[revealed].key}`)
            : current ? t(`chat.working.doing.${current.key}`) : fallback}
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
