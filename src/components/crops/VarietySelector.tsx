import { useMemo, useState } from 'react';
import { Loader2, Search, Sparkles, X, Plus, Check, ChevronRight, Clock, TrendingUp, MapPin, SlidersHorizontal, ShieldCheck } from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { useYieldUnits } from '@/hooks/useYieldUnits';
import { yieldFigure } from '@/lib/yieldUnit';
import { useCropVarieties, useVarietyResistanceSummary, type CropVariety } from '@/hooks/useCropVarieties';
import VarietyDetailSheet from '@/components/crops/VarietyDetailSheet';
import VarietySubmitDialog from '@/components/crops/VarietySubmitDialog';
import { useTranslation } from 'react-i18next';
import { cropRange, daysBar, yieldBar, quickPicks, numbersFirst } from '@/components/crops/varietyCompare';

export type VarietyOption = CropVariety;

interface VarietySelectorProps {
  cropId: string | null | undefined;
  value?: string | null;
  onChange: (variety: VarietyOption | null) => void;
  onManualSubmit?: (proposedName: string) => void;
  label?: string;
  cropName?: string;
  /** Land state from the selected land; DB state_suitability decides regional suggestions. */
  regionState?: string | null;
}

/**
 * Variety picker for the chosen crop.
 * - One row per variety: name, releasing institute, duration, yield potential, and whether it suits the land's state.
 * - Tap a row to open the detail sheet (variety_translations for the active language); the sheet's button selects it.
 * - All agronomic content comes from the database.
 */
