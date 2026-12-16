import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  pageList,
  paginate,
  type PaymentMethod,
  type PaymentRow,
  type PaymentsData,
} from '../../services/payments';
import { spendByDay } from '../../features/payments/walletRows';
import { ApiError } from '../../services/api';
import type { ApiWallet, ApiWalletEntry } from '../../services/wallet';
import { MemoryRouter } from 'react-router-dom';
import { MyPaymentsPage } from './MyPaymentsPage';

const renderPage = (path = '/dashboard/deaf/payments') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <MyPaymentsPage />
    </MemoryRouter>,
  );

const mocks = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock('../../services/api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  api: mocks.api,
}));

const row = (over: Partial<PaymentRow>): PaymentRow => ({
  id: 1,
  description: 'Medical Consultation Interpretation',
  date: '2026-11-30T10:00:00Z',
  duration_minutes: 25,
  category: 'MEDICAL',
  category_label: 'Medical',
  provider: '',
  amount: 10000,
  status: 'successful',
  free_minutes: 0,
  ...over,
});

const payments = (over: Partial<PaymentsData> = {}): PaymentsData => ({
  currency: 'UGX',
  free_minutes: 10,
  trial_calls_left: 5,
  rate_per_minute: 400,
  summary: {
    total_spent: 40000,
    spent_this_month: 40000,
    completed_sessions: 4,
    by_category: [
      { category: 'MEDICAL', label: 'Medical', amount: 25000 },
      { category: 'LEGAL', label: 'Legal', amount: 15000 },
    ],
  },
  history: [
    row({
      id: 3,
      description: 'University Lecture Relay',
      duration_minutes: 4,
      amount: 0,
      status: 'free',
    }),
  ],
  ...over,
});

const entry = (over: Partial<ApiWalletEntry>): ApiWalletEntry => ({
  id: 1,
  reference: 'ref-1',
  kind: 'topup',
  status: 'completed',
  amount: 20000,
  currency: 'UGX',
  description: '',
  failure_reason: '',
  network: 'MTN',
  phone_ending: '4821',
  created_at: '2026-11-28T09:00:00Z',
  completed_at: '2026-11-28T09:01:00Z',
  ...over,
});

const wallet = (over: Partial<ApiWallet> = {}): ApiWallet => ({
  currency: 'UGX',
  payments_available: true,
  available: 12000,
  pending: 0,
  rate_per_minute: 400,
  minimum_to_start: 6000,
  minutes_available: 30,
  trial_calls_left: 3,
  free_minutes: 10,
  transactions: [
    entry({
      id: 3,
      kind: 'session_charge',
      amount: -12000,
      description: 'Call: 30 min',
      created_at: '2026-11-29T10:00:00Z',
    }),
    entry({
      id: 2,
      kind: 'payout',
      status: 'pending',
      amount: -8000,
      network: 'AIRTEL',
      phone_ending: '1930',
      created_at: '2026-11-27T10:00:00Z',
    }),
    entry({ id: 1 }),
  ],
  ...over,
});

const mtn: PaymentMethod = {
  id: 1,
  network: 'MTN',
  phone_masked: '+256 77• ••• 482',
  is_selected: true,
};
const airtel: PaymentMethod = {
  id: 2,
  network: 'AIRTEL',
  phone_masked: '+256 70• ••• 914',
  is_selected: false,
};

