import React from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { MapPin, Shield, Sparkles, BookOpen, Check, Info, Store } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { useThreatNames } from '@/lib/threatLocalName';
import {
  useVarietyResistance,
  useVarietyTranslation,
  useVarietyOfferings,
  type CropVariety,
  type VarietyOffering,
} from '@/hooks/useCropVarieties';
import { yieldFigure, type YieldUnit } from '@/lib/yieldUnit';
import { daysLow, daysHigh, standing, yieldConditions, resistanceGrade, type CropRange, type ResistanceGrade } from '@/components/crops/varietyCompare';

interface VarietyDetailSheetProps {
  variety: CropVariety | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selected?: boolean;
  onSelect?: (v: CropVariety) => void;
  /** Shortest–longest duration and lowest–highest yield of this crop's varieties, for "where it stands". */
  range?: CropRange;
  /** State of the farmer's land, to mark it in the list of suitable states. */
  regionState?: string | null;
  /** The unit farmers count this crop's harvest in. */
  yieldUnit?: YieldUnit;
}

const GRADE_STYLE: Record<ResistanceGrade, string> = {
  HR: 'bg-success/10 text-success',
  R: 'bg-success/10 text-success',
  MR: 'bg-warning/10 text-warning',
  MS: 'bg-destructive/10 text-destructive',
  S: 'bg-destructive/10 text-destructive',
};

const KNOWN_AVAILABILITY_STATUSES = ['available', 'limited', 'out_of_stock', 'seasonal', 'discontinued'];

const availabilityStyle = (status: string | null) => {
  switch ((status || '').toLowerCase()) {
    case 'available':
      return 'bg-success/10 text-success border-success/30';
    case 'limited':
    case 'seasonal':
      return 'bg-warning/10 text-warning border-warning/30';
    case 'out_of_stock':
    case 'discontinued':
      return 'bg-destructive/10 text-destructive border-destructive/30';
    default:
      return 'bg-muted text-muted-foreground border-border';
  }
};

const formatPrice = (o: VarietyOffering) => {
  if (o.price == null) return null;
  const currency = o.currency === 'INR' ? '₹' : (o.currency || '');
  const pack =
    o.pack_size != null ? ` / ${o.pack_size} ${o.pack_unit ?? ''}`.trimEnd() : '';
  return `${currency}${o.price}${pack}`;
};

/** One of the two large figures at the top; `note` says where the variety stands among this crop's varieties. */
const Figure: React.FC<{ label: string; value: string; unit: string; note?: string | null }> = ({ label, value, unit, note }) => (
  <div className="rounded-[var(--lf-r)] bg-background px-3 py-2.5 text-center">
    <p className="lf-cap text-muted-foreground">{label}</p>
    <p className="text-2xl font-bold leading-tight tabular-nums text-foreground">{value}</p>
    <p className="lf-cap text-muted-foreground">{[unit, note].filter(Boolean).join(' · ')}</p>
  </div>
);

