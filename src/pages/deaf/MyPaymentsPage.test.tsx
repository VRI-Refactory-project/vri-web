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
import { MyPaymentsPage } from './MyPaymentsPage';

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
  provider: 'MTN',
  amount: 25000,
  status: 'successful',
  ...over,
});

const payments = (over: Partial<PaymentsData> = {}): PaymentsData => ({
  currency: 'UGX',
  free_minutes: 10,
  trial_calls_left: 3,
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
    row({ id: 1 }),
    row({
      id: 2,
      description: 'Bank & Financial Support Call',
      duration_minutes: 18,
      provider: 'AIRTEL',
      amount: 15000,
    }),
    row({
      id: 3,
      description: 'University Lecture Relay',
      duration_minutes: 4,
      provider: '',
      amount: 0,
      status: 'free',
    }),
    row({
      id: 4,
      description: 'Customer Care Relay',
      duration_minutes: 12,
      provider: 'AIRTEL',
      amount: 10000,
      status: 'failed',
    }),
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
function server(initial: PaymentMethod[] = [mtn, airtel], data: PaymentsData = payments()) {
  let methods = [...initial];
  mocks.api.mockImplementation((path: string, init?: { method?: string; body?: string }) => {
    const verb = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(init.body) : {};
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
  it('shows the totals from the server', async () => {
    server();
    render(<MyPaymentsPage />);
    expect(await screen.findByText('Total Spent')).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText('UGX 40,000').length).toBeGreaterThan(0));
    expect(screen.getByText('Completed Sessions').parentElement).toHaveTextContent('4');
    expect(screen.getByText('Total Spent This Month')).toBeTruthy();
    expect(screen.getByText('Medical · 63% · UGX 25,000')).toBeTruthy();
    expect(screen.getByText('Legal · 38% · UGX 15,000')).toBeTruthy();
    expect(screen.getByRole('img', { name: /Medical 63%, Legal 38%/ })).toBeTruthy();
  });

  it('shows the price per minute and the free trial calls left', async () => {
    server(undefined, payments({ free_minutes: 10, trial_calls_left: 3, rate_per_minute: 400 }));
    render(<MyPaymentsPage />);
    expect(await screen.findByText('UGX 400')).toBeTruthy();
    expect(screen.getByText('Price per minute')).toBeTruthy();
    expect(screen.getByText('Free trial calls left')).toBeTruthy();
    expect(screen.getByText('The first 10 minutes of each are free')).toBeTruthy();
  });

  it('says every minute is charged once the free trial calls are used up', async () => {
    server(undefined, payments({ trial_calls_left: 0 }));
    render(<MyPaymentsPage />);
    expect(await screen.findByText('Every minute is charged at your rate')).toBeTruthy();
  });

  it('says how billing works, using the free minutes the server gives', async () => {
    server(undefined, payments({ free_minutes: 10 }));
    render(<MyPaymentsPage />);
    expect(
      await screen.findByText('Free trial calls cover the first 10 mins of each call'),
    ).toBeTruthy();
  });

  it('lists the saved numbers with the selected one marked', async () => {
    server();
    render(<MyPaymentsPage />);
    const selected = await screen.findByRole('radio', { name: /MTN Mobile Money \+256 77/ });
    expect(selected).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: /Airtel Money/ })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  it('selects another number', async () => {
    const user = userEvent.setup();
    server();
    render(<MyPaymentsPage />);
    await user.click(await screen.findByRole('radio', { name: /Airtel Money/ }));
    await waitFor(() =>
      expect(screen.getByRole('radio', { name: /Airtel Money/ })).toHaveAttribute(
        'aria-checked',
        'true',
      ),
    );
    expect(JSON.parse(calls('PATCH')[0][1].body)).toEqual({ is_selected: true });
  });

  it('adds a number', async () => {
    const user = userEvent.setup();
    server([]);
    render(<MyPaymentsPage />);
    await screen.findByText(/No numbers saved yet/);
    await user.click(screen.getByRole('button', { name: /add number/i }));
    await user.selectOptions(screen.getByLabelText('Network'), 'AIRTEL');
    await user.type(screen.getByLabelText('Mobile money number'), '0781234999');
    await user.click(screen.getByRole('button', { name: /save number/i }));
    expect(await screen.findByText('+256 78• ••• 999')).toBeTruthy();
    expect(JSON.parse(calls('POST')[0][1].body)).toEqual({
      network: 'AIRTEL',
      phone_number: '0781234999',
    });
  });

  it('asks for the number before saving a new one', async () => {
    const user = userEvent.setup();
    server([]);
    render(<MyPaymentsPage />);
    await screen.findByText(/No numbers saved yet/);
    await user.click(screen.getByRole('button', { name: /add number/i }));
    await user.click(screen.getByRole('button', { name: /save number/i }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter the mobile money number.');
    expect(calls('POST')).toHaveLength(0);
  });

  it('edits only what changed', async () => {
    const user = userEvent.setup();
    server();
    render(<MyPaymentsPage />);
    await user.click(await screen.findByRole('button', { name: /edit airtel money/i }));
    await user.selectOptions(screen.getByLabelText('Network'), 'MTN');
    await user.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() => expect(calls('PATCH')).toHaveLength(1));
    expect(JSON.parse(calls('PATCH')[0][1].body)).toEqual({ network: 'MTN' });
  });

  it('removes a number only after a second press', async () => {
    const user = userEvent.setup();
    server();
    render(<MyPaymentsPage />);
    await user.click(await screen.findByRole('button', { name: /edit airtel money/i }));
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(calls('DELETE')).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Yes, remove it' }));
    await waitFor(() => expect(screen.queryByRole('radio', { name: /Airtel Money/ })).toBeNull());
    expect(calls('DELETE')).toHaveLength(1);
  });

  it('shows the server’s reason when a number is refused', async () => {
    const user = userEvent.setup();
    server();
    render(<MyPaymentsPage />);
    await screen.findByText('Total Spent');
    const { ApiError } = await import('../../services/api');
    mocks.api.mockImplementation((path: string, init?: { method?: string }) =>
      init?.method === 'POST'
        ? Promise.reject(new ApiError(400, 'You have already saved this number.'))
        : Promise.resolve(path.includes('payments') ? payments() : [mtn, airtel]),
    );
    await user.click(screen.getByRole('button', { name: /add number/i }));
    await user.type(screen.getByLabelText('Mobile money number'), '0771234482');
    await user.click(screen.getByRole('button', { name: /save number/i }));
    expect(await screen.findByText('You have already saved this number.')).toBeTruthy();
  });

  describe('history', () => {
    const table = async () => within(await screen.findByRole('table'));

    it('shows every session with its amount and status', async () => {
      server();
      render(<MyPaymentsPage />);
      const t = await table();
      expect(t.getByText('Medical Consultation Interpretation')).toBeTruthy();
      expect(t.getByText('25 mins')).toBeTruthy();
      expect(t.getAllByText('Successful')).toHaveLength(2);
      expect(t.getByText('Free Session')).toBeTruthy();
      expect(t.getByText('Failed')).toBeTruthy();
      expect(t.getByText('UGX 0')).toBeTruthy();
    });

    it('filters by status', async () => {
      const user = userEvent.setup();
      server();
      render(<MyPaymentsPage />);
      await table();
      await user.click(screen.getByRole('button', { name: 'Failed' }));
      const t = await table();
      expect(t.getByText('Customer Care Relay')).toBeTruthy();
      expect(t.queryByText('University Lecture Relay')).toBeNull();
      await user.click(screen.getByRole('button', { name: 'Refunded' }));
      expect(screen.getByText(/Nothing matches/)).toBeTruthy();
    });

    it('searches by description or provider', async () => {
      const user = userEvent.setup();
      server();
      render(<MyPaymentsPage />);
      await table();
      await user.type(screen.getByRole('searchbox'), 'airtel');
      const t = await table();
      expect(t.getByText('Bank & Financial Support Call')).toBeTruthy();
      expect(t.getByText('Customer Care Relay')).toBeTruthy();
      expect(t.queryByText('Medical Consultation Interpretation')).toBeNull();
    });

    describe('pages of 7', () => {
      const many = (n: number) =>
        payments({
          history: Array.from({ length: n }, (_, i) =>
            row({ id: i + 1, description: `Session ${i + 1}` }),
          ),
        });

      it('shows 7 rows at a time and numbers them across pages', async () => {
        const user = userEvent.setup();
        server([mtn], many(15));
        render(<MyPaymentsPage />);
        const t = await table();
        expect(t.getAllByRole('row')).toHaveLength(8); // header + 7
        expect(screen.getByText('Showing 1–7 of 15')).toBeTruthy();
        await user.click(screen.getByRole('button', { name: 'Next' }));
        expect(screen.getByText('Showing 8–14 of 15')).toBeTruthy();
        expect(screen.getByText('Session 8')).toBeTruthy();
        expect(screen.getByText('8.')).toBeTruthy();
        await user.click(screen.getByRole('button', { name: 'Page 3' }));
        expect(screen.getByText('Showing 15–15 of 15')).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
      });

      it('goes back to page 1 when the filter changes', async () => {
        const user = userEvent.setup();
        server([mtn], many(15));
        render(<MyPaymentsPage />);
        await table();
        await user.click(screen.getByRole('button', { name: 'Page 2' }));
        await user.click(screen.getByRole('button', { name: 'Successful' }));
        expect(screen.getByText('Showing 1–7 of 15')).toBeTruthy();
      });

      it('shows no page buttons when everything fits on one page', async () => {
        server([mtn], many(7));
        render(<MyPaymentsPage />);
        await table();
        expect(screen.getByText('Showing 1–7 of 7')).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
      });
    });

    it('says so when there are no sessions yet', async () => {
      server([mtn], payments({ history: [] }));
      render(<MyPaymentsPage />);
      expect(await screen.findByText(/No sessions yet/)).toBeTruthy();
    });

    it('shows a session that has not been billed without making up an amount', async () => {
      server(
        [mtn],
        payments({ history: [row({ amount: null, status: 'unbilled', provider: '' })] }),
      );
      render(<MyPaymentsPage />);
      const t = await table();
      expect(t.getByText('Not billed yet')).toBeTruthy();
      expect(t.queryByText(/UGX/)).toBeNull();
    });
  });

  it('shows the error when the payments cannot be loaded', async () => {
    const { ApiError } = await import('../../services/api');
    mocks.api.mockImplementation((path: string) =>
      path.includes('payments')
        ? Promise.reject(new ApiError(500, 'Something went wrong.'))
        : Promise.resolve([]),
    );
    render(<MyPaymentsPage />);
    expect(await screen.findByText('Something went wrong.')).toBeTruthy();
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