export function VarietySelector({
  cropId,
  value,
  onChange,
  onManualSubmit,
  label,
  cropName,
  regionState,
}: VarietySelectorProps) {
  const { t, i18n } = useTranslation();
  const { varieties, loading } = useCropVarieties(cropId);
  const yieldUnit = useYieldUnits()(cropId);
  const [search, setSearch] = useState('');
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [showAllRegions, setShowAllRegions] = useState(false);
  const [sortBy, setSortBy] = useState<'suggested' | 'short' | 'yield'>('suggested');
  const [filterOpen, setFilterOpen] = useState(false);
  const [seasonFilter, setSeasonFilter] = useState<string | null>(null);
  const [classFilter, setClassFilter] = useState<string | null>(null);
  const [strengthFilter, setStrengthFilter] = useState<Array<'disease' | 'pest' | 'abiotic'>>([]);
  const [recommendedOnly, setRecommendedOnly] = useState(false);
  const varietyIds = useMemo(() => varieties.map((v) => v.id), [varieties]);
  const resistance = useVarietyResistanceSummary(varietyIds);

  const lang = (i18n.language || 'en').split('-')[0];

  const selected = useMemo(
    () => varieties.find((v) => v.id === value) ?? null,
    [varieties, value]
  );

  const normalizedState = String(regionState || '').trim().toLocaleLowerCase();
  const regional = useMemo(() => normalizedState
    ? varieties.filter((v) => Array.isArray(v.state_suitability) && v.state_suitability.some((s) => String(s).trim().toLocaleLowerCase() === normalizedState))
    : [], [varieties, normalizedState]);

  const baseVarieties = (!showAllRegions && regional.length > 0) ? regional : varieties;
  const filtered = useMemo(() => {
    if (!search.trim()) return baseVarieties;
    const q = search.toLowerCase();
    return baseVarieties.filter((v) =>
      [v.name, v.variety_code, v.brand, v.label_hi, v.label_mr, v.released_by]
        .filter(Boolean)
        .some((s) => String(s).toLowerCase().includes(q))
    );
  }, [baseVarieties, search]);

  // A filter is offered only when this crop's own list has that value, so no choice leads to an empty list by design.
  const seasonOptions = useMemo(() => Array.from(new Set(varieties.map((v) => v.season).filter(Boolean) as string[])), [varieties]);
  const classOptions = useMemo(() => Array.from(new Set(varieties.map((v) => v.variety_class).filter(Boolean) as string[])), [varieties]);
  const strengthOptions = useMemo(() => (['disease', 'pest', 'abiotic'] as const).filter((kind) =>
    varieties.some((v) => (resistance.get(v.id)?.[kind] ?? 0) > 0)), [varieties, resistance]);
  const hasRecommended = useMemo(() => varieties.some((v) => v.is_featured), [varieties]);

  const refined = useMemo(() => filtered.filter((v) =>
    (!seasonFilter || v.season === seasonFilter) &&
    (!classFilter || v.variety_class === classFilter) &&
    (!recommendedOnly || !!v.is_featured) &&
    strengthFilter.every((kind) => (resistance.get(v.id)?.[kind] ?? 0) > 0)
  ), [filtered, seasonFilter, classFilter, recommendedOnly, strengthFilter, resistance]);

  const activeFilters = (seasonFilter ? 1 : 0) + (classFilter ? 1 : 0) + (recommendedOnly ? 1 : 0) + strengthFilter.length + (sortBy !== 'suggested' ? 1 : 0);
  const resetFilters = () => { setSeasonFilter(null); setClassFilter(null); setStrengthFilter([]); setRecommendedOnly(false); setSortBy('suggested'); };

  const previewVariety = useMemo(
    () => varieties.find((v) => v.id === previewId) ?? null,
    [varieties, previewId]
  );

  const resolvedLabel = label ?? t('schedule.variety.label', 'Seed variety');

  // Every catalogue name starts with the crop's own name; the crop is already on screen, so that part is dropped.
  const sharedLead = useMemo(() => {
    if (varieties.length < 2) return 0;
    const split = varieties.map((v) => v.name.trim().split(/\s+/));
    let n = 0;
    while (split.every((w) => w.length > n + 1 && w[n].toLowerCase() === split[0][n].toLowerCase())) n++;
    return n;
  }, [varieties]);

  if (!cropId) {
    return (
      <div className="lf-cap text-muted-foreground">
        {t('schedule.variety.choose_crop_first', 'Select a crop first to see its varieties.')}
      </div>
    );
  }

  const shortEnglish = (v: CropVariety) => v.name.trim().split(/\s+/).slice(sharedLead).join(' ');

  const chipName = (v: CropVariety) => {
    const english = shortEnglish(v);
    const local = lang === 'hi' ? v.label_hi : lang === 'mr' ? v.label_mr : null;
    if (!local) return english;
    // A local label that only puts the crop's local name before the same English name is shortened the same way.
    return sharedLead > 0 && local.trim().endsWith(english) ? english : local.trim();
  };

  const yieldText = (quintals: number) =>
    t(yieldUnit === 'tonne' ? 'schedule.variety.yield_value_tonne' : 'schedule.variety.yield_value', { value: yieldFigure(quintals, yieldUnit) });
  const durationText = (v: CropVariety) => {
    const min = v.maturity_days_min, max = v.maturity_days_max;
    if (!min && !max) return null;
    const value = min && max && min !== max ? `${min}–${max}` : String(min ?? max);
    return t('schedule.variety.duration_value', { value });
  };

  const suitsRegion = (v: CropVariety) => regional.some((r) => r.id === v.id);

  const sorted = sortBy === 'suggested' ? refined : [...refined].sort((a, b) => {
    if (sortBy === 'short') {
      return (a.maturity_days_min ?? a.maturity_days_max ?? Infinity) - (b.maturity_days_min ?? b.maturity_days_max ?? Infinity);
    }
    return (b.yield_potential_qtl_per_acre ?? -1) - (a.yield_potential_qtl_per_acre ?? -1);
  });

  // Bars compare a variety with the others of this same crop; the range comes from the crop's whole list,
  // so a bar does not change when the farmer searches or filters.
  const range = cropRange(varieties);
  const picks = quickPicks(baseVarieties);
  // In the suggested order, varieties that have a duration or a yield come first; the rest follow under their own heading.
  const groups = sortBy === 'suggested' ? numbersFirst(sorted) : { withNumbers: sorted, without: [] as CropVariety[] };

  const pill = (active: boolean) => cn(
    'lf-pill shrink-0 border',
    active ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground'
  );

  return (
    <div className="space-y-2" role="group" aria-label={resolvedLabel}>
      {/* One row: search and the filter button. The step header above already names the crop. */}
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            type="search"
            enterKeyHint="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('schedule.variety.search_placeholder', 'Search by name, code or brand…')}
            aria-label={t('schedule.variety.search_placeholder', 'Search by name, code or brand…')}
            className="h-11 w-full rounded-full border border-border bg-card pl-11 pr-11 text-base text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {search && (
            <button type="button" onClick={() => setSearch('')} aria-label={t('schedule.variety.clear_search')}
              className="absolute right-0.5 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-muted-foreground">
              <X className="h-5 w-5" aria-hidden />
            </button>
          )}
        </div>
        {varieties.length > 1 && (
          <button type="button" aria-label={t('schedule.variety.filters')} onClick={() => setFilterOpen(true)}
            className={cn('relative grid h-11 w-11 shrink-0 place-items-center rounded-full border bg-card', activeFilters > 0 ? 'border-primary text-primary' : 'border-border text-foreground')}>
            <SlidersHorizontal className="h-5 w-5" aria-hidden />
            {activeFilters > 0 && (
              <span className="lf-cap absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 font-semibold text-primary-foreground tabular-nums">{activeFilters}</span>
            )}
          </button>
        )}
      </div>

      {/* Region comes only from master_products.state_suitability. */}
      {(regional.length > 0 || selected) && (
        <div className="flex flex-wrap items-center gap-2">
          {regional.length > 0 && (
            <>
              <button type="button" aria-pressed={!showAllRegions} className={pill(!showAllRegions)} onClick={() => setShowAllRegions(false)}>
                <MapPin className="h-4 w-4" aria-hidden />
                {t('schedule.variety.my_area')}
                <span className="tabular-nums opacity-80">{regional.length}</span>
              </button>
              <button type="button" aria-pressed={showAllRegions} className={pill(showAllRegions)} onClick={() => setShowAllRegions(true)}>
                {t('schedule.variety.all_varieties')}
                <span className="tabular-nums opacity-80">{varieties.length}</span>
              </button>
            </>
          )}
          {selected && (
            <button type="button" className={cn(pill(false), 'ml-auto')} onClick={() => onChange(null)}>
              <X className="h-4 w-4" aria-hidden /> {t('common.clear', 'Clear')}
            </button>
          )}
        </div>
      )}

      {/* One variety per row: name, who released it, then the facts a farmer compares. */}
      {loading ? (
        <div className="flex items-center justify-center py-6 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : sorted.length === 0 ? (
        <p className="lf-cap py-4 text-center text-muted-foreground">
          {varieties.length === 0
            ? t('schedule.variety.none_for_crop', 'No varieties catalogued yet — add yours')
            : filtered.length > 0
              ? t('schedule.variety.no_filter_match')
              : t('schedule.variety.no_match', 'No varieties match your search.')}
        </p>
      ) : (
        <div className="space-y-2">
          {/* Two shortcuts drawn from the list itself; each opens that variety's details. */}
          {!search.trim() && (picks.shortest || picks.highest) && (
            <div className="grid grid-cols-2 gap-2">
              {picks.shortest && (
                <button type="button" onClick={() => setPreviewId(picks.shortest!.id)}
                  className="rounded-[var(--lf-r)] border border-border bg-card px-3 py-2.5 text-left active:bg-muted">
                  <span className="lf-cap flex items-center gap-1 text-muted-foreground"><Clock className="h-4 w-4" aria-hidden />{t('schedule.variety.pick_shortest')}</span>
                  <span className="lf-lab block break-words text-foreground">{chipName(picks.shortest)}</span>
                  <span className="lf-cap block font-semibold text-primary">{durationText(picks.shortest)}</span>
                </button>
              )}
              {picks.highest && (
                <button type="button" onClick={() => setPreviewId(picks.highest!.id)}
                  className="rounded-[var(--lf-r)] border border-border bg-card px-3 py-2.5 text-left active:bg-muted">
                  <span className="lf-cap flex items-center gap-1 text-muted-foreground"><TrendingUp className="h-4 w-4" aria-hidden />{t('schedule.variety.pick_highest')}</span>
                  <span className="lf-lab block break-words text-foreground">{chipName(picks.highest)}</span>
                  <span className="lf-cap block font-semibold text-primary">{yieldText(picks.highest.yield_potential_qtl_per_acre!)}</span>
                </button>
              )}
            </div>
          )}
          {[...groups.withNumbers, ...groups.without].map((v, index) => {
            const isSelected = v.id === value;
            const localName = chipName(v);
            const english = shortEnglish(v);
            const duration = durationText(v);
            const dBar = daysBar(v, range);
            const yBar = yieldBar(v, range);
            const resists = ((resistance.get(v.id)?.disease ?? 0) + (resistance.get(v.id)?.pest ?? 0)) > 0;
            const classText = v.variety_class ? t(`schedule.variety.class_short_${v.variety_class}`, { defaultValue: v.variety_class }) : null;
            const firstWithout = groups.without.length > 0 && groups.withNumbers.length > 0 && index === groups.withNumbers.length;
            return (
              <div key={v.id} className="space-y-2">
                {firstWithout && (
                  <p className="lf-cap border-t border-dashed border-border pt-2 font-semibold text-muted-foreground">
                    {t('schedule.variety.without_numbers')}
                  </p>
                )}
                <div className={cn('flex items-start gap-1 rounded-[var(--lf-r)] border', isSelected ? 'border-primary bg-primary/10' : 'border-border bg-card')}>
                  {/* The card body opens the details; the round mark on the right selects. */}
                  <button
                    type="button"
                    aria-label={`${localName} — ${t('schedule.variety.view_details')}`}
                    onClick={() => setPreviewId(v.id)}
                    className="min-w-0 flex-1 space-y-2 px-3.5 py-3 text-left"
                  >
                    <span className="block">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="lf-lab min-w-0 break-words text-foreground">{localName}</span>
                        {v.is_featured && (
                          <span className="lf-cap inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2 font-semibold text-primary">
                            <Sparkles className="h-3.5 w-3.5" aria-hidden />
                            {t('schedule.variety.featured', 'Recommended')}
                          </span>
                        )}
                      </span>
                      {(localName !== english || v.released_by || classText) && (
                        <span className="lf-cap block break-words text-muted-foreground">
                          {[localName !== english ? english : null, v.released_by, classText].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </span>
                    {(duration || v.yield_potential_qtl_per_acre != null) && (
                      <span className="block space-y-1.5">
                        {duration && (
                          <span className="grid grid-cols-[minmax(0,4rem)_minmax(2.5rem,1fr)_auto] items-center gap-2">
                            <span className="lf-cap text-muted-foreground">{t('schedule.variety.duration_label')}</span>
                            <span className="relative h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                              {dBar && <span className="absolute inset-y-0 rounded-full bg-muted-foreground" style={{ left: `${dBar.left}%`, width: `${dBar.width}%` }} />}
                            </span>
                            <span className="lf-cap font-semibold tabular-nums text-foreground">{duration}</span>
                          </span>
                        )}
                        {v.yield_potential_qtl_per_acre != null && (
                          <span className="grid grid-cols-[minmax(0,4rem)_minmax(2.5rem,1fr)_auto] items-center gap-2">
                            <span className="lf-cap text-muted-foreground">{t('schedule.variety.yield_label')}</span>
                            <span className="relative h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                              {yBar != null && <span className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${yBar}%` }} />}
                            </span>
                            <span className="lf-cap font-semibold tabular-nums text-foreground">{yieldText(v.yield_potential_qtl_per_acre)}</span>
                          </span>
                        )}
                      </span>
                    )}
                    {(suitsRegion(v) || resists || v.season) && (
                      <span className="flex flex-wrap gap-1.5">
                        {suitsRegion(v) && (
                          <span className="lf-cap inline-flex items-center gap-1 rounded-full bg-success/10 px-2.5 font-semibold text-success">
                            <MapPin className="h-3.5 w-3.5" aria-hidden />{t('schedule.variety.suits_my_area')}
                          </span>
                        )}
                        {resists && (
                          <span className="lf-cap inline-flex items-center gap-1 rounded-full bg-muted px-2.5 font-semibold text-foreground">
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                            {t((resistance.get(v.id)?.disease ?? 0) > 0 ? 'schedule.variety.resists_disease' : 'schedule.variety.resists_pest')}
                          </span>
                        )}
                        {v.season && (
                          <span className="lf-cap inline-flex items-center rounded-full bg-muted px-2.5 font-semibold text-foreground">
                            {t(`schedule.variety.season_${v.season}`, { defaultValue: v.season })}
                          </span>
                        )}
                      </span>
                    )}
                    <span className="lf-cap flex items-center gap-0.5 font-semibold text-primary">
                      {t('schedule.variety.view_details')}<ChevronRight className="h-4 w-4" aria-hidden />
                    </span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    aria-label={`${localName} — ${t(isSelected ? 'schedule.variety.selected' : 'schedule.variety.use_this')}`}
                    onClick={() => onChange(isSelected ? null : v)}
                    className="grid h-14 w-12 shrink-0 place-items-center"
                  >
                    <span className={cn('grid h-7 w-7 place-items-center rounded-full border-2', isSelected ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background')}>
                      {isSelected && <Check className="h-4 w-4" aria-hidden />}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add missing CTA */}
      <button
        type="button"
        className="lf-pill w-full justify-center border border-dashed border-primary/50 text-primary"
        onClick={() => setSubmitOpen(true)}
      >
        <Plus className="h-4 w-4" aria-hidden />
        {t('schedule.variety.add_missing', "My variety isn't listed — add it")}
      </button>

      {/* Filter and sort — one sheet, options drawn from this crop's own varieties */}
      <Sheet open={filterOpen} onOpenChange={setFilterOpen}>
        <SheetContent side="bottom" className="max-h-[88dvh] p-0 rounded-t-3xl bg-background flex flex-col">
          <div className="pt-2 pb-1 flex justify-center shrink-0"><div className="h-1.5 w-12 rounded-full bg-muted" /></div>
          <SheetHeader className="px-[var(--lf-gut)] pb-2 shrink-0 text-left">
            <SheetTitle className="lf-head text-foreground">{t('schedule.variety.filter_title')}</SheetTitle>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-[var(--lf-gut)] pb-3 space-y-4">
            <section className="space-y-2">
              <p className="lf-cap text-muted-foreground">{t('schedule.variety.sort_label')}</p>
              <div className="flex flex-wrap gap-2">
                {(['suggested', 'short', 'yield'] as const).map((key) => (
                  <button key={key} type="button" aria-pressed={sortBy === key} className={pill(sortBy === key)} onClick={() => setSortBy(key)}>
                    {key === 'short' && <Clock className="h-4 w-4" aria-hidden />}
                    {key === 'yield' && <TrendingUp className="h-4 w-4" aria-hidden />}
                    {t(`schedule.variety.sort_${key}`)}
                  </button>
                ))}
              </div>
            </section>
            {seasonOptions.length > 0 && (
              <section className="space-y-2">
                <p className="lf-cap text-muted-foreground">{t('schedule.variety.filter_season')}</p>
                <div className="flex flex-wrap gap-2">
                  {seasonOptions.map((season) => (
                    <button key={season} type="button" aria-pressed={seasonFilter === season} className={pill(seasonFilter === season)}
                      onClick={() => setSeasonFilter(seasonFilter === season ? null : season)}>
                      {t(`schedule.variety.season_${season}`, { defaultValue: season })}
                    </button>
                  ))}
                </div>
              </section>
            )}
            {classOptions.length > 0 && (
              <section className="space-y-2">
                <p className="lf-cap text-muted-foreground">{t('schedule.variety.filter_type')}</p>
                <div className="flex flex-wrap gap-2">
                  {classOptions.map((kind) => (
                    <button key={kind} type="button" aria-pressed={classFilter === kind} className={cn(pill(classFilter === kind), 'h-auto min-h-[40px] whitespace-normal text-left')}
                      onClick={() => setClassFilter(classFilter === kind ? null : kind)}>
                      {t(`schedule.variety.class_${kind}`, { defaultValue: kind })}
                    </button>
                  ))}
                </div>
              </section>
            )}
            {(strengthOptions.length > 0 || hasRecommended) && (
              <section className="space-y-2">
                <p className="lf-cap text-muted-foreground">{t('schedule.variety.filter_strength')}</p>
                <div className="flex flex-wrap gap-2">
                  {strengthOptions.map((kind) => {
                    const on = strengthFilter.includes(kind);
                    return (
                      <button key={kind} type="button" aria-pressed={on} className={cn(pill(on), 'h-auto min-h-[40px] whitespace-normal text-left')}
                        onClick={() => setStrengthFilter(on ? strengthFilter.filter((k) => k !== kind) : [...strengthFilter, kind])}>
                        <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden />
                        {t(kind === 'disease' ? 'schedule.variety.resists_disease' : kind === 'pest' ? 'schedule.variety.resists_pest' : 'schedule.variety.tolerates_stress')}
                      </button>
                    );
                  })}
                  {hasRecommended && (
                    <button type="button" aria-pressed={recommendedOnly} className={pill(recommendedOnly)} onClick={() => setRecommendedOnly(!recommendedOnly)}>
                      <Sparkles className="h-4 w-4" aria-hidden />
                      {t('schedule.variety.only_recommended')}
                    </button>
                  )}
                </div>
              </section>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2 border-t border-border px-[var(--lf-gut)] py-3" style={{ paddingBottom: 'calc(0.75rem + var(--safe-bottom))' }}>
            {activeFilters > 0 && (
              <button type="button" className="lf-pill h-14 shrink-0 border border-border bg-card px-4 text-foreground" onClick={resetFilters}>
                {t('schedule.variety.reset_filters')}
              </button>
            )}
            <button type="button" className="lf-pill h-14 flex-1 justify-center bg-primary text-base font-bold text-primary-foreground" onClick={() => setFilterOpen(false)}>
              {t('schedule.variety.show_results', { count: sorted.length })}
            </button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Detail Sheet */}
      <VarietyDetailSheet
        variety={previewVariety}
        open={!!previewVariety}
        onOpenChange={(o) => !o && setPreviewId(null)}
        selected={!!previewVariety && previewVariety.id === value}
        onSelect={(v) => onChange(v)}
        range={range}
        regionState={regionState}
        yieldUnit={yieldUnit}
      />

      <VarietySubmitDialog
        open={submitOpen}
        onOpenChange={setSubmitOpen}
        cropId={cropId}
        cropName={cropName}
        onSubmitted={(proposed) => {
          onChange(null);
          onManualSubmit?.(proposed);
        }}
      />
    </div>
  );
}

export default VarietySelector;