/** A fake server: GET payments, and the saved numbers behave like the real thing. */
function server(
  initial: PaymentMethod[] = [mtn, airtel],
  data: PaymentsData = payments(),
  walletData: ApiWallet | null = wallet(),
) {
  let methods = [...initial];
  mocks.api.mockImplementation((path: string, init?: { method?: string; body?: string }) => {
    const verb = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(init.body) : {};
    if (path === '/api/v1/wallet/') {
      if (walletData === null) return Promise.reject(new ApiError(503, 'Not available'));
      return Promise.resolve(walletData);
    }
    if (path === '/api/v1/wallet/topups/' && verb === 'POST')
      return Promise.resolve(
        entry({ id: 50, kind: 'topup', status: 'pending', reference: 'top-50' }),
      );
    if (path === '/api/v1/wallet/topups/top-50/')
      return Promise.resolve(
        entry({ id: 50, kind: 'topup', status: 'completed', reference: 'top-50' }),
      );
    if (path === '/api/v1/wallet/payouts/' && verb === 'POST')
      return Promise.resolve(
        entry({ id: 51, kind: 'payout', status: 'pending', amount: -body.amount }),
      );
    if (path === '/api/v1/wallet/payments/') return Promise.resolve(data);
    if (path === '/api/v1/wallet/methods/' && verb === 'GET') return Promise.resolve(methods);
    if (path === '/api/v1/wallet/methods/' && verb === 'POST') {
      const made: PaymentMethod = {
        id: 9,
        network: body.network,
        phone_masked: '+256 78• ••• 999',
        is_selected: methods.length === 0,
      };
      methods = [...methods, made];
      return Promise.resolve(made);
    }
    const id = Number(path.split('/').at(-2));
    if (verb === 'DELETE') {
      methods = methods.filter((m) => m.id !== id);
      return Promise.resolve(undefined);
    }
    if (verb === 'PATCH') {
      methods = methods.map((m) => ({
        ...m,
        ...(m.id === id && body.network ? { network: body.network } : {}),
        ...(body.is_selected ? { is_selected: m.id === id } : {}),
      }));
      return Promise.resolve(methods.find((m) => m.id === id));
    }
    return Promise.reject(new Error(`unexpected ${verb} ${path}`));
  });
}

const calls = (verb: string) =>
  mocks.api.mock.calls.filter(([, init]) => (init?.method ?? 'GET') === verb);

beforeEach(() => {
  mocks.api.mockReset();
});
afterEach(cleanup);

