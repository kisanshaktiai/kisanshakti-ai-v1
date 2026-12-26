import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Check, Loader2, Sprout, Trees } from 'lucide-react';
import { cn } from '@/lib/utils';
import { landsApi, type CropBlockLand, type PlotUseState } from '@/services/landsApi';

/**
 * "How much of this land is for the new crop?" — asked when the farmer starts a crop on a plot.
 * Whole land: the schedule is made for the plot, as before. Only a part: a crop block of that area is
 * saved under the plot (lands-api?action=crop-block) and the schedule is made for the block, so every
 * dose is for the area the crop really stands on. The other parts stay free for other crops.
 * Area rules are the server's (and the database's); this screen only shows them.
 */

// Land-unit conversion, the one the lands table holds (area_guntas beside area_acres).
const GUNTHA_PER_ACRE = 40;
type AreaUnit = 'guntha' | 'acre';
const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;

interface LandShareStepProps {
  land: { id: string; name: string; area_acres: number; area_guntas?: number };
  /** the crop is on the full plot */
  onWholeLand: () => void;
  /** the crop is on this block of the plot (a new one, or a free one made earlier) */
  onBlock: (block: CropBlockLand) => void;
}

const LandShareStep: React.FC<LandShareStepProps> = ({ land, onWholeLand, onBlock }) => {
  const { t } = useTranslation();
  const [state, setState] = useState<PlotUseState | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [partOpen, setPartOpen] = useState(false);
  const [unit, setUnit] = useState<AreaUnit>(land.area_guntas ? 'guntha' : 'acre');
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setState(null); setLoadFailed(false);
    landsApi.plotUse(land.id)
      .then((s) => { if (!cancelled) setState(s); })
      .catch(() => { if (!cancelled) setLoadFailed(true); });
    return () => { cancelled = true; };
  }, [land.id]);

  const areaText = (acres: number) =>
    `${round(acres, 2)} ${t('schedule.land_selector.acres')} • ${round(acres * GUNTHA_PER_ACRE, 1)} ${t('schedule.land_selector.guntas')}`;

  const freeAcres = state?.use.free_acres ?? 0;
  const blocksWithCrop = useMemo(() => (state?.blocks ?? []).filter((b) => b.has_crop), [state]);
  const freeBlocks = useMemo(() => (state?.blocks ?? []).filter((b) => !b.has_crop), [state]);
  const wholeLandOpen = !!state && !state.use.whole_land_crop && blocksWithCrop.length === 0;

  const entered = Number(value);
  const enteredAcres = value.trim() !== '' && Number.isFinite(entered) && entered > 0
    ? round(unit === 'guntha' ? entered / GUNTHA_PER_ACRE : entered, 4)
    : null;
  // the same rounding allowance the server uses; the server decides
  const exceedsFree = enteredAcres !== null && enteredAcres > freeAcres + 0.0005;

  const saveBlock = async () => {
    if (enteredAcres === null) { setMessage(t('schedule.land_share.invalid', 'Enter the area.')); return; }
    if (exceedsFree) return;
    setSaving(true); setMessage(null);
    try {
      const saved = await landsApi.createCropBlock(land.id, enteredAcres);
      onBlock(saved.data);
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      setMessage(code === 'AREA_EXCEEDS_FREE'
        ? t('schedule.land_share.exceeds', 'This is more than the free area ({{area}}).', { area: areaText(freeAcres) })
        : t('schedule.land_share.failed', 'Could not save this part. Try again.'));
      landsApi.plotUse(land.id).then(setState).catch(() => undefined);
    } finally {
      setSaving(false);
    }
  };

  const pickFreeBlock = async (blockId: string) => {
    setSaving(true); setMessage(null);
    try {
      const block = await landsApi.fetchLandById(blockId);
      if (!block) throw new Error('LAND_NOT_FOUND');
      onBlock(block);
    } catch {
      setMessage(t('schedule.land_share.failed', 'Could not save this part. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  const choiceClass = 'flex w-full items-center gap-3 rounded-[var(--lf-r)] border border-border bg-card p-3 text-left transition-transform duration-150 active:scale-[0.99] motion-reduce:transition-none motion-reduce:active:scale-100 disabled:opacity-60';

  return (
    <div className="relative px-[var(--lf-gut)] py-3 lf-pb-dock space-y-3">
      <div>
        <h2 className="lf-lab break-words text-foreground">
          {t('schedule.land_share.title', 'How much of this land is for the new crop?')}
        </h2>
        <p className="lf-cap break-words text-muted-foreground" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {land.name} · {t('schedule.land_share.plot_area', 'Total land: {{area}}', { area: areaText(land.area_acres) })}
        </p>
      </div>

      {!state && !loadFailed && (
        <div className="flex items-center gap-2 lf-cap text-muted-foreground" role="status">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          {t('schedule.land_share.loading', 'Checking this land…')}
        </div>
      )}
      {loadFailed && (
        <p className="lf-cap text-destructive" role="alert">
          {t('schedule.land_share.load_failed', 'Could not check this land. Go back and try again.')}
        </p>
      )}

      {state && (
        <>
          {blocksWithCrop.length > 0 && (
            <div className="rounded-[var(--lf-r)] border border-border bg-card p-3">
              <p className="lf-cap font-semibold text-muted-foreground">
                {t('schedule.land_share.in_use_title', 'Crops already on this land')}
              </p>
              <ul className="mt-1 space-y-1">
                {blocksWithCrop.map((b) => (
                  <li key={b.id} className="lf-cap break-words text-foreground" style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {[b.crop_name, areaText(b.area_acres)].filter(Boolean).join(' · ')}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="lf-cap font-semibold text-foreground" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {state.use.whole_land_crop || (freeAcres <= 0 && freeBlocks.length === 0)
              ? t('schedule.land_share.no_free', 'No free area is left on this land.')
              : t('schedule.land_share.free_area', 'Free for a new crop: {{area}}', { area: areaText(freeAcres) })}
          </p>

          <button type="button" className={choiceClass} disabled={!wholeLandOpen || saving} onClick={onWholeLand}>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
              <Trees className="h-5 w-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="lf-lab block break-words text-foreground">{t('schedule.land_share.whole', 'Whole land')}</span>
              <span className="lf-cap block break-words text-muted-foreground">
                {wholeLandOpen
                  ? t('schedule.land_share.whole_hint', 'The new crop takes the full land.')
                  : t('schedule.land_share.whole_blocked', 'Other crops are already on parts of this land.')}
              </span>
            </span>
          </button>

          {freeBlocks.map((b) => (
            <button key={b.id} type="button" className={choiceClass} disabled={saving} onClick={() => pickFreeBlock(b.id)}>
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
                <Check className="h-5 w-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="lf-lab block break-words text-foreground">{t('schedule.land_share.reuse_title', 'Use a part already marked')}</span>
                <span className="lf-cap block break-words text-muted-foreground" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {b.name} · {areaText(b.area_acres)}
                </span>
              </span>
            </button>
          ))}

          {!state.use.whole_land_crop && freeAcres > 0 && (
            <div className={cn('rounded-[var(--lf-r)] border bg-card', partOpen ? 'border-primary/50' : 'border-border')}>
              <button type="button" className={cn(choiceClass, 'border-0')} disabled={saving} aria-expanded={partOpen} onClick={() => setPartOpen(true)}>
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
                  <Sprout className="h-5 w-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="lf-lab block break-words text-foreground">{t('schedule.land_share.part', 'Only a part')}</span>
                  <span className="lf-cap block break-words text-muted-foreground">
                    {t('schedule.land_share.part_hint', 'The new crop takes only a part. The rest stays free for another crop.')}
                  </span>
                </span>
              </button>

              {partOpen && (
                <div className="space-y-2 px-3 pb-3">
                  <Label htmlFor="land-share-area" className="lf-cap text-foreground">
                    {t('schedule.land_share.area_label', 'Area for the new crop')}
                  </Label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="land-share-area"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      value={value}
                      onChange={(e) => { setValue(e.target.value); setMessage(null); }}
                      className="h-11 flex-1"
                      aria-invalid={exceedsFree}
                    />
                    <div className="flex shrink-0 overflow-hidden rounded-full border border-border" role="group">
                      {(['guntha', 'acre'] as AreaUnit[]).map((u) => (
                        <button
                          key={u}
                          type="button"
                          aria-pressed={unit === u}
                          onClick={() => { setUnit(u); setMessage(null); }}
                          className={cn('lf-cap min-h-11 px-3 font-semibold', unit === u ? 'bg-primary text-primary-foreground' : 'bg-card text-foreground')}
                        >
                          {u === 'guntha' ? t('schedule.land_selector.guntas') : t('schedule.land_selector.acres')}
                        </button>
                      ))}
                    </div>
                  </div>
                  {enteredAcres !== null && !exceedsFree && (
                    <p className="lf-cap text-muted-foreground" style={{ fontVariantNumeric: 'tabular-nums' }}>{areaText(enteredAcres)}</p>
                  )}
                  {exceedsFree && (
                    <p className="lf-cap text-destructive" role="alert">
                      {t('schedule.land_share.exceeds', 'This is more than the free area ({{area}}).', { area: areaText(freeAcres) })}
                    </p>
                  )}
                  <Button type="button" className="h-11 w-full" disabled={saving || enteredAcres === null || exceedsFree} onClick={saveBlock}>
                    {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
                    {t('schedule.land_share.continue', 'Continue')}
                  </Button>
                </div>
              )}
            </div>
          )}

          {message && <p className="lf-cap text-destructive" role="alert">{message}</p>}
        </>
      )}
    </div>
  );
};

export default LandShareStep;
