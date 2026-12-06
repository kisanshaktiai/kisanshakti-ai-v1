import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronsUpDown, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useCropNames } from '@/hooks/useCropNames';

interface CropChipsProps {
  crops: string[];
  selectedCrop: string | null;
  onSelectCrop: (crop: string) => void;
  isLoading?: boolean;
  maxDisplay?: number;
}

export function CropChips({ crops, selectedCrop, onSelectCrop, isLoading }: CropChipsProps) {
  const { t } = useTranslation();
  // the feed's crop name stays the value; the farmer sees and searches the name in the app language
  const nameOf = useCropNames();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const select = (crop: string) => { onSelectCrop(crop); setOpen(false); setQuery(''); };
  const choices = crops.filter(crop => `${crop} ${nameOf(crop)}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="surface" disabled={isLoading} className="h-11 w-full min-w-0 justify-between gap-1 rounded-full px-3 text-sm">
          <span className="truncate">{selectedCrop ? nameOf(selectedCrop) : t('market.intelligence.allItems', { count: crops.length })}</span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 max-w-[calc(100vw-2rem)] p-2" onOpenAutoFocus={event => event.preventDefault()}>
        <div className="relative mb-2">
          <Search className="absolute left-2 top-3 h-4 w-4 text-muted-foreground" />
          <Input aria-label={t('market.intelligence.search')} placeholder={t('market.intelligence.search')} value={query} onChange={event => setQuery(event.target.value)} className="h-11 pl-8 text-base" />
        </div>
        <div className="max-h-64 overflow-y-auto" role="listbox" aria-label={t('market.intelligence.items')}>
          <Button variant="quiet" className="h-auto min-h-11 w-full justify-between whitespace-normal text-left px-3" onClick={() => select('')}>
            {t('market.intelligence.allItems', { count: crops.length })}{!selectedCrop && <Check className="h-4 w-4" />}
          </Button>
          {choices.map(crop => <Button key={crop} variant="quiet" role="option" aria-selected={selectedCrop === crop} className="h-auto min-h-11 w-full justify-between whitespace-normal text-left px-3" onClick={() => select(crop)}>
            {nameOf(crop)}{selectedCrop === crop && <Check className="h-4 w-4 shrink-0" />}
          </Button>)}
          {!choices.length && <p className="p-3 text-sm text-muted-foreground">{t('market.intelligence.noPrices')}</p>}
        </div>
      </PopoverContent>
    </Popover>
  );
}