export const VarietyDetailSheet: React.FC<VarietyDetailSheetProps> = ({
  variety,
  open,
  onOpenChange,
  selected,
  onSelect,
  range,
  regionState,
  yieldUnit = 'quintal',
}) => {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language || 'en').split('-')[0];
  const { rows: resistance, loading: resLoading } = useVarietyResistance(variety?.id);
  const { translation, loading: trLoading } = useVarietyTranslation(variety?.id, lang);
  const { offerings, loading: offLoading } = useVarietyOfferings(variety?.id);
  const { resolve: resolveThreat } = useThreatNames();
  const [descExpanded, setDescExpanded] = React.useState(false);

  if (!variety) return null;

  const localName = translation?.display_name
    || (lang === 'hi' ? variety.label_hi : lang === 'mr' ? variety.label_mr : null);

  const description =
    translation?.detailed_description?.trim()
    || translation?.short_description?.trim()
    || variety.description?.trim()
    || null;

  const states = Array.isArray(variety.state_suitability) ? variety.state_suitability : [];
  const synonyms = Array.isArray(translation?.local_synonyms) ? translation!.local_synonyms! : [];

  const dLo = daysLow(variety), dHi = daysHigh(variety);
  const daysValue = dLo == null ? null : dHi != null && dHi !== dLo ? `${dLo}–${dHi}` : String(dLo);
  const daysStanding = standing(dLo == null ? null : (dLo + (dHi ?? dLo)) / 2, range?.days ?? null);
  const yieldValue = variety.yield_potential_qtl_per_acre;
  const yieldUnitText = t(yieldUnit === 'tonne' ? 'schedule.variety.yield_unit_tonne' : 'schedule.variety.yield_unit');
  const conditions = yieldConditions(variety);
  const yieldStanding = standing(yieldValue, range?.yield ?? null);
  const ownState = String(regionState || '').trim().toLocaleLowerCase();
  const isOwnState = (s: string) => !!ownState && String(s).trim().toLocaleLowerCase() === ownState;
  const suitsOwnState = states.some(isOwnState);
  // Only rows with a real grade are shown; "unknown" says nothing a farmer can use.
  const graded = resistance
    .map((r) => ({ row: r, grade: resistanceGrade(r.level) }))
    .filter((x): x is { row: typeof resistance[number]; grade: ResistanceGrade } => x.grade != null);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="h-[92dvh] p-0 rounded-t-3xl bg-background flex flex-col"
      >
        {/* Drag handle */}
        <div className="pt-2 pb-1 flex justify-center shrink-0">
          <div className="h-1.5 w-12 rounded-full bg-muted" />
        </div>

        <SheetHeader className="px-4 pt-2 pb-3 shrink-0 text-left">
          <div className="min-w-0">
            {/* Farmer-first: local name is the primary heading when available */}
            <SheetTitle className="lf-head text-foreground">
              <span className="block truncate">{localName || variety.name}</span>
            </SheetTitle>
            {localName && (
              <p className="lf-cap text-muted-foreground mt-0.5 truncate">{variety.name}</p>
            )}
            <div className="flex items-center gap-1.5 flex-wrap mt-2">
              {variety.variety_code && (
                <Badge variant="outline" className="h-6 lf-cap px-1.5 border-primary/30 text-primary">
                  {variety.variety_code}
                </Badge>
              )}
              {variety.is_featured && (
                <span className="lf-cap inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 font-semibold text-primary">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden />
                  {t('schedule.variety.featured', 'Recommended')}
                </span>
              )}
            </div>
            {(variety.brand || variety.released_by) && (
              <p className="lf-cap text-muted-foreground mt-1.5 leading-snug">
                {variety.brand}
                {variety.brand && variety.released_by ? ' · ' : ''}
                {variety.released_by
                  ? `${t('schedule.variety.released_by', 'Released by')} ${variety.released_by}`
                  : ''}
              </p>
            )}
          </div>
        </SheetHeader>

        <ScrollArea className="flex-1 px-4 pb-28">
          <div className="space-y-4">
            {/* The two figures a farmer compares first. Shown only when the catalogue has them. */}
            <div className="rounded-[var(--lf-r)] bg-primary/10 p-2.5">
              {daysValue || yieldValue != null ? (
                <div className={cn('grid gap-2', daysValue && yieldValue != null ? 'grid-cols-2' : 'grid-cols-1')}>
                  {daysValue && (
                    <Figure
                      label={t('schedule.variety.duration_label')}
                      value={daysValue}
                      unit={t('schedule.variety.days', 'days')}
                      note={daysStanding ? t(`schedule.variety.stands_days_${daysStanding}`) : null}
                    />
                  )}
                  {yieldValue != null && (
                    <Figure
                      label={t('schedule.variety.yield', 'Yield potential')}
                      value={yieldFigure(yieldValue, yieldUnit)}
                      unit={yieldUnitText}
                      note={yieldStanding ? t(`schedule.variety.stands_yield_${yieldStanding}`) : null}
                    />
                  )}
                </div>
              ) : (
                <p className="lf-cap rounded-[var(--lf-r)] bg-background px-3 py-2.5 text-foreground">
                  {t('schedule.variety.numbers_not_available')}
                </p>
              )}
            </div>

            {/* The same variety gives a different yield in each planting season, or with and without irrigation. */}
            {conditions.length > 0 && (
              <ul className="divide-y divide-border rounded-[var(--lf-r)] border border-border bg-card px-3.5">
                {conditions.map((c) => (
                  <li key={c.when} className="flex items-baseline justify-between gap-2 py-2">
                    <span className="lf-cap min-w-0 break-words text-foreground">{t(`schedule.variety.when_${c.when}`, { defaultValue: c.when.replace(/_/g, ' ') })}</span>
                    <span className="lf-cap shrink-0 font-semibold tabular-nums text-foreground">
                      {c.low === c.high ? yieldFigure(c.high, yieldUnit) : `${yieldFigure(c.low, yieldUnit)}–${yieldFigure(c.high, yieldUnit)}`} {yieldUnitText}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {(variety.variety_class || variety.season || suitsOwnState) && (
              <div className="flex flex-wrap gap-1.5">
                {variety.variety_class && (
                  <span className="lf-cap rounded-full bg-muted px-2.5 py-0.5 font-semibold text-foreground">
                    {t(`schedule.variety.class_${variety.variety_class}`, { defaultValue: variety.variety_class })}
                  </span>
                )}
                {variety.season && (
                  <span className="lf-cap rounded-full bg-muted px-2.5 py-0.5 font-semibold text-foreground">
                    {t(`schedule.variety.season_${variety.season}`, { defaultValue: variety.season })}
                  </span>
                )}
                {suitsOwnState && (
                  <span className="lf-cap inline-flex items-center gap-1 rounded-full bg-success/10 px-2.5 py-0.5 font-semibold text-success">
                    <MapPin className="h-3.5 w-3.5" aria-hidden />{t('schedule.variety.suits_my_area')}
                  </span>
                )}
              </div>
            )}

            {/* Resistance — one line per threat, with its grade in words */}
            {(resLoading || graded.length > 0) && (
              <section className="rounded-[var(--lf-r)] bg-card border border-border p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 lf-lab text-foreground">
                  <Shield className="h-4 w-4 text-primary" />
                  {t('schedule.variety.resistance', 'Pest & disease resistance')}
                </div>
                {resLoading ? (
                  <p className="lf-cap text-muted-foreground">{t('schedule.variety.loading_resistance', 'Loading…')}</p>
                ) : (
                  <ul className="space-y-1.5">
                    {graded.map(({ row, grade }, i) => {
                      const nm = resolveThreat(row.pathogen.replace(/_/g, ' '));
                      return (
                        <li key={`${row.pathogen}-${i}`} className="flex items-center justify-between gap-2">
                          <span className={cn('lf-cap min-w-0 break-words text-foreground', nm.localized ? '' : 'capitalize')}>{nm.label}</span>
                          <span className={cn('lf-cap shrink-0 rounded-full px-2.5 py-0.5 font-semibold', GRADE_STYLE[grade])}>
                            {t(`schedule.variety.grade_${grade}`)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}

            {/* About / detailed description */}
            <section className="rounded-[var(--lf-r)] bg-card border border-border p-3.5 space-y-1.5">
              <div className="flex items-center gap-1.5 lf-lab text-foreground">
                <BookOpen className="h-4 w-4 text-primary" />
                {t('schedule.variety.about', 'About this variety')}
              </div>
              {trLoading ? (
                <p className="lf-cap text-muted-foreground">
                  {t('schedule.variety.loading_details', 'Loading…')}
                </p>
              ) : description ? (
                <div className="space-y-1">
                  <p
                    className={cn(
                      'lf-cap leading-relaxed text-foreground/90 whitespace-pre-wrap',
                      !descExpanded && 'line-clamp-6'
                    )}
                  >
                    {description}
                  </p>
                  {description.length > 260 && (
                    <button
                      type="button"
                      onClick={() => setDescExpanded((v) => !v)}
                      className="lf-cap font-medium text-primary"
                    >
                      {descExpanded
                        ? t('common.read_less', 'Show less')
                        : t('common.read_more', 'Read more')}
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex items-start gap-2 rounded-lg bg-muted/40 p-2">
                  <Info className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
                  <p className="lf-cap text-muted-foreground">
                    {t(
                      'schedule.variety.no_details',
                      "Currently information not available. We'll update soon."
                    )}
                  </p>
                </div>
              )}
              {synonyms.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {synonyms.map((s, i) => (
                    <Badge key={`${s}-${i}`} variant="outline" className="h-6 lf-cap px-1.5">
                      {s}
                    </Badge>
                  ))}
                </div>
              )}
            </section>

            {/* Suitable regions */}
            {states.length > 0 && (
              <section className="rounded-[var(--lf-r)] bg-card border border-border p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 lf-lab text-foreground">
                  <MapPin className="h-4 w-4 text-primary" />
                  {t('schedule.variety.suitable_states', 'Suitable for')}
                </div>
                <div className="flex flex-wrap gap-1">
                  {[...states].sort((a, b) => Number(isOwnState(b)) - Number(isOwnState(a))).map((s) => (
                    <Badge key={s} variant="outline" className={cn('h-6 lf-cap px-2', isOwnState(s) && 'border-success/40 bg-success/10 text-success')}>
                      {s}{isOwnState(s) ? ` ✓ ${t('schedule.variety.your_area')}` : ''}
                    </Badge>
                  ))}
                </div>
              </section>
            )}

            {/* Available from (sellers) — hidden entirely when no offerings */}
            {(offLoading || offerings.length > 0) && (
              <section className="rounded-[var(--lf-r)] bg-card border border-border p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 lf-lab text-foreground">
                  <Store className="h-4 w-4 text-primary" />
                  {t('schedule.variety.offerings.title')}
                </div>
                {offLoading ? (
                  <p className="lf-cap text-muted-foreground">
                    {t('schedule.variety.offerings.loading')}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {offerings.map((o) => {
                      const price = formatPrice(o);
                      const status = (o.availability_status || '').toLowerCase();
                      return (
                        <div
                          key={o.offering_id ?? `${o.company_id}-${o.company_sku ?? o.brand_name ?? ''}`}
                          className="flex items-start gap-2.5 rounded-xl bg-muted/30 border border-border/50 p-2.5"
                        >
                          {o.company_logo_url ? (
                            <img
                              src={o.company_logo_url}
                              alt={o.company_name ?? ''}
                              className="h-9 w-9 rounded-lg object-contain bg-background border border-border/50 shrink-0"
                              loading="lazy"
                            />
                          ) : (
                            <div className="h-9 w-9 rounded-lg bg-background border border-border/50 flex items-center justify-center shrink-0">
                              <Store className="h-4 w-4 text-muted-foreground" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="lf-cap font-semibold leading-tight truncate">
                                {o.company_name}
                              </span>
                              {status && KNOWN_AVAILABILITY_STATUSES.includes(status) && (
                                <Badge
                                  variant="outline"
                                  className={cn('h-5 lf-cap px-1.5 shrink-0', availabilityStyle(status))}
                                >
                                  {t(`schedule.variety.offerings.status.${status}`)}
                                </Badge>
                              )}
                            </div>
                            {o.brand_name && (
                              <p className="lf-cap text-muted-foreground mt-0.5 truncate">
                                {o.brand_name}
                              </p>
                            )}
                            {price && (
                              <p className="lf-cap font-medium mt-0.5">{price}</p>
                            )}
                            {Array.isArray(o.regions) && o.regions.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {o.regions.map((r) => (
                                  <Badge key={r} variant="outline" className="h-6 lf-cap px-1.5">
                                    {r}
                                  </Badge>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </div>
        </ScrollArea>

        {/* Sticky select CTA */}
        {onSelect && (
          <div
            className="absolute inset-x-0 bottom-0 p-3 bg-background border-t border-border/60"
            style={{ paddingBottom: 'calc(0.75rem + var(--safe-bottom))' }}
          >
            <Button
              className="w-full h-14 rounded-full text-base font-bold"
              variant={selected ? 'secondary' : 'default'}
              onClick={() => {
                onSelect(variety);
                onOpenChange(false);
              }}
            >
              {selected ? (
                <>
                  <Check className="h-4 w-4 mr-1.5" />
                  {t('schedule.variety.selected', 'Selected')}
                </>
              ) : (
                t('schedule.variety.use_this', 'Use this variety')
              )}
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};

export default VarietyDetailSheet;
