import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getMovements,
  getPool,
  recordTransfer,
  setOpeningBalance,
  type Pool,
} from '../../services/money';
import { downloadPdf } from '../../services/billing';
import { PoolPanel } from './PoolPanel';

vi.mock('../../services/billing', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/billing')>()),
  downloadPdf: vi.fn(),
}));

vi.mock('../../services/money', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/money')>()),
  getPool: vi.fn(),
  getMovements: vi.fn(),
  setOpeningBalance: vi.fn(),
  recordTransfer: vi.fn(),
}));

// The mockup's figures.
const part = (amount: number, count: number, accounts: string[]) => ({ amount, count, accounts });
const POOL: Pool = {
  as_of: '2026-12-24T09:00:00Z',
  month: '2026-12-01',
  months: ['2026-11-01', '2026-12-01'],
  accounts: [
    {
      account: 'bank',
      label: 'Bank account',
      balance: 4150000,
      opening_balance: { amount: 4000000, date: '2026-12-01' },
    },
    {
      account: 'airtel_merchant',
      label: 'Airtel merchant',
      balance: 1350000,
      opening_balance: null,
    },
  ],
  held: 5500000,
  opening_balances_set: false,
  whose: { interpreters: 3060000, deaf_users: 620000, signconnect: 1820000 },
  short_by: 0,
  payouts: {
    waiting_count: 3,
    waiting_people: 3,
    waiting_amount: 1060000,
    due: 3060000,
    keeps_after: 2440000,
    move_to_airtel: 1710000,
  },
  this_month: {
    from: '2026-12-01',
    to: '2026-12-31',
    money_in: 3630000,
    money_out: 2940000,
    invoice_payments: part(2480000, 6, ['Bank account']),
    topups: part(1150000, 38, ['Airtel merchant']),
    wht_withheld: 66000,
    interpreter_payouts: { ...part(2900000, 17, ['Airtel merchant']), people: 9 },
    refunds: part(40000, 1, ['Airtel merchant']),
    charges: part(0, 0, []),
  },
  balance_moved: { start: 4810000, end: 5500000 },
  certificates_due: 2,
  coming_in: {
    unpaid_invoices: 980000,
    unpaid_count: 1,
    interpreters_share: 700000,
    invoices: [
      {
        id: 41,
        institution: 'Getwell Hospital',
        number: 'SC-INV-2026-0041',
        label: 'Nov minutes',
        due_date: '2026-12-14',
        status: 'overdue',
        days_overdue: 10,
        amount: 980000,
        interpreters_share: 700000,
      },
    ],
  },
  interpreters: [
    {
      id: 1,
      name: 'Grace Namubiru',
      calls: 18,
      available: 640000,
      pending: 310000,
      paid_to: 'MTN MoMo ·· 4417',
    },
    { id: 2, name: 'Daniel Okello', calls: 15, available: 520000, pending: 0, paid_to: '' },
    {
      id: 3,
      name: 'Sarah Atim',
      calls: 12,
      available: 455000,
      pending: 240000,
      paid_to: 'MTN MoMo ·· 7781',
    },
    {
      id: 4,
      name: 'Peter Ssemwanga',
      calls: 9,
      available: 360000,
      pending: 195000,
      paid_to: 'Bank · Stanbic ·· 2208',
    },
    {
      id: 5,
      name: 'Joan Akello',
      calls: 7,
      available: 285000,
      pending: 150000,
      paid_to: 'Airtel Money ·· 5106',
    },
    { id: 6, name: 'Musa Kato', calls: 3, available: 100000, pending: 50000, paid_to: '' },
  ],
  share_sources: {
    plan_fees: 1045000,
    institution_minutes: 455000,
    institution_margin_percent: 15,
    deaf_calls: 320000,
  },
};

const show = () =>
  render(
    <MemoryRouter>
      <PoolPanel />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.mocked(getPool).mockReset().mockResolvedValue(POOL);
  vi.mocked(getMovements)
    .mockReset()
    .mockResolvedValue({
      accounts: POOL.accounts,
      movements: [
        {
          id: 1,
          account: 'airtel_merchant',
          account_label: 'Airtel merchant',
          kind: 'invoice_payment',
          kind_label: 'Invoice paid',
          amount: 300000,
          occurred_on: '2026-12-05',
          reference: 'AM-1',
          description: 'SC-INV-2026-0003, Demo Hospital',
          invoice_number: 'SC-INV-2026-0003',
          created_by_name: 'Ada',
        },
        {
          id: 2,
          account: 'bank',
          account_label: 'Bank account',
          kind: 'payout',
          kind_label: 'Payout sent',
          amount: -100000,
          occurred_on: '2026-12-06',
          reference: 'TX9',
          description: 'Payout, Joy',
          invoice_number: '',
          created_by_name: 'Ada',
        },
      ],
    });
  vi.mocked(setOpeningBalance).mockReset().mockResolvedValue({ accounts: [] });
  vi.mocked(recordTransfer).mockReset().mockResolvedValue({ accounts: [] });
});

