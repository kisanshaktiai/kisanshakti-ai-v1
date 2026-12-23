import { beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mocks = vi.hoisted(() => ({ api: vi.fn(), toast: vi.fn(), auth: { session: { farmerId: 'farmer', tenantId: 'tenant' } } }));
vi.mock('@/services/landsApi', () => ({ landsApi: { irrigationSetup: mocks.api } }));
vi.mock('@/stores/authStore', () => ({ useAuthStore: (pick?: (s: typeof mocks.auth) => unknown) => (pick ? pick(mocks.auth) : mocks.auth) }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, o?: Record<string, unknown>) =>
      o && 'defaultValue' in o && key.endsWith('NO_EQUIPMENT_ENTERED') ? '' : (o?.litres ? `${key}:${o.litres}` : key),
    i18n: { language: 'en' },
  }),
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mocks.toast }) }));
import { IrrigationSystemCard } from '../IrrigationSystemCard';

const land = { id: 'land', area_acres: 1, irrigation_type: 'drip' };
const empty = { land, setup: null, output: { flowLph: null, basis: null, emitterCount: null, sections: 1, reasons: ['NO_EQUIPMENT_ENTERED'] } };
const show = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <IrrigationSystemCard landId="land" />
  </QueryClientProvider>,
);
const box = (name: string) => screen.getByLabelText(`lands.irrigation_system.fields.${name}`);

beforeEach(() => { cleanup(); vi.clearAllMocks(); });

it('with nothing entered it explains and offers to add details, with no run-time figure and no warning', async () => {
  mocks.api.mockResolvedValue(empty); show();
  expect(await screen.findByText('lands.irrigation_system.intro')).toBeInTheDocument();
  expect(screen.getByText('lands.irrigation_system.add')).toBeInTheDocument();
  expect(screen.queryByText(/output_value/)).not.toBeInTheDocument();
  expect(screen.queryByText(/reasons\./)).not.toBeInTheDocument();
});

it('saves what the farmer typed and then shows the litres an hour the server returned', async () => {
  mocks.api.mockResolvedValueOnce(empty).mockResolvedValueOnce({
    land, setup: { emitter_discharge_lph: 4, emitter_count: 5000 },
    output: { flowLph: 20000, basis: 'emitter_rated', emitterCount: 5000, sections: 1, reasons: [] },
  });
  show();
  fireEvent.click(await screen.findByText('lands.irrigation_system.add'));
  fireEvent.change(box('emitterLph'), { target: { value: '4' } });
  fireEvent.change(box('emitterCount'), { target: { value: '5000' } });
  fireEvent.click(screen.getByText('lands.irrigation_system.save'));
  await waitFor(() => expect(mocks.api).toHaveBeenCalledTimes(2));
  expect(mocks.api.mock.calls[1][0]).toBe('land');
  expect(mocks.api.mock.calls[1][1]).toMatchObject({ emitter_discharge_lph: 4, emitter_count: 5000, emitter_spacing_m: null, measured_fill_volume_l: null });
  expect(await screen.findByText('lands.irrigation_system.output_value:20,000')).toBeInTheDocument();
  expect(screen.getByText('lands.irrigation_system.basis.emitter_rated')).toBeInTheDocument();
});

it('marks an unusable value and does not save it', async () => {
  mocks.api.mockResolvedValue(empty); show();
  fireEvent.click(await screen.findByText('lands.irrigation_system.add'));
  fireEvent.change(box('emitterLph'), { target: { value: 'four' } });
  fireEvent.click(screen.getByText('lands.irrigation_system.save'));
  expect(await screen.findByText('lands.irrigation_system.error_number')).toBeInTheDocument();
  expect(mocks.api).toHaveBeenCalledTimes(1);
});

it('the open-channel choice shows only the pump boxes', async () => {
  mocks.api.mockResolvedValue(empty); show();
  fireEvent.click(await screen.findByText('lands.irrigation_system.add'));
  fireEvent.click(screen.getByText('lands.irrigation_system.modes.open'));
  expect(screen.queryByLabelText('lands.irrigation_system.fields.emitterLph')).not.toBeInTheDocument();
  expect(box('drumLitres')).toBeInTheDocument();
});

it('shows a warning the server gives, and a retry when the read fails', async () => {
  mocks.api.mockResolvedValueOnce({ land, setup: { pump_power_hp: 5 }, output: { flowLph: null, basis: null, emitterCount: null, sections: 1, reasons: ['PUMP_ESTIMATE_FROM_POWER_NOT_AVAILABLE'] } });
  show();
  expect(await screen.findByText('lands.irrigation_system.reasons.PUMP_ESTIMATE_FROM_POWER_NOT_AVAILABLE')).toBeInTheDocument();
  cleanup();
  // The read is tried twice before the card gives up and offers the retry.
  mocks.api.mockRejectedValueOnce(new Error('network')).mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(empty); show();
  fireEvent.click(await screen.findByText('lands.irrigation_system.retry', {}, { timeout: 5000 }));
  expect(await screen.findByText('lands.irrigation_system.intro')).toBeInTheDocument();
});
