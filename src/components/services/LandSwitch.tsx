import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SwitchLand { id: string; name?: string | null; detail?: string }

/**
 * The land these screens talk about, and the way to another one: the phone's
 * own list, so many lands take no room on the page. With one land it is only
 * its name.
 */
export function LandSwitch({ lands, landId, onChoose, label, disabled, className }: {
  lands: SwitchLand[];
  landId: string;
  onChoose: (id: string) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const text = (l: SwitchLand) => [l.name || t('home.unnamed_land'), l.detail].filter(Boolean).join(' · ');
  if (lands.length <= 1) {
    return lands[0] ? <p className={cn('lf-lab text-foreground', className)}>{text(lands[0])}</p> : null;
  }
  return (
    <span className={cn('relative inline-flex min-w-0 max-w-full items-center', className)}>
      <select
        aria-label={label}
        value={landId}
        disabled={disabled}
        onChange={(e) => onChoose(e.target.value)}
        className="lf-lab min-h-[48px] min-w-0 max-w-full appearance-none truncate rounded-full border border-border bg-card py-2 pe-10 ps-4 text-foreground disabled:opacity-60"
      >
        {lands.map((l) => <option key={l.id} value={l.id}>{text(l)}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute end-3.5 h-5 w-5 text-primary" aria-hidden="true" />
    </span>
  );
}
