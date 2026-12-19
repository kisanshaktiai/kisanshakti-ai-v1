import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n, { loadPageTranslations } from '@/i18n/config';
import { useWeatherStore, type CurrentWeatherAlert } from '@/stores/weatherStore';
import { ImdWarningPopup } from '../ImdWarningPopup';

const future = new Date(Date.now() + 24 * 3600_000).toISOString();
const alert = (over: Partial<CurrentWeatherAlert> = {}): CurrentWeatherAlert => ({
  provider: 'IMD', district: 'KOLHAPUR', alert_types: ['THUNDERSTORM', 'HEAVY_RAIN'], severity: 'high',
  color_code: 2, valid_from: new Date().toISOString(), valid_to: future, ...over,
});
const view = () => render(<MemoryRouter><ImdWarningPopup /></MemoryRouter>);

describe('ImdWarningPopup', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('en');
    await loadPageTranslations('en');
    useWeatherStore.setState({ currentAlert: null });
  });

  it('shows nothing without an IMD warning', () => {
    view();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('pops up a live orange warning with its hazards, and only once after closing', () => {
    useWeatherStore.setState({ currentAlert: alert() });
    const first = view();
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('IMD weather warning for Kolhapur')).toBeTruthy();
    expect(screen.getByText('Orange alert — be prepared')).toBeTruthy();
    expect(screen.getByText('Thunderstorm with lightning')).toBeTruthy();
    expect(screen.getByText('Heavy rain')).toBeTruthy();
    fireEvent.click(screen.getByText('OK, understood'));
    expect(screen.queryByRole('dialog')).toBeNull();
    first.unmount();
    view();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('pops up again when IMD raises the warning', () => {
    useWeatherStore.setState({ currentAlert: alert() });
    view();
    fireEvent.click(screen.getByText('OK, understood'));
    act(() => { useWeatherStore.setState({ currentAlert: alert({ color_code: 1 }) }); });
    expect(screen.getByText('Red alert — take action')).toBeTruthy();
  });

  it('does not pop up a green or ended warning', () => {
    useWeatherStore.setState({ currentAlert: alert({ color_code: 4 }) });
    const a = view();
    expect(screen.queryByRole('dialog')).toBeNull();
    a.unmount();
    useWeatherStore.setState({ currentAlert: alert({ valid_to: new Date(Date.now() - 60_000).toISOString() }) });
    view();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows the Marathi text', async () => {
    await loadPageTranslations('mr');
    await i18n.changeLanguage('mr');
    useWeatherStore.setState({ currentAlert: alert() });
    view();
    expect(screen.getByText('नारंगी इशारा — तयार राहा')).toBeTruthy();
    expect(screen.getByText('विजांसह वादळी पाऊस')).toBeTruthy();
  });
});
