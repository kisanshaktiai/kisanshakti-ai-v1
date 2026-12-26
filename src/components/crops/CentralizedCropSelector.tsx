import React, { useState, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { ChevronLeft, Check, Search, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { CropImage } from '@/components/crops/CropImage';
import { useTranslation } from 'react-i18next';

interface CropGroup {
  id: string;
  group_name: string;
  group_name_hi?: string;
  group_name_mr?: string;
  group_icon: string;
  display_order: number;
}

interface Crop {
  id: string;
  label: string;
  label_hi?: string;
  label_mr?: string;
  icon?: string;
  season?: string;
  crop_group_id: string;
  display_order?: number;
}

interface CentralizedCropSelectorProps {
  selectedCropId?: string;
  onSelect: (cropId: string, cropName: string, localizedName: string, englishName: string) => void;
  className?: string;
  showSearch?: boolean;
  showHeader?: boolean;
  variant?: 'default' | 'compact' | 'modal';
  /** Crops a schedule can be made for. The others stay in the list, marked "soon", and cannot be opened. Left out or null: nothing is marked. */
  readyIds?: Set<string> | null;
}

const TILE = 'relative flex flex-col overflow-hidden rounded-[var(--lf-r)] border bg-card text-center transition-transform duration-150 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100';

export function CentralizedCropSelector({
  selectedCropId,
  onSelect,
  className,
  showSearch = true,
  variant = 'default',
  readyIds = null
}: CentralizedCropSelectorProps) {
  const { t, i18n } = useTranslation();
  const [groups, setGroups] = useState<CropGroup[]>([]);
  const [crops, setCrops] = useState<Crop[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<CropGroup | null>(null);
  const [selectedCrop, setSelectedCrop] = useState<Crop | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const displayCropName = (crop: Crop) => {
    if (i18n.language === 'hi' && crop.label_hi) return crop.label_hi;
    if (i18n.language === 'mr' && crop.label_mr) return crop.label_mr;
    return crop.label;
  };

  const displayGroupName = (group: CropGroup) => {
    if (i18n.language === 'hi' && group.group_name_hi) return group.group_name_hi;
    if (i18n.language === 'mr' && group.group_name_mr) return group.group_name_mr;
    return group.group_name;
  };

  useEffect(() => {
    loadCatalogue();
  }, []);

  useEffect(() => {
    if (selectedCropId) {
      loadSelectedCrop(selectedCropId);
    }
  }, [selectedCropId]);

  // Groups and every active crop are read once, so a group opens and search answers without waiting.
  const loadCatalogue = async () => {
    setLoading(true);
    setError(null);

    try {
      const [groupsRes, cropsRes] = await Promise.all([
        supabase
          .from('crop_groups')
          .select('id, group_name, group_name_hi, group_name_mr, group_icon, display_order, is_active')
          .eq('is_active', true)
          .order('display_order'),
        supabase
          .from('crops')
          .select('id, label, label_hi, label_mr, icon, season, crop_group_id, is_active, display_order')
          .eq('is_active', true)
          .order('display_order'),
      ]);

      if (groupsRes.error) throw groupsRes.error;
      if (cropsRes.error) throw cropsRes.error;

      setGroups(groupsRes.data || []);
      setCrops(cropsRes.data || []);
    } catch (err) {
      console.error('Error loading crop catalogue:', err);
      setError(t('schedule.crop_selector.failed_load_categories'));
    } finally {
      setLoading(false);
    }
  };

  const loadSelectedCrop = async (cropId: string) => {
    try {
      const { data, error: fetchError } = await supabase
        .from('crops')
        .select('id, label, label_hi, label_mr, icon, season, crop_group_id, is_active')
        .eq('id', cropId)
        .single();

      if (!fetchError && data) {
        setSelectedCrop(data);
      }
    } catch (err) {
      console.error('Error loading selected crop:', err);
    }
  };

  const handleCropSelect = (crop: Crop) => {
    setSelectedCrop(crop);
    const localizedName = displayCropName(crop);
    onSelect(crop.id, crop.label, localizedName, crop.label);
  };

  const handleBack = () => {
    setSelectedGroup(null);
    setSearchQuery('');
  };

  const cropsByGroup = useMemo(() => {
    const map = new Map<string, Crop[]>();
    for (const crop of crops) {
      const list = map.get(crop.crop_group_id);
      if (list) list.push(crop);
      else map.set(crop.crop_group_id, [crop]);
    }
    return map;
  }, [crops]);

  // A group with no active crop would open an empty page, so it is not offered.
  const visibleGroups = useMemo(
    () => groups.filter((group) => (cropsByGroup.get(group.id)?.length ?? 0) > 0),
    [groups, cropsByGroup]
  );

  const query = searchQuery.trim().toLowerCase();
  const isReady = (crop: Crop) => !readyIds || readyIds.has(crop.id);
  const foundCrops = useMemo(() => {
    if (query) {
      return crops.filter((crop) =>
        [crop.label, crop.label_hi, crop.label_mr].some((name) => name?.toLowerCase().includes(query))
      );
    }
    return selectedGroup ? cropsByGroup.get(selectedGroup.id) ?? [] : [];
  }, [query, crops, selectedGroup, cropsByGroup]);
  // crops that can be opened stand first; the order inside each part is the catalogue's own
  const shownCrops = useMemo(() => (readyIds ? [...foundCrops].sort((a, b) => Number(readyIds.has(b.id)) - Number(readyIds.has(a.id))) : foundCrops), [foundCrops, readyIds]);

  const showCrops = !!query || !!selectedGroup;

  const renderGroupPhoto = (group: CropGroup) => {
    const members = cropsByGroup.get(group.id) ?? [];
    const cells = members.length >= 4 ? members.slice(0, 4) : members.slice(0, 1);
    return (
      <span
        aria-hidden
        className={cn('grid aspect-square w-full gap-px bg-border', cells.length === 4 ? 'grid-cols-2' : 'grid-cols-1')}
      >
        {cells.map((crop) => (
          <CropImage
            key={crop.id}
            cropId={crop.id}
            cropName=""
            fallbackIcon={group.group_icon}
            thumbOnly
            className="h-full w-full rounded-none"
          />
        ))}
      </span>
    );
  };

  const renderGroups = () => (
    <div className="lf-grid3 !grid-cols-2">
      {visibleGroups.map((group) => {
        const count = cropsByGroup.get(group.id)?.length ?? 0;
        return (
          <button
            key={group.id}
            type="button"
            className={cn(TILE, 'border-border')}
            onClick={() => setSelectedGroup(group)}
          >
            {renderGroupPhoto(group)}
            <span className="flex min-h-[2.75rem] flex-1 flex-wrap items-center justify-center gap-x-1.5 px-1.5 py-1">
              <span className="lf-lab min-w-0 break-words text-foreground">{displayGroupName(group)}</span>
              <span className="lf-cap shrink-0 rounded-full bg-muted px-1.5 text-muted-foreground tabular-nums">{count}</span>
            </span>
          </button>
        );
      })}
    </div>
  );

  const renderCrops = () => (
    <div className="lf-grid3">
      {shownCrops.map((crop) => {
        const isSelected = selectedCrop?.id === crop.id || selectedCropId === crop.id;
        const name = displayCropName(crop);
        const ready = isReady(crop);

        return (
          <button
            key={crop.id}
            type="button"
            aria-pressed={isSelected}
            disabled={!ready}
            className={cn(TILE, isSelected ? 'border-primary bg-primary/10' : 'border-border', !ready && 'bg-muted/40 active:scale-100')}
            onClick={() => handleCropSelect(crop)}
          >
            <CropImage
              cropId={crop.id}
              cropName={name}
              fallbackIcon={crop.icon}
              className={cn('aspect-square w-full rounded-none text-3xl', !ready && 'opacity-50')}
            />
            <span className="flex min-h-[2.75rem] flex-1 flex-col items-center justify-center px-1.5 py-1">
              <span className={cn('lf-lab w-full break-words', isSelected ? 'text-primary' : 'text-foreground')}>
                {name}
              </span>
              {!ready ? (
                <span className="w-full text-[12px] font-semibold leading-snug text-muted-foreground">{t('schedule.planting.soon')}</span>
              ) : crop.label !== name && (
                <span className="lf-cap w-full truncate text-muted-foreground">{crop.label}</span>
              )}
            </span>
            {isSelected && (
              <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground">
                <Check className="h-4 w-4" aria-hidden />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  const containerClass = cn(
    'bg-background overflow-hidden flex flex-col',
    variant === 'compact' && 'h-full',
    variant === 'modal' && 'h-[calc(100vh-10rem)]',
    variant === 'default' && 'h-full',
    className
  );

  if (error) {
    return (
      <div className="p-8 text-center">
        <p className="lf-lab mb-4 text-destructive">{error}</p>
        <Button onClick={loadCatalogue} variant="outline">
          {t('schedule.crop_selector.retry')}
        </Button>
      </div>
    );
  }

  return (
    <div className={containerClass}>
      <div className="flex shrink-0 items-center gap-2 px-[var(--lf-gut)] py-1.5">
        {selectedGroup && !query && (
          <button
            type="button"
            onClick={handleBack}
            aria-label={t('schedule.crop_selector.all_groups')}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-card text-foreground"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
        )}
        {showSearch && (
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              type="search"
              inputMode="search"
              enterKeyHint="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('schedule.crop_selector.search_placeholder')}
              aria-label={t('schedule.crop_selector.search_placeholder')}
              className="h-11 w-full rounded-full border border-border bg-card pl-11 pr-11 text-base text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={t('schedule.crop_selector.clear_search')}
                className="absolute right-0.5 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-muted-foreground"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-[var(--lf-gut)] pb-3 pt-1">
        {selectedGroup && !query && !loading && (
          <div className="flex items-center gap-2 pb-2">
            <span className="lf-head min-w-0 truncate text-foreground">{displayGroupName(selectedGroup)}</span>
            <span className="lf-cap shrink-0 rounded-full bg-muted px-2 text-muted-foreground tabular-nums">{shownCrops.length}</span>
          </div>
        )}
        {loading ? (
          <div className="lf-grid3" aria-busy="true">
            {Array.from({ length: 6 }).map((_, i) => (
              <span key={i} className="block rounded-[var(--lf-r)] border border-border bg-muted">
                <span className="block aspect-square w-full" />
                <span className="block h-[2.75rem]" />
              </span>
            ))}
          </div>
        ) : showCrops ? (
          shownCrops.length > 0 ? (
            renderCrops()
          ) : (
            <p className="lf-lab px-4 py-10 text-center text-muted-foreground">
              {t('schedule.crop_selector.no_results')}
            </p>
          )
        ) : (
          renderGroups()
        )}
      </div>
    </div>
  );
}
