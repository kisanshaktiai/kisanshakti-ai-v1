import { cn } from '@/lib/utils';
import { ownName } from './communityLook';

interface Props {
  /** The language the farmer wrote in. */
  from: string;
  /** The reader's language. */
  to: string;
  showing: 'from' | 'to';
  onShow: (side: 'from' | 'to') => void;
  busy?: boolean;
  label: string;
}

/**
 * Two languages side by side, each named in its own script: what the farmer wrote, and what the reader reads.
 * One tap moves between them, so nobody has to understand the words "translate" or "original".
 */
export function LanguageSwitch({ from, to, showing, onShow, busy, label }: Props) {
  const side = (which: 'from' | 'to', code: string) => (
    <button
      type="button"
      aria-pressed={showing === which}
      onClick={() => onShow(which)}
      lang={code}
      className={cn(
        'lf-cap min-h-9 rounded-full px-3 font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        showing === which ? 'bg-card text-foreground ring-1 ring-border' : 'text-muted-foreground',
        which === 'to' && busy && 'animate-pulse motion-reduce:animate-none',
      )}
    >
      {ownName(code)}
    </button>
  );
  return (
    <span role="group" aria-label={label} aria-busy={busy} className="inline-flex items-center rounded-full bg-muted p-0.5">
      {side('from', from)}
      {side('to', to)}
    </span>
  );
}
