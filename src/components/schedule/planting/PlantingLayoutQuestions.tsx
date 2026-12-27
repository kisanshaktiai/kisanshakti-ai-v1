import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { useLandFormData } from '@/hooks/useLandFormData';
import { MAX_TYPED_GAP_FT, chosenLayout, parseGap, rowKeyOf, type LayoutAnswer, type PlantingLayoutRow, type PlantingUnit } from '@/lib/schedule/plantingLayout';
import { LayoutPicture } from './LayoutPicture';
import { OnlyWay, Pills, Question, Result } from './PlantingParts';

const OWN = 'own', LATER = 'later';

/** How is this land watered: the land's own record is shown, and changed only when the farmer says so. */
export function WaterSystemQuestion({ id, value, onChange }: { id: string; value: string | null; onChange: (v: string) => void }) {
  const { t } = useTranslation();
  const { irrigationTypes } = useLandFormData();
  const [open, setOpen] = useState(false);
  const current = irrigationTypes.find((x) => x.value === value);
  if (!irrigationTypes.length) return null;
  return (
    <Question id={id} title={t('schedule.planting.layout.water_question')}>
      {current && !open ? (<>
        <OnlyWay>{current.label}</OnlyWay>
        <button type="button" onClick={() => setOpen(true)} className="lf-cap mt-1 min-h-[44px] px-1 font-semibold text-primary">{t('schedule.planting.layout.water_change')}</button>
      </>) : (
        <Pills options={irrigationTypes.map((x) => ({ key: x.value, label: x.label }))} selected={value} onSelect={(v) => { onChange(v); setOpen(false); }} />
      )}
    </Question>
  );
}

interface LayoutQuestionsProps {
  rowsId: string;
  gapId: string;
  /** printed layouts of this method; empty = the farmer types his own gaps */
  layouts: PlantingLayoutRow[];
  ownUnit: PlantingUnit;
  answer: LayoutAnswer | null;
  onAnswer: (a: LayoutAnswer) => void;
  /** acres the main crop stands on */
  acres: number;
}

/** Gap between two rows, gap between two plants, and the plant count that follows. */
export function PlantingLayoutQuestions({ rowsId, gapId, layouts, ownUnit, answer, onAnswer, acres }: LayoutQuestionsProps) {
  const { t } = useTranslation();
  const L = 'schedule.planting.layout';
  const feet = (n: number) => t(`${L}.feet`, { n });
  const rowChoices = useMemo(() => {
    const seen = new Map<string, PlantingLayoutRow>();
    for (const r of layouts) if (!seen.has(rowKeyOf(r))) seen.set(rowKeyOf(r), r);
    return [...seen.values()];
  }, [layouts]);
  const gapsOf = (rowKey: string) => layouts.filter((r) => rowKeyOf(r) === rowKey);
  const setts = ownUnit === 'sett';
  const selectedRow = answer?.kind === 'row' ? answer.rowKey : answer?.kind ?? null;

  const pickRow = (key: string) => {
    if (key === LATER) return onAnswer({ kind: 'later' });
    if (key === OWN) return onAnswer(answer?.kind === 'own' ? answer : { kind: 'own', rowGap: '', plantGap: '' });
    // the same plant gap is kept when the new row gap has it too; a row gap with one plant gap needs no second tap
    const before = answer?.kind === 'row' ? layouts.find((r) => r.id === answer.layoutId) : undefined;
    const gaps = gapsOf(key);
    const same = before && gaps.find((r) => r.planting_unit === before.planting_unit && r.plant_pitch_ft === before.plant_pitch_ft);
    onAnswer({ kind: 'row', rowKey: key, layoutId: (same ?? (gaps.length === 1 ? gaps[0] : undefined))?.id ?? null });
  };

  const chosen = chosenLayout(answer, layouts, ownUnit);
  const total = chosen ? Math.round(chosen.perAcre * acres).toLocaleString('en-IN') : '';
  const unitName = (u: PlantingUnit) => t(`${L}.unit.${u}`);
  const typedWrong = answer?.kind === 'own' && [answer.rowGap, answer.plantGap].some((v) => v.trim() !== '' && parseGap(v) == null);

  return (<>
    <Question id={rowsId} title={t(`${L}.row_question`)}>
      <Pills selected={selectedRow} onSelect={pickRow} options={[
        ...rowChoices.map((r) => ({ key: rowKeyOf(r), label: r.pair_gap_ft != null ? t(`${L}.paired`, { near: r.row_gap_ft, wide: r.pair_gap_ft }) : feet(r.row_gap_ft) })),
        { key: OWN, label: t(`${L}.own`) },
        { key: LATER, label: t(`${L}.later`) },
      ]} />
      {answer?.kind === 'later' && <p className="lf-cap mt-1 px-1 text-muted-foreground">{t(`${L}.later_note`)}</p>}
    </Question>

    {answer?.kind === 'row' && (
      <Question id={gapId} title={t(`${L}.${setts ? 'sett_question' : 'plant_question'}`)}>
        <Pills selected={answer.layoutId} onSelect={(layoutId) => onAnswer({ ...answer, layoutId })}
          options={gapsOf(answer.rowKey).map((r) => ({ key: r.id, label: t(`${L}.gap.${r.planting_unit}`, { gap: feet(r.plant_gap_ft) }) }))} />
      </Question>
    )}

    {answer?.kind === 'own' && (
      <Question id={gapId} title={t(`${L}.own_question`)}>
        <div className="grid grid-cols-2 gap-2">
          {([['rowGap', 'own_row'], ['plantGap', setts ? 'own_sett' : 'own_plant']] as const).map(([field, name]) => (
            <label key={field} className="lf-cap min-w-0 font-semibold text-muted-foreground">
              {t(`${L}.${name}`)}
              <Input type="text" inputMode="decimal" value={answer[field]} onChange={(e) => onAnswer({ ...answer, [field]: e.target.value })}
                className="mt-1 h-12 rounded-2xl border-border bg-card px-3 text-base text-foreground" />
            </label>
          ))}
        </div>
        {typedWrong && <p role="alert" className="lf-cap mt-1 px-1 text-destructive">{t(`${L}.own_wrong`, { max: MAX_TYPED_GAP_FT })}</p>}
      </Question>
    )}

    {chosen && (
      <div>
        <Result>{t(`${L}.count`, { number: total, unit: unitName(chosen.unit), area: Math.round(acres * 1000) / 1000 })}</Result>
        <LayoutPicture layout={chosen} feet={feet} label={t(`${L}.picture`, { row: feet(chosen.rowGapFt), plant: feet(chosen.plantGapFt) })} />
      </div>
    )}
  </>);
}
