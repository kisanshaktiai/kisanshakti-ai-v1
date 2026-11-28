import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { ratingTagIcon } from '@/lib/providerIcons';
import type { RatingDirection, RatingTag } from '@/services/farmServicesService';
import { cn } from '@/lib/utils';

/** A picture word in the app language; the catalogue's English label is the fallback, as for the service catalogue. */
export function useRatingWordLabel(direction: RatingDirection) {
  const { t } = useTranslation();
  return (code: string, fallback?: string) =>
    t(`farmServices.ratingTag.${direction}.${code}`, { defaultValue: fallback ?? code });
}

/** The picture words to tap with the stars. Any number may be chosen, none is required. */
export function RatingWordPicker({
  direction, tags, chosen, onToggle, disabled, label,
}: {
  direction: RatingDirection;
  tags: RatingTag[];
  chosen: string[];
  onToggle: (code: string) => void;
  disabled?: boolean;
  label: string;
}) {
  const wordLabel = useRatingWordLabel(direction);
  if (tags.length === 0) return null;
  return (
    <div className="space-y-2">
      <p className="text-base font-bold text-foreground">{label}</p>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label={label}>
        {tags.map((tag) => {
          const on = chosen.includes(tag.code);
          const Icon = ratingTagIcon(tag.code);
          return (
            <button
              key={tag.code}
              type="button"
              aria-pressed={on}
              disabled={disabled}
              onClick={() => onToggle(tag.code)}
              className={cn(
                'flex min-h-[52px] items-center justify-center gap-2 rounded-full px-3 py-1 text-center text-sm leading-tight active:scale-[0.98]',
                on ? 'border-2 border-primary bg-primary/10 font-bold text-foreground' : 'border border-border bg-card font-semibold text-foreground',
              )}
            >
              <Icon className={cn('h-5 w-5 shrink-0', on ? 'text-primary' : 'text-muted-foreground')} aria-hidden="true" />
              <span className="min-w-0 break-words">{wordLabel(tag.code, tag.label_en)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The words that were given, as small pills under the stars. */
export function RatingWordList({ direction, codes }: { direction: RatingDirection; codes: string[] }) {
  const wordLabel = useRatingWordLabel(direction);
  if (codes.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {codes.map((code) => (
        <li key={code} className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-border px-3 text-sm font-semibold text-foreground">
          <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{wordLabel(code)}
        </li>
      ))}
    </ul>
  );
}
