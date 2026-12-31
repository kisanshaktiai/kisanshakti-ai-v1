import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  credit: { book: vi.fn(), person: vi.fn(), savePerson: vi.fn(), add: vi.fn(), writeJob: vi.fn(), cancel: vi.fn(), answerPayment: vi.fn(), reminded: vi.fn(), hidePerson: vi.fn(), mine: vi.fn(), answerEntry: vi.fn(), paid: vi.fn() },
  run: vi.fn(), saveService: vi.fn(), setServiceStatus: vi.fn(), workspace: { current: null as unknown }, catalogue: { current: null as unknown }, whatsApp: vi.fn(),
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }));
vi.mock('@/i18n/config', () => ({ default: { t: (key: string) => key, exists: () => true, language: 'en' } }));
vi.mock('@/hooks/useOfflineStatus', () => ({ useOfflineStatus: () => true }));
vi.mock('@/hooks/useServiceIcons', () => ({ useServiceIcons: () => () => () => null }));
vi.mock('@/hooks/useServiceCatalogue', () => ({ useServiceCatalogue: () => ({ catalogue: mocks.catalogue.current, error: null }) }));
vi.mock('@/lib/publicLink', () => ({ sendOnWhatsApp: mocks.whatsApp }));
vi.mock('@/services/creditService', () => ({ creditService: mocks.credit }));
vi.mock('@/services/providerWorkspaceService', () => ({ providerWorkspaceService: { saveService: mocks.saveService, setServiceStatus: mocks.setServiceStatus } }));
vi.mock('@/hooks/useProviderWorkspace', () => ({
  useProviderWorkspace: () => ({
    workspace: mocks.workspace.current, catalogue: mocks.catalogue.current, loading: false, loadError: null, isOnline: true, saving: false, saveError: null,
    clearSaveError: () => {}, reload: () => {}, run: async (f: () => Promise<unknown>) => { await f(); return true; },
  }),
}));

import ProviderCredit from '@/pages/provider/ProviderCredit';
import ProviderCreditEntry from '@/pages/provider/ProviderCreditEntry';
import ProviderCreditPerson from '@/pages/provider/ProviderCreditPerson';
import ProviderServiceAdd from '@/pages/provider/ProviderServiceAdd';
import MyCredit from '@/pages/services/MyCredit';
import { useCreditStore } from '@/stores/creditStore';

const person = { id: 'u-1', name: 'Test Farmer', village: 'Test', mobile: '9000000001', in_app: true, balance: 1500, promise_on: null, reminded_at: null, last_on: '2026-12-20', claims: 0, disputed: 0 };
const line = { id: 'e-1', kind: 'WORK', amount: 2000, entry_on: '2026-12-20', title: 'Work', category_code: null, quantity: null, quantity_unit: null, request_id: null, payment_method: null, written_by: 'PROVIDER', status: 'ACTIVE', farmer_answer: null, created_at: '2026-12-20T05:00:00Z' };
const job = { request_id: 'r-1', kind: 'SERVICE', family_code: 'LAND_PREP', category_code: 'PLOUGHING', title: 'Plough', quantity: 2, quantity_unit: 'PER_ACRE', agreed_rate: 1000, agreed_unit: 'PER_ACRE', agreed_date: '2026-12-20', farmer_name: 'Test Farmer' };
const book = { currency: 'INR', dial_code: '91', due: 1500, due_people: 1, received_month: 500, people: [person], unwritten_jobs: [job] };
const category = (code: string, parent_code: string | null, is_other = false) => ({ code, parent_code, label_en: code, is_other });
const catalogue = {
  categories: [category('LAND_PREP', null), category('PLOUGHING', 'LAND_PREP'), category('ROTAVATOR', 'LAND_PREP'), category('OTHER_LAND_PREP', 'LAND_PREP', true)],
  pricingUnits: [{ code: 'PER_ACRE', label_en: 'Per acre', is_per_area: true, is_negotiable: false }, { code: 'NEGOTIABLE', label_en: 'By talk', is_per_area: false, is_negotiable: true }],
  paymentMethods: [{ code: 'CASH', label_en: 'Cash' }, { code: 'CREDIT_AFTER_HARVEST', label_en: 'Credit' }],
};
const service = { id: 's-1', category_code: 'PLOUGHING', title: 'Plough', pricing_unit: 'PER_ACRE', base_rate: 1000, currency: 'INR', min_charge: null, status: 'ACTIVE' };
const workspace = { profile: { public_name: 'Test Provider' }, services: [service], policy: { max_services: 50 } };