describe('PoolPanel', () => {
  it('shows what the accounts hold and whose money it is, as in the mockup', async () => {
    show();

    expect(await screen.findByTestId('pool-held')).toHaveTextContent('UGX 5,500,000');
    expect(screen.getByTestId('pool-account-bank')).toHaveTextContent('4,150,000');
    expect(screen.getByTestId('pool-account-bank')).toHaveTextContent('From 4,000,000');
    expect(screen.getByTestId('pool-account-airtel_merchant')).toHaveTextContent(
      'No opening balance yet',
    );
    const whose = screen.getByTestId('pool-whose');
    expect(whose).toHaveTextContent('Owed to interpreters');
    expect(whose).toHaveTextContent('3,060,000 56%');
    expect(whose).toHaveTextContent('620,000 11%');
    expect(whose).toHaveTextContent('1,820,000 33%');
    expect(
      screen.getByRole('img', { name: /Pie chart: Owed to interpreters 56%/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Enter each account’s balance from its statement/)).toBeInTheDocument();
  });

  it('shows the payouts due, and when to move money into the Airtel merchant account', async () => {
    show();

    expect(await screen.findByTestId('pool-due')).toHaveTextContent('UGX 3,060,000');
    expect(screen.getByText(/Covered. After paying, the accounts keep/)).toHaveTextContent(
      '2,440,000',
    );
    expect(screen.getByText(/The Airtel merchant holds only/)).toHaveTextContent(
      'The Airtel merchant holds only 1,350,000. Move 1,710,000 into it from the bank before paying.',
    );
    expect(screen.getByRole('link', { name: 'Open Payouts' })).toHaveAttribute(
      'href',
      '/dashboard/admin/payouts',
    );
  });

  it('shows the month’s money in and out, how the balance moved, and the unpaid invoices', async () => {
    show();

    expect(await screen.findByText('Money in · December')).toBeInTheDocument();
    expect(screen.getByText('+3,630,000')).toBeInTheDocument();
    expect(screen.getByText('−2,940,000')).toBeInTheDocument();
    expect(screen.getByText(/66,000/).closest('div')).toHaveTextContent(
      '2 certificates still due.',
    );
    expect(screen.getByTestId('pool-moved')).toHaveTextContent('Held today5,500,000');
    const unpaid = screen.getByTestId('pool-unpaid');
    expect(unpaid).toHaveTextContent('Getwell Hospital');
    expect(unpaid).toHaveTextContent('Overdue 10 days');
    expect(unpaid).toHaveTextContent('700,000');
  });

  it('lists what each interpreter is owed, five at a time, with no pending column', async () => {
    const user = userEvent.setup();
    show();

    const table = await screen.findByTestId('pool-interpreters');
    expect(within(table).getByText('Grace Namubiru')).toBeInTheDocument();
    expect(within(table).queryByText('Musa Kato')).not.toBeInTheDocument();
    expect(within(table).getByText('Not set yet')).toBeInTheDocument();
    expect(within(table).queryByRole('columnheader', { name: 'Pending' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'With pending' })).not.toBeInTheDocument();
    await user.click(within(table).getByRole('button', { name: '1 more interpreter' }));
    expect(within(table).getByText('Musa Kato')).toBeInTheDocument();
  });

  it('says the interpreters were already paid for calls on unpaid invoices', async () => {
    show();
    expect(await screen.findByText('Already paid to interpreters')).toBeInTheDocument();
    expect(screen.getByText(/SignConnect is covering their share/)).toBeInTheDocument();
    expect(screen.queryByText(/14 days/)).not.toBeInTheDocument();
  });

  it('switches month and exports the month for the accountant', async () => {
    const user = userEvent.setup();
    show();

    await user.click(await screen.findByRole('button', { name: 'November' }));
    await waitFor(() => expect(getPool).toHaveBeenLastCalledWith('2026-11'));
    await user.click(screen.getByRole('button', { name: 'Export for accountant' }));
    expect(downloadPdf).toHaveBeenCalledWith(
      '/api/v1/billing/admin/money/export/?month=2026-12',
      'SignConnect-money-2026-12.xlsx',
    );
  });

  it('warns when the accounts hold less than is owed', async () => {
    vi.mocked(getPool).mockResolvedValue({ ...POOL, short_by: 250000, opening_balances_set: true });
    show();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The accounts hold UGX 250,000 less than is owed',
    );
    expect(screen.queryByText(/Not covered/)).not.toBeInTheDocument();
  });

  it('does not warn about a shortfall before the opening balances are entered', async () => {
    vi.mocked(getPool).mockResolvedValue({ ...POOL, short_by: 12000, opening_balances_set: false });
    show();

    await screen.findByTestId('pool-held');
    expect(screen.queryByText(/less than is owed/)).not.toBeInTheDocument();
  });

  it('sets an opening balance and reloads', async () => {
    const user = userEvent.setup();
    show();

    await user.click(
      within(await screen.findByTestId('pool-account-airtel_merchant')).getByRole('button', {
        name: 'Set opening balance',
      }),
    );
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Balance on the statement/), '1350000');
    await user.click(within(dialog).getByRole('button', { name: 'Save opening balance' }));

    expect(setOpeningBalance).toHaveBeenCalledWith(
      'airtel_merchant',
      1350000,
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    );
    await waitFor(() => expect(getPool).toHaveBeenCalledTimes(2));
  });

  it('records money moved from the bank to the Airtel merchant account', async () => {
    const user = userEvent.setup();
    show();

    await user.click(await screen.findByRole('button', { name: 'Move money' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByTestId('transfer-to')).toHaveTextContent('To the airtel merchant.');
    await user.type(within(dialog).getByLabelText(/Amount moved/), '1700000');
    const charge = within(dialog).getByLabelText(/Charge/);
    await user.clear(charge);
    await user.type(charge, '10000');
    await user.click(within(dialog).getByRole('button', { name: 'Record transfer' }));

    expect(recordTransfer).toHaveBeenCalledWith(
      expect.objectContaining({
        from_account: 'bank',
        to_account: 'airtel_merchant',
        amount: 1700000,
        charge: 10000,
      }),
    );
  });
});
