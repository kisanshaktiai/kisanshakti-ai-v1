import { ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Pencil, Sparkles, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ReviewCardState = 'ai' | 'confirmed' | 'empty' | 'manual';

interface Props {
  icon: ReactNode;
  title: string;
  /** One-line summary shown when collapsed / when filled */
  summary?: string | null;
  /** Detailed content (the form fields). When `collapsible`, hidden until expanded. */
  children?: ReactNode;
  state: ReviewCardState;
  onConfirm?: () => void;
  onEdit?: () => void;
  /** Start collapsed; tap title to expand. Useful for optional sections. */
  collapsible?: boolean;
  defaultOpen?: boolean;
  required?: boolean;
  /** When state is 'ai', also render children below the Yes/Change row so
   * fields are reachable without first tapping "Change". Used by Location. */
  alwaysShowChildrenWhenAi?: boolean;
  /** Shown under the header while the card is closed (for example the filled values, each labelled). */
  detail?: ReactNode;
}

const STATE_STYLES: Record<ReviewCardState, string> = {
  ai:        'border-primary/30 bg-primary/5',
  confirmed: 'border-success/40 bg-success/5',
  empty:     'border-dashed border-border bg-card',
  manual:    'border-border bg-card',
};

export function ReviewCard({
  icon, title, summary, children, state,
  onConfirm, onEdit, collapsible, defaultOpen, required,
  alwaysShowChildrenWhenAi, detail,
}: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(defaultOpen ?? !collapsible);

  return (
    <section
      className={cn(
        'rounded-[22px] border p-3.5 transition-colors',
        STATE_STYLES[state],
      )}
    >
      {/* Header row */}
      <button
        type="button"
        onClick={() => collapsible && setOpen(o => !o)}
        className={cn(
          'w-full flex items-center gap-3 text-left',
          collapsible && 'cursor-pointer',
        )}
        aria-expanded={open}
      >
        <div className="shrink-0 h-11 w-11 rounded-[14px] border border-border/70 bg-card flex items-center justify-center">
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h3 className="lf-lab truncate text-foreground">{title}</h3>
            {required && <span className="text-destructive text-sm leading-none">*</span>}
            {state === 'confirmed' && (
              <span className="inline-flex items-center gap-0.5 lf-fs-cap font-medium text-success dark:text-success bg-success-soft dark:bg-success/40 rounded-full px-1.5 py-0.5">
                <Check className="h-2.5 w-2.5" />
                {t('lands.smartConfirm.confirmed', { defaultValue: 'Confirmed' })}
              </span>
            )}
            {state === 'ai' && (
              <span className="inline-flex items-center gap-1 lf-fs-cap font-bold text-primary bg-primary/10 rounded-full px-2 py-0.5">
                <Sparkles className="h-3 w-3" aria-hidden />
                AI
              </span>
            )}
          </div>
          {summary && !(detail && !open) && (
            <p className={cn(
              'lf-cap mt-0.5 truncate',
              state === 'empty' ? 'text-muted-foreground italic' : 'text-muted-foreground',
            )}>
              {summary}
            </p>
          )}
        </div>
        {collapsible ? (
          <ChevronDown
            className={cn(
              'h-5 w-5 text-muted-foreground transition-transform shrink-0',
              open && 'rotate-180',
            )}
          />
        ) : null}
      </button>

      {detail && !open && <div className="mt-3">{detail}</div>}

      {/* AI confirm-by-tap row */}
      {state === 'ai' && !open && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="lf-cap text-muted-foreground flex-1 min-w-0">
            {t('lands.smartConfirm.aiPrompt', { defaultValue: 'AI guessed this. Looks right?' })}
          </p>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onConfirm?.(); }}
            className="h-11 px-4 rounded-full bg-primary text-primary-foreground lf-cap font-bold inline-flex items-center gap-1.5 active:scale-95"
          >
            <Check className="h-3.5 w-3.5" />
            {t('common.yes', { defaultValue: 'Yes' })}
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onEdit ? onEdit() : setOpen(true); }}
            className="h-11 px-4 rounded-full bg-card border border-border lf-cap font-semibold inline-flex items-center gap-1.5 active:scale-95"
          >
            <Pencil className="h-3.5 w-3.5" />
            {t('common.change', { defaultValue: 'Change' })}
          </button>
        </div>
      )}

      {/* Edit affordance for confirmed/manual */}
      {(state === 'confirmed' || state === 'manual') && !open && collapsible !== false && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onEdit ? onEdit() : setOpen(true); }}
          className="mt-1 inline-flex min-h-10 items-center gap-1.5 lf-fs-cap text-primary font-medium"
        >
          <Pencil className="h-3 w-3" />
          {t('common.edit', { defaultValue: 'Edit' })}
        </button>
      )}

      {/* Body */}
      {(open || (state === 'ai' && alwaysShowChildrenWhenAi)) && children && (
        <div className="mt-4 space-y-3">
          {children}
        </div>
      )}
    </section>
  );
}