describe('My Payments page', () => {
  it('shows the wallet as minutes, not money, with the price and what is left', async () => {
    server();
    renderPage();
    expect(await screen.findByText('Minutes available')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('30')).toBeTruthy());
    expect(screen.getByText('30').parentElement).toHaveTextContent('30 minutes');
    // The balance in shillings is not shown anywhere.
    expect(screen.queryByText('UGX 12,000')).toBeNull();
    expect(screen.getByText('UGX 400 / minute')).toBeTruthy();
    expect(screen.getByText('Requires min. UGX 6,000 to start calls')).toBeTruthy();
    // UGX 12,000 left of the UGX 20,000 added.
    expect(screen.getByText('60% of the minutes you added are left')).toBeTruthy();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '60');
    expect(
      screen.getByText(/3 free trial calls left. Each starts with 10 free minutes/),
    ).toBeTruthy();
    expect(screen.queryByText(/You need at least/)).toBeNull();
  });

  it('explains the minimum to start a call when the info button is pressed', async () => {
    const user = userEvent.setup();
    server();
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: 'About the minimum to start a call' }),
    );
    expect(screen.getByText(/holds at least 15 minutes/)).toBeTruthy();
  });

  it('says how much is on hold for a withdrawal', async () => {
    server(undefined, undefined, wallet({ pending: 5000 }));
    renderPage();
    expect(await screen.findByText('UGX 5,000 pending withdrawal')).toBeTruthy();
  });

  it('warns when the trial is used up and the wallet is below the minimum', async () => {
    server(
      undefined,
      undefined,
      wallet({ available: 4000, minutes_available: 10, trial_calls_left: 0 }),
    );
    renderPage();
    expect(await screen.findByText(/You need at least UGX 6,000 \(15 minutes\)/)).toBeTruthy();
  });

  it('does not warn during the free trial calls, even with an empty wallet', async () => {
    server(undefined, undefined, wallet({ available: 0, minutes_available: 0 }));
    renderPage();
    await screen.findByText('Minutes available');
    expect(screen.queryByText(/You need at least/)).toBeNull();
  });

  it('switches the buttons off while payments are not available', async () => {
    server(undefined, undefined, null);
    renderPage();
    expect(await screen.findByText('Adding money is not available yet.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Add money/ })).toBeDisabled();
  });

  it('shows the totals from the server', async () => {
    server();
    renderPage();
    expect(await screen.findByText('Total Spent')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('UGX 40,000')).toBeTruthy());
    // UGX 40,000 at UGX 400 a minute.
    expect(screen.getByText('This Month · 100 minutes of calls')).toBeTruthy();
    expect(screen.getByText('Completed Sessions').closest('section')).toHaveTextContent('4');
  });

  it('explains the price and rules, using the numbers the server gives', async () => {
    const user = userEvent.setup();
    server(undefined, payments({ free_minutes: 8, trial_calls_left: 2, rate_per_minute: 500 }));
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Pricing & Rules' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Pricing & Rules' }));
    expect(
      dialog.getByText('You have 2 free trial calls left, each starting with 8 free minutes'),
    ).toBeTruthy();
    expect(dialog.getByText(/Calls cost UGX 500 a minute, rounded up/)).toBeTruthy();
    expect(dialog.getByText('Unused money can be withdrawn.')).toBeTruthy();
    await user.click(dialog.getByRole('button', { name: 'Got it' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('explains how it works in minutes', async () => {
    const user = userEvent.setup();
    server();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'How It Works' }));
    const dialog = within(screen.getByRole('dialog', { name: 'How It Works' }));
    expect(dialog.getByText(/turns that money into minutes of calls/)).toBeTruthy();
    expect(dialog.getByText(/at least 15 minutes/)).toBeTruthy();
  });

  it('has no automatic-charge agreement or amount owed any more', async () => {
    server();
    renderPage();
    await screen.findByText('Minutes available');
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Pay now' })).toBeNull();
  });

  describe('transactions', () => {
    const table = async () => within(await screen.findByRole('table'));

    it('lists top-ups, calls, free trial calls and withdrawals with their status', async () => {
      server();
      renderPage();
      const t = await table();
      expect(t.getByText('Top-up (MTN ••• 4821)')).toBeTruthy();
      expect(t.getByText('+UGX 20,000')).toBeTruthy();
      expect(t.getByText('Call: 30 min')).toBeTruthy();
      expect(t.getByText('-UGX 12,000')).toBeTruthy();
      expect(t.getByText('Free trial call, 4 min')).toBeTruthy();
      expect(t.getByText('Withdrawal (Airtel ••• 1930)')).toBeTruthy();
      expect(t.getByText('Waiting for approval')).toBeTruthy();
      expect(t.getByText('Free')).toBeTruthy();
    });

    it('filters money in, calls, withdrawals and pending', async () => {
      const user = userEvent.setup();
      server();
      renderPage();
      await table();
      await user.click(screen.getByRole('button', { name: 'Money In' }));
      expect((await table()).getAllByRole('row')).toHaveLength(2);
      await user.click(screen.getByRole('button', { name: 'Calls' }));
      expect((await table()).getAllByRole('row')).toHaveLength(3); // the paid call and the free call
      await user.click(screen.getByRole('button', { name: 'Withdrawals' }));
      expect((await table()).getByText('Withdrawal (Airtel ••• 1930)')).toBeTruthy();
      await user.click(screen.getByRole('button', { name: 'Pending' }));
      expect((await table()).getByText('Waiting for approval')).toBeTruthy();
      await user.click(screen.getByRole('button', { name: 'Filter by status' }));
      await user.click(screen.getByRole('button', { name: 'Failed' }));
      expect(screen.getByText(/Nothing matches/)).toBeTruthy();
    });

    it('opens a receipt for a row', async () => {
      const user = userEvent.setup();
      server();
      renderPage();
      await table();
      await user.click(screen.getByRole('button', { name: 'View receipt: Call: 30 min' }));
      const receipt = within(screen.getByRole('dialog', { name: 'Receipt' }));
      expect(receipt.getByText('Call: 30 min')).toBeTruthy();
      expect(receipt.getByText('-UGX 12,000')).toBeTruthy();
      expect(receipt.getByText('Completed')).toBeTruthy();
      expect(receipt.getByText('ref-1')).toBeTruthy();
      // Two buttons are called Close: the X in the corner and the one at the bottom.
      await user.click(receipt.getByText('Close'));
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('searches the words shown in a row', async () => {
      const user = userEvent.setup();
      server();
      renderPage();
      await table();
      await user.type(screen.getByRole('searchbox'), 'airtel');
      const t = await table();
      expect(t.getByText('Withdrawal (Airtel ••• 1930)')).toBeTruthy();
      expect(t.queryByText('Call: 30 min')).toBeNull();
    });

    it('shows 7 rows at a time', async () => {
      const user = userEvent.setup();
      const many = Array.from({ length: 15 }, (_, i) =>
        entry({
          id: i + 1,
          description: `Call ${i + 1}`,
          kind: 'session_charge',
          amount: -400,
          created_at: `2026-11-${String(10 + i).padStart(2, '0')}T10:00:00Z`,
        }),
      );
      server(undefined, payments({ history: [] }), wallet({ transactions: many }));
      renderPage();
      const t = await table();
      expect(t.getAllByRole('row')).toHaveLength(8);
      expect(screen.getByText('Showing 1–7 of 15 transactions')).toBeTruthy();
      await user.click(screen.getByRole('button', { name: 'Next' }));
      expect(screen.getByText('Showing 8–14 of 15 transactions')).toBeTruthy();
    });

    it('says so when there is nothing yet', async () => {
      server(undefined, payments({ history: [] }), wallet({ transactions: [] }));
      renderPage();
      expect(await screen.findByText(/No payments yet/)).toBeTruthy();
    });
  });

  describe('adding money', () => {
    it('opens the add-money window straight away when Home sent the person here to top up', async () => {
      server();
      renderPage('/dashboard/deaf/payments?topup=1');
      expect(await screen.findByText('How much do you want to add?')).toBeTruthy();
      expect(screen.getByText('Step 1 of 3')).toBeTruthy();
    });

    it('does not open it on a normal visit', async () => {
      server();
      renderPage();
      await screen.findByText('Minutes available');
      await waitFor(() => expect(screen.getByRole('button', { name: /Add money/ })).toBeEnabled());
      expect(screen.queryByText('How much do you want to add?')).toBeNull();
    });

    it('takes the amount and number, then waits for the phone and shows the new balance', async () => {
      const user = userEvent.setup();
      server();
      renderPage();
      await user.click(await screen.findByRole('button', { name: /Add money/ }));
      expect(screen.getByText('Step 1 of 3')).toBeTruthy();
      await user.click(screen.getByRole('button', { name: 'UGX 50,000' }));
      expect(screen.getByText('That is about 125 minutes of calls.')).toBeTruthy();
      await user.click(screen.getByRole('button', { name: 'Continue' }));
      expect(screen.getByText('Check and pay')).toBeTruthy();
      expect(screen.getByText('The number on your account')).toBeTruthy();
      await user.click(screen.getByRole('button', { name: 'Pay UGX 50,000' }));
      const sent = calls('POST').find(([path]) => path === '/api/v1/wallet/topups/');
      expect(JSON.parse(sent![1].body)).toEqual({ amount: 50000, network: 'MTN' });
      expect(await screen.findByText(/Check your phone and approve/)).toBeTruthy();
      expect(
        await screen.findByText('UGX 50,000 added.', undefined, { timeout: 6000 }),
      ).toBeTruthy();
      expect(screen.getByText('Your new balance is UGX 62,000.')).toBeTruthy();
    }, 15000);

    it('refuses an amount under UGX 1,000', async () => {
      const user = userEvent.setup();
      server();
      renderPage();
      await user.click(await screen.findByRole('button', { name: /Add money/ }));
      const box = screen.getByLabelText('Amount (UGX)');
      await user.clear(box);
      await user.type(box, '500');
      await user.click(screen.getByRole('button', { name: 'Continue' }));
      expect(screen.getByRole('alert')).toHaveTextContent('The smallest amount is UGX 1,000.');
    });
  });

  describe('withdrawing', () => {
    it('asks for the money, and says it is on hold', async () => {
      const user = userEvent.setup();
      server();
      renderPage();
      await user.click(await screen.findByRole('button', { name: 'Withdraw' }));
      expect(screen.getByText('You can withdraw up to UGX 12,000.')).toBeTruthy();
      await user.click(screen.getByRole('button', { name: 'Withdraw everything' }));
      await user.click(screen.getByRole('button', { name: 'Continue' }));
      await user.click(screen.getByRole('button', { name: 'Request withdrawal' }));
      expect(await screen.findByText('UGX 12,000 is on hold until it is sent.')).toBeTruthy();
      const sent = calls('POST').find(([path]) => path === '/api/v1/wallet/payouts/');
      expect(JSON.parse(sent![1].body)).toEqual({ amount: 12000, network: 'MTN' });
    });

    it('does not let the person ask for more than they have', async () => {
      const user = userEvent.setup();
      server();
      renderPage();
      await user.click(await screen.findByRole('button', { name: 'Withdraw' }));
      await user.type(screen.getByLabelText('Amount (UGX)'), '20000');
      await user.click(screen.getByRole('button', { name: 'Continue' }));
      expect(screen.getByRole('alert')).toHaveTextContent('You can take out up to UGX 12,000.');
      expect(calls('POST')).toHaveLength(0);
    });
  });

  it('shows the error when the payments cannot be loaded', async () => {
    const { ApiError } = await import('../../services/api');
    mocks.api.mockImplementation((path: string) =>
      path.includes('payments')
        ? Promise.reject(new ApiError(500, 'Something went wrong.'))
        : Promise.resolve([]),
    );
    renderPage();
    expect(await screen.findByText('Something went wrong.')).toBeTruthy();
  });
});

