/**
 * EntryFrame — the one frame for every screen a person sees before they are
 * inside the app: phone number, PIN, activation, role choice, install.
 *
 * Presentation only. It holds no state and calls no service; each page keeps
 * its own logic and passes its content in.
 *
 * Living Farm look: plain ground, a sky band behind the heading, outlined
 * shapes, no shadow, no blur, nothing that moves on its own. The band and the
 * foot pad themselves for the phone's notch and home bar.
 */
import type { ReactNode } from 'react';
import { ArrowLeft, type LucideIcon } from 'lucide-react';
import './living.css';

/** Shared control shapes for the entry screens, so every one of them matches. */
export const ENTRY_INPUT = 'h-14 text-lg rounded-2xl border-2 bg-background';
export const ENTRY_PRIMARY = 'w-full h-14 rounded-full text-lg font-semibold shadow-none';
export const ENTRY_QUIET = 'w-full h-12 rounded-full text-base font-semibold';
/** Four separate PIN boxes, large enough for a thumb on a small phone. */
export const ENTRY_PIN_GROUP = 'gap-3';
export const ENTRY_PIN_SLOT = 'h-14 w-14 rounded-2xl border-2 text-2xl first:rounded-2xl first:border-2 last:rounded-2xl';

interface EntryFrameProps {
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: LucideIcon;
  /** Shown as a round button at the top; `backLabel` is what a screen reader says. */
  onBack?: () => void;
  backLabel?: string;
  /** The tenant's mark, at the top start, on screens with no back button. */
  brand?: ReactNode;
  /** Sits at the top, opposite the back button (e.g. the workspace switch). */
  topEnd?: ReactNode;
  /** A short line under the subtitle, e.g. the phone number being used. */
  note?: ReactNode;
  children?: ReactNode;
  /** Stays at the bottom of the screen, above the home bar. */
  footer?: ReactNode;
  /** Tighter spacing for a short entry screen that must fit one phone viewport. */
  compact?: boolean;
}

export function EntryFrame({
  title, subtitle, icon: Icon, onBack, backLabel, brand, topEnd, note, children, footer, compact = false,
}: EntryFrameProps) {
  const showTopRow = !compact || onBack || brand || topEnd;

  return (
    <div className="min-h-mobile-screen flex flex-col bg-background text-foreground">
      <header
        className={`lf-sky-band px-[var(--lf-gut)] ${compact ? 'pb-3' : 'pb-6'}`}
        style={{ paddingTop: `calc(var(--safe-top) + ${compact ? '0.25rem' : '0.5rem'})` }}
      >
        <div className="mx-auto w-full max-w-md">
          {showTopRow && (
            <div className="flex min-h-[var(--lf-tap)] items-center justify-between gap-3">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  aria-label={backLabel}
                  className="lf-round -ms-2 bg-background text-foreground ring-1 ring-inset ring-border active:bg-muted"
                >
                  <ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
                </button>
              )}
              {!onBack && brand}
              {topEnd && <div className="ms-auto min-w-0">{topEnd}</div>}
            </div>
          )}
          {Icon && (
            <div className={`grid place-items-center bg-background text-primary ring-1 ring-inset ring-border ${compact ? 'h-11 w-11 rounded-xl' : 'mt-2 h-16 w-16 rounded-[32%]'}`}>
              <Icon className={compact ? 'h-6 w-6' : 'h-8 w-8'} aria-hidden="true" />
            </div>
          )}
          <h1 className={`${compact ? 'mt-2 text-xl' : 'mt-4 text-2xl'} font-bold leading-snug text-foreground`}>{title}</h1>
          {subtitle && <p className={`mt-1 ${compact ? 'text-sm leading-snug' : 'text-base leading-relaxed'} text-muted-foreground`}>{subtitle}</p>}
          {note && <div className={`${compact ? 'mt-1 text-xs' : 'mt-2 text-sm'} font-medium text-foreground`}>{note}</div>}
        </div>
      </header>

      <main className={`flex-1 px-[var(--lf-gut)] ${compact ? 'py-3' : 'pt-6 pb-6'}`}>
        <div className={`mx-auto w-full max-w-md ${compact ? 'space-y-3' : 'space-y-6'}`}>{children}</div>
      </main>

      {footer && (
        <footer
          className={`px-[var(--lf-gut)] ${compact ? 'pt-1' : 'pt-2'}`}
          style={{ paddingBottom: `calc(var(--safe-bottom) + ${compact ? '0.75rem' : '1rem'})` }}
        >
          <div className="mx-auto w-full max-w-md">{footer}</div>
        </footer>
      )}
    </div>
  );
}
