import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import LandShareStep from '../LandShareStep';
import { landsApi, type PlotUseState } from '@/services/landsApi';

// 2026-12-28: a part picked from the list opens here with its own area, to keep or to correct.
const S = 'schedule.land_share', G = 'schedule.land_selector.guntas', A = 'schedule.land_selector.acres';
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('@/services/landsApi', () => ({ landsApi: { plotUse: vi.fn(), fetchLandById: vi.fn(), createCropBlock: vi.fn(), resizeCropBlock: vi.fn() } }));
const api = vi.mocked(landsApi);
const plot = { id: 'plot', name: 'Plot', area_acres: 1.96, area_guntas: 78.4 };
const use = (over: Partial<PlotUseState['use']> = {}, has_crop = false): PlotUseState => ({
  plot, use: { plot_area_acres: 1.96, whole_land_crop: false, used_acres: 0.875, free_acres: 1.085, ...over },
  blocks: [{ id: 'b1', name: 'Plot · 1', area_acres: 0.875, area_guntas: 35, area_basis: 'share_entered', has_crop, crop_name: null }],
});
const setup = (picked = true) => {
  const f = { onBlock: vi.fn(), onWholeLand: vi.fn(), onKeepBlock: vi.fn() };
  render(<LandShareStep land={plot} currentBlock={picked ? { id: 'b1', area_acres: 0.875 } : null} {...f} />);
  return f;
};
const box = () => screen.getByRole('spinbutton') as HTMLInputElement;
const go = () => fireEvent.click(screen.getByText(`${S}.continue`));
beforeEach(() => { vi.clearAllMocks(); api.plotUse.mockResolvedValue(use()); });

describe('LandShareStep for a part picked from the list', () => {
  it('opens with the area of that part and keeps it without a save', async () => {
    api.fetchLandById.mockResolvedValue({ id: 'b1', area_acres: 0.875 } as never);
    const f = setup();
    await waitFor(() => expect(box().value).toBe('35'));
    go();
    await waitFor(() => expect(f.onBlock).toHaveBeenCalledWith({ id: 'b1', area_acres: 0.875 }));
    expect(api.resizeCropBlock).not.toHaveBeenCalled();
    expect(api.createCropBlock).not.toHaveBeenCalled();
  });
  it('saves a corrected area on the same part, not on a new one', async () => {
    api.resizeCropBlock.mockResolvedValue({ data: { id: 'b1', area_acres: 1.25 } } as never);
    const f = setup();
    await waitFor(() => expect(box().value).toBe('35'));
    fireEvent.change(box(), { target: { value: '50' } }); go();
    await waitFor(() => expect(f.onBlock).toHaveBeenCalledWith({ id: 'b1', area_acres: 1.25 }));
    expect(api.resizeCropBlock).toHaveBeenCalledWith('b1', 1.25);
    expect(api.createCropBlock).not.toHaveBeenCalled();
  });
  it('allows its own area and the free area, and nothing above', async () => {
    setup();
    await waitFor(() => expect(box().value).toBe('35'));
    fireEvent.change(box(), { target: { value: '78.4' } });
    expect(screen.queryByText(`${S}.exceeds`)).toBeNull();
    fireEvent.change(box(), { target: { value: '80' } });
    expect(screen.getByText(`${S}.exceeds`)).toBeTruthy();
    expect((screen.getByText(`${S}.continue`) as HTMLButtonElement).disabled).toBe(true);
  });
  it('keeps the same land when the unit is changed', async () => {
    setup();
    await waitFor(() => expect(box().value).toBe('35'));
    fireEvent.click(screen.getByRole('button', { name: A })); expect(box().value).toBe('0.875');
    fireEvent.click(screen.getByRole('button', { name: G })); expect(box().value).toBe('35');
  });
  it('can still take the whole land, or a new part of its own', async () => {
    api.createCropBlock.mockResolvedValue({ data: { id: 'b2', area_acres: 0.5 } } as never);
    const f = setup();
    await waitFor(() => expect(box().value).toBe('35'));
    fireEvent.click(screen.getByText(`${S}.whole`)); expect(f.onWholeLand).toHaveBeenCalled();
    fireEvent.click(screen.getByText(`${S}.part`)); expect(box().value).toBe('');
    fireEvent.change(box(), { target: { value: '20' } }); go();
    await waitFor(() => expect(api.createCropBlock).toHaveBeenCalledWith('plot', 0.5));
  });
  it('does not stop the farmer when the plot cannot be read', async () => {
    api.plotUse.mockRejectedValue(new Error('x'));
    const f = setup();
    fireEvent.click(await screen.findByText(new RegExp(`${S}.continue`)));
    expect(f.onKeepBlock).toHaveBeenCalled();
  });
});
describe('LandShareStep for a plot', () => {
  it('opens no area by itself, and offers no part while a whole-land crop is on it', async () => {
    api.plotUse.mockResolvedValue(use({ whole_land_crop: true, free_acres: 0 }));
    setup(false);
    await screen.findByText(`${S}.no_free`);
    expect(screen.queryByRole('spinbutton')).toBeNull();
    expect(screen.queryByText(`${S}.reuse_title`)).toBeNull();
  });
});
