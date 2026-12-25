import { Skeleton } from '@/components/ui/skeleton';

/** Same shape as the page it stands for: top row, year circle, today's job, three tiles, diary. */
export const LandDetailsSkeleton = () => (
  <div className="min-h-full bg-background" aria-hidden>
    <div className="lf-pagebar flex items-center gap-2" style={{ padding: '10px var(--lf-gut)' }}>
      <Skeleton className="lf-round shrink-0" />
      <Skeleton className="me-2 h-12 min-w-0 flex-1 rounded-full" />
    </div>
    <div className="flex flex-col gap-3" style={{ padding: '0 var(--lf-gut) 16px' }}>
      <div className="mx-auto grid w-full place-items-center" style={{ maxWidth: 420, aspectRatio: '360 / 316' }}>
        <div className="aspect-square w-[70%] rounded-full border-[26px] border-muted" />
      </div>
      <Skeleton className="h-36 w-full rounded-[var(--lf-r)]" />
      <div className="grid grid-cols-3 gap-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-32 rounded-[var(--lf-r)]" />)}</div>
      {[1, 2, 3].map((i) => <div key={i} className="flex items-center gap-3"><Skeleton className="h-11 w-11 shrink-0 rounded-full" /><Skeleton className="h-9 flex-1 rounded-xl" /></div>)}
    </div>
  </div>
);
