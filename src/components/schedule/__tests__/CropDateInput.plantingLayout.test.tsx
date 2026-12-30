import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CropDateInput from '../CropDateInput';
import type { PlantingChoice } from '@/lib/schedule/cultivationMethod';
import type { PlantingLayoutOptions } from '@/hooks/usePlantingLayouts';

// 2026-12-28: a crop with printed layouts asks the row gap and the plant gap; the last choice is the farmer's own.
const P = 'schedule.planting', L = `${P}.layout`, C = 'schedule.crop_input';
const planted: PlantingChoice = { key: ':a', code: 'a', cycle: '', nameEn: 'A', nameHi: null, nameMr: null, requiresNursery: false, primary: true, stageClockMethod: 'a',
  stageCount: 1, hasCompleteCalendar: true, clockReference: 'planting', material: 'seedling', nurseryDays: null, lastDay: 120 };
let ways: PlantingChoice[] = [];
let options: PlantingLayoutOptions;
const row = (id: string, r: number, w: number | null, p: number, n: number | null, irrigation_type: string | null = null) =>
  ({ id, cultivation_method: 'a', planting_unit: 'seedling' as const, row_gap_ft: r, pair_gap_ft: w, plant_pitch_ft: p, plant_gap_ft: p, plants_per_acre_printed: n, irrigation_type });

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string | string[], a?: unknown) => {
  const k = Array.isArray(key) ? key[0] : key;
  const o = (typeof a === 'object' && a ? a : {}) as Record<string, unknown>;
  if (o.defaultValue) return String(o.defaultValue);
  const extra = o.n ?? (o.near != null ? `${o.near}-${o.wide}` : o.number ?? o.gap ?? o.question ?? o.days);
  return extra != null ? `${k}|${extra}` : k;
}, i18n: { language: 'en' } }) }));
vi.mock('@/stores/languageStore', () => ({ useLanguageStore: () => ({ currentLanguage: 'en' }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/integrations/supabase/client', () => {
  const chain: Record<string, unknown> = {};
  for (const k of ['select', 'eq']) chain[k] = () => chain;
  chain.maybeSingle = async () => ({ data: null, error: null });
  return { supabase: { from: () => chain } };
});
vi.mock('@/components/crops/CentralizedCropSelector', () => ({ CentralizedCropSelector: ({ onSelect }: { onSelect: (i: string, n: string, l: string, e: string) => void }) => <button onClick={() => onSelect('crop-1', 'Crop', 'Crop', 'Crop')}>pick-crop</button> }));
vi.mock('@/components/crops/VarietySelector', () => ({ VarietySelector: () => null }));
vi.mock('@/components/crops/CropImage', () => ({ CropImage: () => null }));
vi.mock('@/hooks/useCropVarieties', () => ({ useCropVarieties: () => ({ varieties: [], loading: false, error: null }) }));
vi.mock('@/hooks/useVarietyMethodSuitability', () => ({ useVarietyMethodSuitability: () => [] }));
vi.mock('@/hooks/useCropCultivationMethods', () => ({ useCropCultivationMethods: () => ({ loading: false, error: null, choices: ways }), useCropsWithCalendar: () => null }));
vi.mock('@/hooks/usePlantingLayouts', () => ({ usePlantingLayouts: () => options }));
vi.mock('@/hooks/useYieldGoals', () => ({ useYieldGoals: () => [] }));
vi.mock('@/hooks/useLandFormData', () => ({ useLandFormData: () => ({ irrigationTypes: [{ id: '1', value: 'drip', label: 'Drip' }, { id: '2', value: 'rain_pipe', label: 'Rain pipe' }] }) }));
vi.mock('@/components/schedule/VarietyMethodConsentDialog', () => ({ VarietyMethodConsentDialog: () => null }));
vi.mock('../BackdatedConsentDialog', () => ({ default: () => null }));
vi.mock('../MultiIntercropSelector', () => ({ default: () => null }));
vi.mock('framer-motion', () => ({
  motion: new Proxy({}, { get: () => ({ children, ...rest }: Record<string, unknown>) => {
    const { initial, animate, exit, transition, whileTap, layout, ...dom } = rest; void initial; void animate; void exit; void transition; void whileTap; void layout;
    return <div {...(dom as object)}>{children as React.ReactNode}</div>;
  } }),
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const tap = (text: string) => fireEvent.click(screen.getByText(text));
function open() {
  const onSubmit = vi.fn();
  render(<CropDateInput land={{ id: 'land-1', name: 'Field', area_acres: 0.875 }} onSubmit={onSubmit} onBack={vi.fn()} />);
  tap('pick-crop'); tap(`${C}.next`); tap(`${C}.quick_date.today`);
  return onSubmit;
}
const finish = async (onSubmit: ReturnType<typeof vi.fn>) => {
  tap(`${P}.farming.organic_only`); tap(`${C}.generate_ai_schedule`);
  await waitFor(() => expect(onSubmit).toHaveBeenCalled());
  return onSubmit.mock.calls[0][13];
};

describe('CropDateInput — planting layout', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn(); ways = [planted];
    options = { ask: true, irrigationType: 'rain_pipe', layouts: [row('L1', 5, null, 2, 4444), row('L2', 5, null, 1.5, 5925), row('L3', 2.5, 5, 2, 5926), row('L4', 3, 6, 3, null, 'drip')] };
  });

  it('a printed layout: the count is for this field and only the row id is sent', async () => {
    const onSubmit = open();
    expect(screen.getByText('Rain pipe')).toBeTruthy();
    expect(screen.queryByText(`${L}.paired|3-6`)).toBeNull();          // recommended for drip only
    expect(screen.getByText(`${P}.answer_first|${L}.row_question`)).toBeTruthy();
    tap(`${L}.feet|5`);
    expect(screen.getByText(`${P}.answer_first|${L}.plant_question`)).toBeTruthy();
    tap(`${L}.gap.seedling|${L}.feet|1.5`);
    expect(screen.getByText(`${L}.count|5,184`)).toBeTruthy();
    expect(await finish(onSubmit)).toEqual({ plantingLayout: { layoutId: 'L2' }, irrigationType: null });
  });

  it("the farmer's own gap, 8 x 1", async () => {
    const onSubmit = open();
    tap(`${L}.own`);
    fireEvent.change(screen.getByLabelText(`${L}.own_row`), { target: { value: '8' } });
    expect(screen.getByText(`${P}.answer_first|${L}.own_question`)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(`${L}.own_plant`), { target: { value: '1' } });
    expect(screen.getByText(`${L}.count|4,862`)).toBeTruthy();          // 5,556 an acre x 0.875
    expect(await finish(onSubmit)).toEqual({ plantingLayout: { rowGapFt: 8, plantGapFt: 1 }, irrigationType: null });
  });

  it('not decided yet: the farmer still gets his schedule', async () => {
    const onSubmit = open();
    tap(`${L}.later`);
    expect(await finish(onSubmit)).toEqual({ plantingLayout: null, irrigationType: null });
  });

  it('a changed water system is sent, and a layout meant for the old one is asked again', async () => {
    options = { ...options, irrigationType: 'drip' };
    const onSubmit = open();
    tap(`${L}.paired|3-6`);                                              // its one plant gap is taken at once
    expect(screen.getByText(/count\|/)).toBeTruthy();
    tap(`${L}.water_change`); tap('Rain pipe');
    expect(screen.queryByText(/count\|/)).toBeNull();
    tap(`${L}.later`);
    expect(await finish(onSubmit)).toEqual({ plantingLayout: null, irrigationType: 'rain_pipe' });
  });

  it('a crop with no printed layout, and a crop that regrows, are not asked', async () => {
    options = { ask: false, irrigationType: 'drip', layouts: [] };
    expect(await finish(open())).toBeNull();
  });
  it('regrowth is not asked', () => {
    ways = [{ ...planted, material: 'ratoon_stubble' }];
    open();
    expect(screen.queryByText(`${L}.row_question`)).toBeNull();
  });
});