const show = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/provider/credit" element={<ProviderCredit />} />
      <Route path="/provider/credit/new" element={<ProviderCreditEntry mode="new" />} />
      <Route path="/provider/credit/job/:requestId" element={<ProviderCreditEntry mode="job" />} />
      <Route path="/provider/credit/:personId" element={<ProviderCreditPerson />} />
      <Route path="/provider/credit/:personId/payment" element={<ProviderCreditEntry mode="payment" />} />
      <Route path="/provider/business/services" element={<p>list</p>} />
      <Route path="/provider/business/services/new" element={<ProviderServiceAdd />} />
      <Route path="/mine" element={<MyCredit />} />
    </Routes>
  </MemoryRouter>,
);
const button = (text: string) => screen.getByText(text).closest('button') as HTMLButtonElement;

beforeEach(() => {
  cleanup(); vi.clearAllMocks();
  mocks.catalogue.current = catalogue; mocks.workspace.current = workspace;
  act(() => useCreditStore.setState({ available: true, book: book as never, mine: null }));
  mocks.credit.book.mockResolvedValue(book);
  mocks.credit.person.mockResolvedValue({ ...person, entries: [line] });
});

describe('credit book', () => {
  it('shows what is due, and a finished job opens with its sum filled in', async () => {
    show('/provider/credit');
    expect(screen.getAllByText('₹1,500').length).toBeGreaterThan(0);
    fireEvent.click(button('provider.credit.write'));
    expect((await screen.findByLabelText('provider.credit.amountWork') as HTMLInputElement).value).toBe('2000');
  });

  it('a job paid in part: the part must be less than the whole, and one id is sent however often it is tapped', async () => {
    mocks.credit.writeJob.mockRejectedValueOnce({ code: 'PROVIDER_UNAVAILABLE' }).mockResolvedValue({ ...person, entries: [] });
    show('/provider/credit/job/r-1');
    expect(button('provider.credit.save').disabled).toBe(true);
    fireEvent.click(button('provider.credit.paid.some'));
    const part = screen.getByLabelText('provider.credit.amountReceived');
    fireEvent.change(part, { target: { value: '2000' } });
    expect(button('provider.credit.save').disabled).toBe(true);
    fireEvent.change(part, { target: { value: '500' } });
    fireEvent.click(button('provider.credit.save'));
    expect(await screen.findByText('provider.errors.PROVIDER_UNAVAILABLE')).not.toBeNull();
    fireEvent.click(button('provider.credit.save'));
    await waitFor(() => expect(mocks.credit.writeJob).toHaveBeenCalledTimes(2));
    const [first, second] = mocks.credit.writeJob.mock.calls.map((c) => c[0]);
    expect(first).toMatchObject({ request_id: 'r-1', amount: '2000', paid: '500' });
    expect(second.id).toBe(first.id);
  });

  it('a new person with his first line; credit is not offered as a way to pay', async () => {
    mocks.credit.savePerson.mockResolvedValue({ ...person, entries: [] }); mocks.credit.add.mockResolvedValue({ ...person, entries: [] });
    show('/provider/credit/new');
    fireEvent.change(screen.getByLabelText('provider.credit.person.name'), { target: { value: 'New Man' } });
    fireEvent.click(button('Plough'));
    fireEvent.change(screen.getByLabelText('provider.credit.howMuchWork'), { target: { value: '3' } });
    expect((screen.getByLabelText('provider.credit.amountWork') as HTMLInputElement).value).toBe('3000');
    fireEvent.click(button('provider.credit.save'));
    await waitFor(() => expect(mocks.credit.add).toHaveBeenCalledTimes(1));
    expect(mocks.credit.add.mock.calls[0][0]).toMatchObject({ kind: 'WORK', amount: '3000', title: 'Plough', category_code: 'PLOUGHING', quantity: '3', quantity_unit: 'PER_ACRE' });
    expect(mocks.credit.add.mock.calls[0][0].person_id).toBe(mocks.credit.savePerson.mock.calls[0][0].id);
    cleanup();
    show('/provider/credit/u-1/payment');
    expect(screen.queryByText('provider.catalogue.paymentMethod.CASH')).not.toBeNull();
    expect(screen.queryByText('provider.catalogue.paymentMethod.CREDIT_AFTER_HARVEST')).toBeNull();
  });

  it('a payment the farmer agreed to cannot be cancelled; his claim waits for a yes; the reminder goes to his number', async () => {
    mocks.credit.person.mockResolvedValue({ ...person, claims: 1, entries: [
      { ...line, id: 'c-1', kind: 'PAYMENT', written_by: 'FARMER', status: 'WAITING', amount: 700 },
      { ...line, id: 'p-1', kind: 'PAYMENT', farmer_answer: 'YES', amount: 500 }, line,
    ] });
    mocks.credit.answerPayment.mockResolvedValue({ ...person, entries: [line] }); mocks.credit.reminded.mockResolvedValue({ ...person, entries: [line] }); mocks.credit.cancel.mockResolvedValue({ ...person, balance: 0, entries: [] });
    show('/provider/credit/u-1');
    expect(await screen.findAllByText('provider.credit.strike')).toHaveLength(1);
    fireEvent.click(button('provider.credit.claimYes'));
    await waitFor(() => expect(mocks.credit.answerPayment).toHaveBeenCalledWith('c-1', true));
    await waitFor(() => expect(button('provider.credit.remind').disabled).toBe(false));
    fireEvent.click(button('provider.credit.remind'));
    expect(mocks.whatsApp).toHaveBeenCalledWith('provider.credit.reminder', '919000000001');
    await waitFor(() => expect(button('provider.credit.remind').disabled).toBe(false));
    fireEvent.click(screen.getByText('provider.credit.strike'));
    expect(mocks.credit.cancel).not.toHaveBeenCalled();
    fireEvent.click(button('provider.credit.strikeYes'));
    await waitFor(() => expect(mocks.credit.cancel).toHaveBeenCalledWith('e-1'));
  });
});

