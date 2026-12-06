import { useTranslation } from 'react-i18next';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { CropGroup } from '@/hooks/useMarketPriceIntelligence';

interface CropGroupButtonsProps {
  groups: CropGroup[];
  selectedGroup: string | null;
  onSelectGroup: (group: string) => void;
  isLoading?: boolean;
  /** 'pills' lays every group out as a tappable chip (used inside the filter sheet); default is the drop-down. */
  variant?: 'select' | 'pills';
}

export function CropGroupButtons({ groups, selectedGroup, onSelectGroup, isLoading, variant = 'select' }: CropGroupButtonsProps) {
  const { t, i18n } = useTranslation();
  const label = (group: CropGroup) => i18n.language.startsWith('mr') ? group.name : i18n.language.startsWith('hi') ? group.hi : group.en;
  if (variant === 'pills') {
    const pill = (on: boolean) => `min-h-11 rounded-full border px-3.5 py-2 lf-cap font-semibold text-foreground ${on ? 'border-primary bg-primary/10 ring-1 ring-inset ring-primary' : 'border-border bg-card'}`;
    return (
      <div className="flex flex-wrap gap-2" role="group" aria-label={t('market.intelligence.cropType')}>
        <button type="button" disabled={isLoading} aria-pressed={!selectedGroup} onClick={() => onSelectGroup('all')} className={pill(!selectedGroup)}>{t('market.intelligence.allCategories')}</button>
        {groups.map(group => (
          <button type="button" key={group.name} disabled={isLoading} aria-pressed={selectedGroup === group.name} onClick={() => onSelectGroup(group.name)} className={pill(selectedGroup === group.name)}>
            {label(group)} · {group.count}
          </button>
        ))}
      </div>
    );
  }
  return (
    <Select value={selectedGroup || 'all'} onValueChange={onSelectGroup} disabled={isLoading}>
      <SelectTrigger className="h-11 min-w-0 rounded-full border-border bg-card text-sm" aria-label={t('market.intelligence.cropType')}>
        <SelectValue placeholder={t('market.intelligence.cropType')} />
      </SelectTrigger>
      <SelectContent className="max-h-80">
        <SelectItem className="min-h-11 focus:bg-muted focus:text-foreground" value="all">{t('market.intelligence.allCategories')}</SelectItem>
        {groups.map(group => <SelectItem className="min-h-11 focus:bg-muted focus:text-foreground" key={group.name} value={group.name}>
          {group.icon} {label(group)} · {group.count}
        </SelectItem>)}
      </SelectContent>
    </Select>
  );
}
