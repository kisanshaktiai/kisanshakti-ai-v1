import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { format, startOfDay, subDays } from 'date-fns';
import CropDateInput from '../CropDateInput';

// 2026-12-01: for a nursery-raised crop the form asked for a "planting date", treated it as the
// nursery sowing date and added the seedling age to it — so "transplanting today, 28-day-old
// seedlings" became "nursery sown today, transplant in 28 days". These tests pin the real practice:
// transplanting date - seedling age = nursery sowing date.

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, a?: unknown, b?: unknown) => {
  const opts = (typeof a === 'object' && a ? a : typeof b === 'object' && b ? b : {}) as Record<string, unknown>;
  return opts.date ? `${key}|${opts.date}` : key;
}, i18n: { language: 'en' } }) }));
vi.mock('@/stores/languageStore', () => ({ useLanguageStore: () => ({ currentLanguage: 'en' }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/lib/dateFormat', () => ({ formatFarmerDate: (d: Date) => format(d, 'yyyy-MM-dd') }));
vi.mock('@/integrations/supabase/client', () => {
  const chain: Record<string, unknown> = {};
  for (const k of ['select', 'eq', 'ilike', 'in', 'or', 'order', 'limit']) chain[k] = () => chain;
  chain.maybeSingle = async () => ({ data: { value: 'brinjal' }, error: null });
  chain.then = (res: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(res);
  return { supabase: { from: () => chain } };
});
vi.mock('@/components/crops/CentralizedCropSelector', () => ({
  CentralizedCropSelector: ({ onSelect }: { onSelect: (id: string, n: string, l: string, e: string) => void }) =>
    <button onClick={() => onSelect('crop-1', 'Brinjal', 'Brinjal', 'Brinjal')}>pick-crop</button>,
}));
vi.mock('@/components/crops/VarietySelector', () => ({ VarietySelector: () => null }));
vi.mock('@/components/crops/CropImage', () => ({ CropImage: () => null }));
vi.mock('@/hooks/useCropVarieties', () => ({ useCropVarieties: () => ({ varieties: [], loading: false, error: null }) }));
vi.mock('@/hooks/useVarietyMethodSuitability', () => ({ useVarietyMethodSuitability: () => [] }));
vi.mock('@/lib/schedule/cultivationMethod', () => ({ methodSuitabilityFor: () => ({ state: 'unknown', unsuitable: [] }) }));
vi.mock('@/hooks/useCropCultivationMethods', () => ({
  useCropCultivationMethods: () => ({ loading: false, error: false, options: [
    { code: 'transplanted', nameEn: 'Transplanted', nameHi: null, nameMr: null, requiresNursery: true, hasCompleteCalendar: true, isPrimary: true },
  ] }),
}));
vi.mock('@/components/schedule/VarietyMethodConsentDialog', () => ({ VarietyMethodConsentDialog: () => null }));
vi.mock('../FarmingTypeDialog', () => ({ default: () => null, FARMING_OPTIONS: [{ mode: 'balanced' }] }));
vi.mock('../BackdatedConsentDialog', () => ({ default: () => null }));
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

async function openPlantingStep(onSubmit = vi.fn()) {
  render(<CropDateInput land={land} onSubmit={onSubmit} onBack={vi.fn()} />);
  fireEvent.click(screen.getByText('pick-crop'));
  fireEvent.click(await screen.findByText('schedule.crop_input.next_planting_details', {}, { timeout: 2000 }).catch(() => screen.getAllByRole('button').find(b => /next|continue/i.test(b.textContent || ''))!));
  fireEvent.click(await screen.findByText('Transplanted'));
  return onSubmit;
}

describe('CropDateInput — nursery-raised crop dates', () => {
  beforeEach(() => { Element.prototype.scrollIntoView = vi.fn(); });

  it('seedlings in the field: transplanting date minus seedling age gives the nursery sowing date', async () => {
    await openPlantingStep();
    expect(screen.getByText('schedule.crop_input.seedling_place_question')).toBeTruthy();
    expect(screen.getByText('schedule.crop_input.transplant_date_label')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('schedule.crop_input.seedling_age_at_transplant_label'), { target: { value: '28' } });
    expect(screen.getByText(`schedule.crop_input.computed_nursery_sowing|${day(subDays(today, 28))}`)).toBeTruthy();
    // changing the transplanting day moves the calculated sowing day with it
    fireEvent.click(screen.getByText('schedule.crop_input.quick_date.week_ago'));
    expect(screen.getByText(`schedule.crop_input.computed_nursery_sowing|${day(subDays(today, 35))}`)).toBeTruthy();
  });

  it('seedlings still in the nursery: sowing date plus planned age gives the expected transplanting date', async () => {
    await openPlantingStep();
    fireEvent.click(screen.getByText('schedule.crop_input.seedling_in_nursery'));
    expect(screen.getByText('schedule.crop_input.nursery_sowing_date_label')).toBeTruthy();
    fireEvent.click(screen.getByText('schedule.crop_input.quick_date.week_ago'));
    fireEvent.change(screen.getByLabelText('schedule.crop_input.planned_seedling_age_label'), { target: { value: '30' } });
    const expected = new Date(subDays(today, 7).getTime()); expected.setDate(expected.getDate() + 30);
    expect(screen.getByText(`schedule.crop_input.computed_planned_transplant|${day(expected)}`)).toBeTruthy();
    expect(screen.queryByText(/computed_nursery_sowing/)).toBeNull();
  });

  it('submits nursery sowing date, age and the actual transplanting date', async () => {
    const onSubmit = await openPlantingStep();
    fireEvent.change(screen.getByLabelText('schedule.crop_input.seedling_age_at_transplant_label'), { target: { value: '28' } });
    fireEvent.click(screen.getByText('schedule.method.balanced_title'));
    fireEvent.click(screen.getByText('schedule.crop_input.generate_ai_schedule'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const a = onSubmit.mock.calls[0];
    expect(day(a[2])).toBe(day(subDays(today, 28)));   // sowingDate = nursery sowing
    expect(a[3]).toBe(true);                            // isReadyMadePlant
    expect(a[5]).toBe(28);                              // nurseryDays
    expect(day(a[9])).toBe(day(today));                 // transplantDate
  });
});