describe('the farmer\'s side', () => {
  const mine = { currency: 'INR', accounts: [{ person_id: 'u-1', provider_name: 'Test Provider', provider_type: 'INDIVIDUAL', provider_mobile: null, balance: 1500, promise_on: null, to_check: 1, entries: [line] }] };
  it('says wrong to a line, and "I paid" sends the amount', async () => {
    mocks.credit.mine.mockResolvedValue(mine); mocks.credit.answerEntry.mockResolvedValue(mine); mocks.credit.paid.mockResolvedValue(mine);
    show('/mine');
    fireEvent.click((await screen.findByText('farmServices.credit.wrong')).closest('button')!);
    await waitFor(() => expect(mocks.credit.answerEntry).toHaveBeenCalledWith('e-1', false));
    await waitFor(() => expect(button('farmServices.credit.iPaid').disabled).toBe(false));
    fireEvent.click(button('farmServices.credit.iPaid'));
    fireEvent.change(screen.getByLabelText('farmServices.credit.howMuch'), { target: { value: '400' } });
    fireEvent.click(button('farmServices.credit.sendPaid'));
    await waitFor(() => expect(mocks.credit.paid.mock.calls[0]?.[0]).toMatchObject({ person_id: 'u-1', amount: '400' }));
  });
});

describe('adding and removing a service', () => {
  it('adds a work with only a unit and a rate, and stays open for the next one', async () => {
    mocks.saveService.mockResolvedValue({});
    show('/provider/business/services/new');
    fireEvent.click(button('provider.catalogue.category.LAND_PREP'));
    fireEvent.click(button('provider.catalogue.category.ROTAVATOR'));
    expect(button('provider.services.addThis').disabled).toBe(true);
    fireEvent.click(button('provider.catalogue.unit.PER_ACRE'));
    fireEvent.change(screen.getByLabelText('provider.services.rateQuestion'), { target: { value: '900' } });
    fireEvent.click(button('provider.services.addThis'));
    await waitFor(() => expect(mocks.saveService).toHaveBeenCalledWith({ category_code: 'ROTAVATOR', title: 'provider.catalogue.category.ROTAVATOR', pricing_unit: 'PER_ACRE', base_rate: 900 }));
    expect(await screen.findByText('provider.services.addedMore')).not.toBeNull();
  });

  it('a work he has opens "change" and "remove"; removing asks once', async () => {
    mocks.setServiceStatus.mockResolvedValue({});
    show('/provider/business/services/new');
    fireEvent.click(button('provider.catalogue.category.LAND_PREP'));
    fireEvent.click(button('provider.catalogue.category.PLOUGHING'));
    expect(screen.queryByText('provider.services.changeRate')).not.toBeNull();
    fireEvent.click(button('provider.common.remove'));
    expect(mocks.setServiceStatus).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByText('provider.common.remove').at(-1)!);
    await waitFor(() => expect(mocks.setServiceStatus).toHaveBeenCalledWith('s-1', 'REMOVED'));
  });

  it('a work that is not in the list goes in under his own words, only where the server has a row for it', async () => {
    mocks.saveService.mockResolvedValue({});
    show('/provider/business/services/new');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'My craft' } });
    fireEvent.click(button('provider.services.ownTitle'));
    expect((screen.getByLabelText('provider.services.ownName') as HTMLInputElement).value).toBe('My craft');
    fireEvent.click(button('provider.catalogue.category.LAND_PREP'));
    fireEvent.click(button('provider.catalogue.unit.NEGOTIABLE'));
    fireEvent.click(button('provider.services.addThis'));
    await waitFor(() => expect(mocks.saveService).toHaveBeenCalledWith({ category_code: 'OTHER_LAND_PREP', title: 'My craft', pricing_unit: 'NEGOTIABLE', base_rate: null }));
    cleanup();
    mocks.catalogue.current = { ...catalogue, categories: catalogue.categories.filter((c) => !c.is_other) };
    show('/provider/business/services/new');
    expect(screen.queryByText('provider.services.ownTitle')).toBeNull();
  });
});
