import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { addDays, format, startOfDay, subDays } from 'date-fns';
import CropDateInput from '../CropDateInput';
import type { PlantingChoice } from '@/lib/schedule/cultivationMethod';

// 2026-12-01: for a nursery-raised crop the form asked for a "planting date", treated it as the
// nursery sowing date and added the seedling age to it — so "transplanting today, 28-day-old
// seedlings" became "nursery sown today, transplant in 28 days". These tests pin the real practice:
// transplanting date - seedling age = nursery sowing date.
// 2026-12-26: one question for cycle and method, nothing chosen for the farmer, one date.

const P = 'schedule.planting', C = 'schedule.crop_input';
const way = (over: Partial<PlantingChoice>): PlantingChoice => ({ key: ':a', code: 'a', cycle: '', nameEn: 'A', nameHi: null, nameMr: null, requiresNursery: false, primary: true, stageClockMethod: 'a',
  stageCount: 1, hasCompleteCalendar: true, clockReference: 'sowing', material: 'seed', nurseryDays: null, lastDay: 120, ...over });
const raised = way({ key: ':tp', code: 'tp', nameEn: 'Raised', requiresNursery: true, clockReference: 'transplanting', nurseryDays: 30 });
let ways: PlantingChoice[] = [];
let landVariety: string | null = null;
let varieties: Array<{ id: string; name: string }> = [];

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string | string[], a?: unknown, b?: unknown) => {
  const k = Array.isArray(key) ? key[0] : key;
  const opts = (typeof a === 'object' && a ? a : typeof b === 'object' && b ? b : {}) as Record<string, unknown>;
  if (opts.defaultValue) return String(opts.defaultValue);
  const extra = opts.date ?? opts.question ?? opts.days;
  return extra != null ? `${k}|${extra}` : k;
}, i18n: { language: 'en' } }) }));
vi.mock('@/stores/languageStore', () => ({ useLanguageStore: () => ({ currentLanguage: 'en' }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/lib/dateFormat', () => ({ formatFarmerDate: (d: Date) => format(d, 'yyyy-MM-dd') }));
vi.mock('@/integrations/supabase/client', () => {
  const chain: Record<string, unknown> = {};
  for (const k of ['select', 'eq']) chain[k] = () => chain;
  chain.maybeSingle = async () => ({ data: { id: 'crop-1', label: 'Crop', value: 'crop', current_crop_variety_id: landVariety }, error: null });
  return { supabase: { from: () => chain } };
});
vi.mock('@/components/crops/CentralizedCropSelector', () => ({
  CentralizedCropSelector: ({ onSelect }: { onSelect: (id: string, n: string, l: string, e: string) => void }) =>
    <button onClick={() => onSelect('crop-1', 'Crop', 'Crop', 'Crop')}>pick-crop</button>,
}));
vi.mock('@/components/crops/VarietySelector', () => ({ VarietySelector: ({ value }: { value: string | null }) => <span>variety:{value ?? 'none'}</span> }));
vi.mock('@/components/crops/CropImage', () => ({ CropImage: () => null }));
vi.mock('@/hooks/useCropVarieties', () => ({ useCropVarieties: () => ({ varieties, loading: false, error: null }) }));
vi.mock('@/hooks/useVarietyMethodSuitability', () => ({ useVarietyMethodSuitability: () => [] }));
vi.mock('@/hooks/useCropCultivationMethods', () => ({ useCropCultivationMethods: () => ({ loading: false, error: null, choices: ways }), useCropsWithCalendar: () => null }));
vi.mock('@/hooks/usePlantingLayouts', () => ({ usePlantingLayouts: () => ({ ask: false, irrigationType: null, layouts: [] }) }));
vi.mock('@/hooks/useYieldGoals', () => ({ useYieldGoals: () => [] }));
vi.mock('@/components/schedule/VarietyMethodConsentDialog', () => ({ VarietyMethodConsentDialog: () => null }));
vi.mock('../BackdatedConsentDialog', () => ({ default: ({ open, onConfirm, onCancel }: { open: boolean; onConfirm: () => void; onCancel: () => void }) => open ? <><button onClick={onConfirm}>consent-yes</button><button onClick={onCancel}>consent-no</button></> : null }));
vi.mock('../MultiIntercropSelector', () => ({ default: () => null }));
vi.mock('framer-motion', () => ({
  motion: new Proxy({}, { get: () => ({ children, ...rest }: Record<string, unknown>) => {
    const { initial, animate, exit, transition, whileTap, layout, ...dom } = rest; void initial; void animate; void exit; void transition; void whileTap; void layout;
    return <div {...(dom as object)}>{children as React.ReactNode}</div>;
  } }),
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const land = { id: 'land-1', name: 'Test field', area_acres: 1 };
const day = (d: Date) => format(d, 'yyyy-MM-dd');
const today = startOfDay(new Date());
const tap = (text: string) => fireEvent.click(screen.getByText(text));

function openPlanting(extra: Record<string, unknown> = {}) {
  const onSubmit = vi.fn(), onBack = vi.fn();
  render(<CropDateInput land={{ ...land, ...extra }} onSubmit={onSubmit} onBack={onBack} />);
  tap('pick-crop'); tap(`${C}.next`);
  return { onSubmit, onBack };
}

describe('CropDateInput — planting step', () => {
  beforeEach(() => { Element.prototype.scrollIntoView = vi.fn(); ways = [raised]; landVariety = null; varieties = []; });

  it('nothing is answered for the farmer: the button names each open question in turn', () => {
    openPlanting();
    expect(screen.getByText(`${P}.answer_first|${P}.source_question`)).toBeTruthy();
    tap(`${P}.source_own`);
    expect(screen.getByText(`${P}.answer_first|${P}.place_question`)).toBeTruthy();
    tap(`${P}.place_field`);
    expect(screen.getByText(`${P}.answer_first|${P}.when.transplanting`)).toBeTruthy();
    tap(`${C}.quick_date.today`);
    expect(screen.getByText(`${C}.next`)).toBeTruthy();
  });

  it('seedlings in the field: transplanting date minus seedling age gives the nursery sowing date', () => {
    openPlanting();
    tap(`${P}.source_own`); tap(`${P}.place_field`); tap(`${C}.quick_date.today`);
    expect(screen.getByText(`${P}.seed_was|${day(subDays(today, 30))}`)).toBeTruthy();   // the table's usual days
    fireEvent.change(screen.getByLabelText(`${P}.age_then`), { target: { value: '28' } });
    expect(screen.getByText(`${P}.seed_was|${day(subDays(today, 28))}`)).toBeTruthy();
    // changing the transplanting day moves the calculated sowing day with it
    tap(`${C}.quick_date.week_ago`);
    expect(screen.getByText(`${P}.seed_was|${day(subDays(today, 35))}`)).toBeTruthy();
  });

  it('seedlings still in the nursery: sowing date plus planned age gives the expected transplanting date', async () => {
    const { onSubmit } = openPlanting();
    tap(`${P}.source_own`); tap(`${P}.place_nursery`); tap(`${C}.quick_date.week_ago`);
    expect(screen.getByText(`${P}.transplant_about|${day(addDays(subDays(today, 7), 30))}`)).toBeTruthy();
    expect(screen.queryByText(/seed_was/)).toBeNull();
    tap(`${C}.next`); tap(`${P}.farming.organic_only`); tap(`${C}.generate_ai_schedule`); tap('consent-yes');
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const a = onSubmit.mock.calls[0];
    expect(day(a[2])).toBe(day(subDays(today, 7)));   // nursery sowing
    expect(a[5]).toBe(30);                              // planned age
    expect(a[9]).toBeNull();                            // not transplanted yet
  });

  it('a method without its own nursery days asks for the age', () => {
    ways = [{ ...raised, nurseryDays: null }];
    openPlanting();
    tap(`${P}.source_own`); tap(`${P}.place_field`); tap(`${C}.quick_date.today`);
    expect(screen.getByText(`${P}.answer_first|${P}.age_then`)).toBeTruthy();
  });

  it('submits nursery sowing date, age, the actual transplanting date and the method', async () => {
    const { onSubmit } = openPlanting();
    tap(`${P}.source_own`); tap(`${P}.place_field`); tap(`${C}.quick_date.today`);
    fireEvent.change(screen.getByLabelText(`${P}.age_then`), { target: { value: '28' } });
    tap(`${C}.next`); tap(`${P}.farming.organic_fertilizer`); tap(`${C}.generate_ai_schedule`);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const a = onSubmit.mock.calls[0];
    expect(day(a[2])).toBe(day(subDays(today, 28)));   // sowingDate = nursery sowing
    expect(a[3]).toBe(true);                            // isReadyMadePlant
    expect(a[4]).toBe('organic_fertilizer');
    expect(a[5]).toBe(28);                              // nurseryDays
    expect(day(a[9])).toBe(day(today));                 // transplantDate
    expect(a[10]).toBeNull();                           // no crop cycle
    expect(a[11]).toBe('tp');
  });

  it('refusing the past-date note clears the one date, so both dates go together', () => {
    openPlanting();
    tap(`${P}.source_own`); tap(`${P}.place_field`); tap(`${C}.quick_date.week_ago`); tap(`${C}.next`);
    tap(`${P}.farming.organic_only`); tap(`${C}.generate_ai_schedule`); tap('consent-no');
    expect(screen.getByText(`${P}.answer_first|${P}.when.transplanting`)).toBeTruthy();
  });

  it('bought seedlings: only the planting day and the age are asked, nothing about a nursery', async () => {
    const { onSubmit } = openPlanting();
    tap(`${P}.source_bought`);
    expect(screen.queryByText(`${P}.place_question`)).toBeNull();
    expect(screen.getByText(`${P}.answer_first|${P}.when.bought`)).toBeTruthy();
    tap(`${C}.quick_date.today`);
    expect(screen.queryByText(/seed_was/)).toBeNull();
    fireEvent.change(screen.getByLabelText(`${P}.age_bought`), { target: { value: '25' } });
    tap(`${C}.next`); tap(`${P}.farming.organic_fertilizer`); tap(`${C}.generate_ai_schedule`);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const a = onSubmit.mock.calls[0];
    expect(day(a[2])).toBe(day(subDays(today, 25))); expect(a[3]).toBe(true); expect(a[5]).toBe(25);
    expect(day(a[9])).toBe(day(today)); expect(a[13].seedlingSource).toBe('bought');
  });

  it('own seedlings are sent as own, and changing the answer clears the date', async () => {
    const { onSubmit } = openPlanting();
    tap(`${P}.source_bought`); tap(`${C}.quick_date.today`); tap(`${P}.source_own`);
    expect(screen.getByText(`${P}.answer_first|${P}.place_question`)).toBeTruthy();
    tap(`${P}.place_field`); tap(`${C}.quick_date.today`); tap(`${C}.next`); tap(`${P}.farming.organic_only`); tap(`${C}.generate_ai_schedule`);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][13].seedlingSource).toBe('own');
  });

  it('regrowth: the cycle goes with the method, and the last harvest of the same crop is offered', async () => {
    ways = [way({ key: 'plant:cut', code: 'cut', cycle: 'plant', nameEn: 'Cut', clockReference: 'planting', material: 'sett' }), way({ key: 'ratoon:regrow', code: 'regrow', cycle: 'ratoon', nameEn: 'Regrow', clockReference: 'ratoon_initiation', material: 'ratoon_stubble', lastDay: 380 })];
    const cut = subDays(today, 14);
    const { onSubmit } = openPlanting({ previous_crop_id: 'crop-1', last_harvest_date: day(cut) });
    tap('Regrow');
    expect(screen.getByText(`${P}.when.ratoon_initiation`)).toBeTruthy();
    // the mocked formatter gives 2026-12-12; the pill drops the year in the real one
    fireEvent.click(screen.getAllByRole('button').find((b) => b.className.includes('min-h-[46px]'))!);
    expect(screen.getByText(`${P}.days_done|14 · ${P}.from_land_record`)).toBeTruthy();
    tap(`${P}.farming.organic_only`); tap(`${C}.generate_ai_schedule`); tap('consent-yes');
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const a = onSubmit.mock.calls[0];
    expect(day(a[2])).toBe(day(cut)); expect(a[10]).toBe('ratoon'); expect(a[11]).toBe('regrow'); expect(a[9]).toBeNull();
  });

  it('the harvest of another crop is not offered as the start of a regrowth', () => {
    ways = [way({ key: 'ratoon:regrow', code: 'regrow', cycle: 'ratoon', nameEn: 'Regrow', clockReference: 'ratoon_initiation' })];
    openPlanting({ previous_crop_id: 'crop-2', last_harvest_date: day(subDays(today, 14)) });
    expect(screen.getByText(`${C}.quick_date.today`)).toBeTruthy();
    expect(screen.getByText(`${C}.quick_date.week_ago`)).toBeTruthy();
  });

  it('the variety of the crop before is not carried to this crop; its own variety is', async () => {
    landVariety = 'v-old'; varieties = [{ id: 'v-1', name: 'Crop One' }, { id: 'v-2', name: 'Crop Two' }];
    const { unmount } = render(<CropDateInput land={land} onSubmit={vi.fn()} onBack={vi.fn()} />);
    tap('pick-crop'); await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByText('variety:none')).toBeTruthy(); unmount();
    landVariety = 'v-2';
    render(<CropDateInput land={land} onSubmit={vi.fn()} onBack={vi.fn()} />);
    tap('pick-crop');
    expect(await screen.findByText('variety:v-2')).toBeTruthy();
  });

  it('a saved review draft comes back with its cycle, method, dates, age and policy, and is sent unchanged', async () => {
    ways = [way({ key: 'plant:cut', code: 'cut', cycle: 'plant', nameEn: 'Cut' }), { ...raised, key: 'plant:tp', cycle: 'plant' }];
    const onSubmit = vi.fn(), tp = subDays(today, 5), sow = subDays(today, 33);
    render(<CropDateInput land={land} onSubmit={onSubmit} onBack={vi.fn()} initialDraft={{ id: 'd1', crop_name: 'Crop', crop_inputs: { cropName: 'Crop', cropVariety: '', cultivationMethod: 'tp', cropCycle: 'plant',
      isReadyMadePlant: true, sowingDate: day(sow), transplantDate: day(tp), nurseryDays: 28, farmingType: 'organic_fertilizer', seedlingSource: 'own' } }} />);
    fireEvent.click(await screen.findByText(`${C}.next`));
    fireEvent.click(await screen.findByText(`${C}.next`));
    tap(`${C}.generate_ai_schedule`); tap('consent-yes');
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const a = onSubmit.mock.calls[0];
    expect([day(a[2]), a[3], a[4], a[5], day(a[9]), a[10], a[11]]).toEqual([day(sow), true, 'organic_fertilizer', 28, day(tp), 'plant', 'tp']);
  });

  it('back goes one step at a time and leaves the form only from the crop list', () => {
    const { onBack } = openPlanting();
    fireEvent.click(screen.getByLabelText('common.back'));
    expect(screen.getByText(`${C}.next`)).toBeTruthy();
    fireEvent.click(screen.getByLabelText('common.back'));
    expect(screen.getByText('pick-crop')).toBeTruthy();
    expect(onBack).not.toHaveBeenCalled();
  });
});
