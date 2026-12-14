import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import '@/living/living.css';

interface InnerPageHeaderProps {
  title: string;
  subtitle?: string;
  onBack: () => void;
  /** Optional control at the right edge (for example a Save button). */
  action?: ReactNode;
}

/**
 * Back button + title for the pages opened from Profile. Pass it to
 * PageShell's `stickyHeader`, so it sits flush under the app header instead
 * of covering it.
 */
export function InnerPageHeader({ title, subtitle, onBack, action }: InnerPageHeaderProps) {
  const { t } = useTranslation();
  return (
    <div className="lf-pagebar mx-auto flex w-full max-w-2xl items-center gap-3 px-4 py-2.5">
      <button
        type="button"
        onClick={onBack}
        aria-label={t('common.back')}
        className="lf-round shrink-0 border border-border bg-card text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
      </button>
      <div className="min-w-0 flex-1">
        <h1 className="lf-head truncate text-foreground" style={{ lineHeight: 1.25 }}>{title}</h1>
        {subtitle && <p className="truncate lf-cap text-muted-foreground" style={{ lineHeight: 1.35 }}>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
