import { Check, Star } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';

interface LanguageCardProps {
  code: string;
  nativeName: string;
  englishName: string;
  isSelected: boolean;
  isRecommended: boolean;
  index: number;
  onSelect: (code: string) => void;
}

export function LanguageCard({
  code,
  nativeName,
  englishName,
  isSelected,
  isRecommended,
  onSelect
}: LanguageCardProps) {
  const { t } = useTranslation();
  return (
    <Label
      htmlFor={`lang-${code}`}
      onClick={(e) => {
        e.preventDefault();
        onSelect(code);
      }}
      className={`
        flex min-h-[72px] items-center gap-3 w-full p-4 rounded-2xl border-2 cursor-pointer transition-colors
        ${isSelected
          ? 'border-primary bg-primary/10'
          : 'border-border bg-background hover:border-primary/40'
        }
      `}
    >
      <RadioGroupItem
        value={code}
        id={`lang-${code}`}
        className="sr-only"
        aria-label={`${nativeName} - ${englishName}`}
        onClick={(e) => {
          e.preventDefault();
          onSelect(code);
        }}
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={`text-xl font-bold leading-snug ${isSelected ? 'text-primary' : 'text-foreground'}`}>
          {nativeName}
        </span>
        <span className="text-sm text-muted-foreground">
          {englishName}
        </span>
        {isRecommended && (
          <span className="mt-1 inline-flex items-center gap-1 self-start rounded-full bg-primary/10 px-2.5 py-0.5 text-sm font-semibold text-primary">
            <Star className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            {t('languageSelect.recommended')}
          </span>
        )}
      </span>
      <span
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 ${
          isSelected ? 'border-primary bg-primary text-primary-foreground' : 'border-border'
        }`}
        aria-hidden="true"
      >
        {isSelected && <Check className="w-4 h-4" />}
      </span>
    </Label>
  );
}