describe('spendByDay', () => {
  const now = new Date(2026, 10, 15, 12);
  const charge = (day: number, amount: number, over: Partial<ApiWalletEntry> = {}) =>
    entry({
      kind: 'session_charge',
      amount: -amount,
      created_at: new Date(2026, 10, day, 10).toISOString(),
      ...over,
    });

  it('adds up what was spent each day of this month, up to today', () => {
    const days = spendByDay([charge(3, 1200), charge(3, 400), charge(10, 2400)], now);
    expect(days).toHaveLength(15);
    expect(days[1]).toBe(0);
    expect(days[2]).toBe(1600);
    expect(days[9]).toBe(4000);
    expect(days[14]).toBe(4000);
  });

  it('leaves out other months, top-ups, withdrawals and failed charges', () => {
    const days = spendByDay(
      [
        entry({
          created_at: new Date(2026, 9, 31, 10).toISOString(),
          amount: -400,
          kind: 'session_charge',
        }),
        entry({ kind: 'topup', created_at: new Date(2026, 10, 5, 10).toISOString() }),
        entry({
          kind: 'payout',
          amount: -5000,
          created_at: new Date(2026, 10, 5, 10).toISOString(),
        }),
        charge(6, 800, { status: 'failed' }),
      ],
      now,
    );
    expect(days.every((d) => d === 0)).toBe(true);
  });
});

describe('paging helpers', () => {
  it('brings a page number back into range', () => {
    const items = Array.from({ length: 15 }, (_, i) => i);
    expect(paginate(items, 99).page).toBe(3);
    expect(paginate(items, 0).page).toBe(1);
    expect(paginate([], 1)).toMatchObject({ page: 1, pages: 1, items: [] });
  });

  it('shows every page number when there are few, and gaps when there are many', () => {
    expect(pageList(1, 3)).toEqual([1, 2, 3]);
    expect(pageList(1, 12)).toEqual([1, 2, 'gap', 12]);
    expect(pageList(6, 12)).toEqual([1, 'gap', 5, 6, 7, 'gap', 12]);
    expect(pageList(12, 12)).toEqual([1, 'gap', 11, 12]);
    expect(pageList(3, 12)).toEqual([1, 2, 3, 4, 'gap', 12]);
  });
});
