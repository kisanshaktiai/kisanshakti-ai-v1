import type { ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** A quiet placeholder in the shape of the content. */
export function ListSkeleton({ small }: { small?: boolean }) {
  return (
    <div className="mx-auto max-w-2xl space-y-3" aria-hidden>
      {[0, 1, 2].map((i) => (
        <div key={i} className="rounded-[var(--lf-r)] border border-border bg-card p-4">
          <div className="flex items-center gap-3">
            <span className={small ? 'h-9 w-9 rounded-full bg-muted' : 'h-12 w-12 rounded-full bg-muted'} />
            <span className="flex-1 space-y-2"><span className="block h-3.5 w-2/5 rounded bg-muted" /><span className="block h-3 w-3/5 rounded bg-muted" /></span>
          </div>
          <span className="mt-4 block h-3.5 w-full rounded bg-muted" />
          <span className="mt-2 block h-3.5 w-4/5 rounded bg-muted" />
          {!small && <span className="mt-4 block h-12 w-full rounded-2xl bg-muted" />}
        </div>
      ))}
    </div>
  );
}

export function LoadProblem({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="px-6 py-12 text-center">
      <p className="lf-lab text-foreground">{t('social.hub.load_failed')}</p>
      <button type="button" onClick={onRetry} className="lf-pill mt-4 border border-border bg-card text-foreground"><RefreshCw className="h-4 w-4" aria-hidden />{t('common.tryAgain')}</button>
    </div>
  );
}

export function Nothing({ title, hint, children }: { title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="lf-head text-balance text-foreground">{title}</p>
      {hint && <p className="lf-read mt-1 text-balance text-muted-foreground">{hint}</p>}
      {children}
    </div>
  );
}
