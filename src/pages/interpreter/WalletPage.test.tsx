import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getInterpreterWallet,
  type InterpreterTransaction,
  type InterpreterWallet,
} from '../../services/interpreterWallet';
import { ApiError } from '../../services/api';
import { getBankAccount, requestPayout, saveBankAccount } from '../../services/wallet';
import { InterpreterWalletPage } from './WalletPage';

// Keep the real helpers (date formatting); only the data source is replaced.
vi.mock('../../services/interpreterWallet', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/interpreterWallet')>()),
  getInterpreterWallet: vi.fn(),
}));

vi.mock('../../services/wallet', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/wallet')>()),
  requestPayout: vi.fn(),
  getBankAccount: vi.fn(),
  saveBankAccount: vi.fn(),
}));

const BANK = {
  bank_name: 'Stanbic',
  account_name: 'Joy Nakato',
  account_number: '9030012345678',
  branch: 'Kampala Road',
};

beforeEach(() => {
  vi.mocked(getBankAccount).mockReset().mockResolvedValue(null);
  vi.mocked(saveBankAccount).mockReset();
});

const WALLET: InterpreterWallet = {
  available: 27000,
  pending: 17000,
  waitDays: 14,
  total: 44000,
  payoutMethod: null,
  transactions: [],
};

const ACTIVITY: InterpreterTransaction[] = [
  {
    id: '1',
    title: 'Session payment',
    detail: 'Client: Acme Corp',
    date: '2026-10-10',
    amount: 120,
    kind: 'earning',
    status: 'Completed',
    icon: 'session',
  },
  {
    id: '2',
    title: 'Pending session payment',
    detail: 'Client: Global Health Org',
    date: '2026-10-09',
    amount: 85,
    kind: 'pending',
    status: 'Pending',
    icon: 'pending',
  },
  {
    id: '3',
    title: 'Withdrawal',
    detail: 'Mobile Money (**** 4821)',
    date: '2026-10-07',
    amount: -200,
    kind: 'withdrawal',
    status: 'Processing',
    icon: 'withdrawal',
  },
];

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/dashboard/interpreter/wallet']}>
      <Routes>
        <Route path="/dashboard/interpreter/wallet" element={<InterpreterWalletPage />} />
        <Route path="/dashboard/interpreter" element={<p>interpreter home</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe('InterpreterWalletPage', () => {
  beforeEach(() => {
    vi.mocked(getInterpreterWallet).mockReset();
    vi.mocked(requestPayout).mockReset();
  });

  it('shows the heading and goes back to the dashboard home', async () => {
    vi.mocked(getInterpreterWallet).mockResolvedValue(WALLET);
    renderPage();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Interpreter Wallet' }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /back/i }));
    expect(screen.getByText('interpreter home')).toBeInTheDocument();
  });

  it('shows the three totals, and when earnings can be withdrawn', async () => {
    vi.mocked(getInterpreterWallet).mockResolvedValue(WALLET);
    renderPage();

    expect(await screen.findByText('$ 27,000')).toBeInTheDocument();
    expect(screen.getByText('$ 17,000')).toBeInTheDocument();
    expect(screen.getByText('$ 44,000')).toBeInTheDocument();
    expect(screen.getByText('Available Balance')).toBeInTheDocument();
    expect(screen.getByText('Pending Earnings')).toBeInTheDocument();
    expect(screen.getByText('Total Earnings')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Earnings can be withdrawn 14 days after the call. For institution calls, the institution must also have paid its invoice.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('lists recent activity', async () => {
    vi.mocked(getInterpreterWallet).mockResolvedValue({ ...WALLET, transactions: ACTIVITY });
    renderPage();

    const activity = screen.getByRole('region', { name: 'Recent Activity' });
    expect(await within(activity).findAllByRole('listitem')).toHaveLength(3);
    expect(within(activity).getByText('Session payment')).toBeInTheDocument();
    expect(within(activity).getByText('- $200.00')).toBeInTheDocument();
  });

  it('shows only the chosen kind of transaction', async () => {
    vi.mocked(getInterpreterWallet).mockResolvedValue({ ...WALLET, transactions: ACTIVITY });
    renderPage();
    await screen.findByText('Session payment');

    await userEvent.click(screen.getByRole('button', { name: 'Withdrawals' }));

    expect(screen.getByRole('button', { name: 'Withdrawals' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText('Withdrawal')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });

  it('searches titles and details', async () => {
    vi.mocked(getInterpreterWallet).mockResolvedValue({ ...WALLET, transactions: ACTIVITY });
    renderPage();
    await screen.findByText('Session payment');

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search transactions' }), 'global');

    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText('Pending session payment')).toBeInTheDocument();
  });

  it('says when nothing matches, instead of claiming there is no history', async () => {
    vi.mocked(getInterpreterWallet).mockResolvedValue({ ...WALLET, transactions: ACTIVITY });
    renderPage();
    await screen.findByText('Session payment');

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search transactions' }), 'zzz');

    expect(screen.getByText('No transactions match your filter.')).toBeInTheDocument();
    expect(screen.queryByText('No transactions yet.')).not.toBeInTheDocument();
  });

  it('says when there is no activity yet', async () => {
    vi.mocked(getInterpreterWallet).mockResolvedValue(WALLET);
    renderPage();

    expect(await screen.findByText('No transactions yet.')).toBeInTheDocument();
  });

  // 👇 UPDATED TEST 👇
  it('shows dashes instead of inventing amounts when payments are not live', async () => {
    vi.mocked(getInterpreterWallet).mockResolvedValue(null);
    renderPage();

    // We removed the banner, so we just check that the 3 stat cards show dashes
    expect(await screen.findAllByText('—')).toHaveLength(3);
  });

  it('shows the payout method', async () => {
    vi.mocked(getInterpreterWallet).mockResolvedValue({
      ...WALLET,
      payoutMethod: { provider: 'Mobile Money (Airtel Money)', lastDigits: '4821', verified: true },
    });
    renderPage();

    expect(await screen.findByText('Mobile Money (Airtel Money)')).toBeInTheDocument();
    expect(screen.getByText('Verified')).toBeInTheDocument();
  });

  it('keeps withdrawals off while there is no wallet, and says why', async () => {
    vi.mocked(getInterpreterWallet).mockResolvedValue(null);
    renderPage();

    const withdraw = await screen.findByRole('button', { name: 'Withdraw funds' });
    const history = screen.getByRole('button', { name: 'View payout history' });
    expect(withdraw).toBeDisabled();
    expect(history).toBeDisabled();
    expect(withdraw).toHaveAccessibleDescription('Withdrawals open once your wallet has loaded.');
  });

  it('lets interpreters withdraw before online payments are live (an administrator sends it)', async () => {
    vi.mocked(getInterpreterWallet).mockResolvedValue({ ...WALLET, paymentsAvailable: false });
    renderPage();

    expect(await screen.findByRole('button', { name: 'Withdraw funds' })).toBeEnabled();
  });

  describe('with payments live', () => {
    const LIVE: InterpreterWallet = {
      ...WALLET,
      symbol: 'UGX',
      paymentsAvailable: true,
      transactions: [
        { ...ACTIVITY[0], amount: 30000 },
        { ...ACTIVITY[2], amount: -8000, title: 'Payout' },
      ],
    };

    it('shows shillings', async () => {
      vi.mocked(getInterpreterWallet).mockResolvedValue(LIVE);
      renderPage();

      expect(await screen.findByText('UGX 27,000')).toBeInTheDocument();
      expect(screen.getByText('+ UGX 30,000')).toBeInTheDocument();
      expect(screen.getByText('- UGX 8,000')).toBeInTheDocument();
    });

    it('opens the withdrawal form and asks for a payout', async () => {
      vi.mocked(getInterpreterWallet).mockResolvedValue(LIVE);
      vi.mocked(requestPayout).mockResolvedValue({} as never);
      renderPage();
      const user = userEvent.setup();

      await user.click(await screen.findByRole('button', { name: 'Withdraw funds' }));
      await user.type(screen.getByLabelText('Amount (UGX)'), '8000');
      await user.selectOptions(screen.getByLabelText('Mobile money network'), 'AIRTEL');
      await user.click(screen.getByRole('button', { name: 'Request payout' }));

      expect(requestPayout).toHaveBeenCalledWith({
        amount: 8000,
        network: 'AIRTEL',
        phone: '',
        method: 'mobile_money',
      });
      expect(await screen.findByText(/Payout requested/)).toBeInTheDocument();
      // The form closes and the wallet is read again, so the held money shows.
      expect(screen.queryByLabelText('Amount (UGX)')).not.toBeInTheDocument();
      await waitFor(() => expect(getInterpreterWallet).toHaveBeenCalledTimes(2));
    });

    it('sends one request however many times the button is pressed', async () => {
      vi.mocked(getInterpreterWallet).mockResolvedValue(LIVE);
      let finish: (value: never) => void = () => {};
      vi.mocked(requestPayout).mockReturnValue(new Promise((resolve) => (finish = resolve)));
      renderPage();
      const user = userEvent.setup();

      await user.click(await screen.findByRole('button', { name: 'Withdraw funds' }));
      await user.type(screen.getByLabelText('Amount (UGX)'), '8000');
      const submit = screen.getByRole('button', { name: 'Request payout' });
      await user.dblClick(submit);

      expect(requestPayout).toHaveBeenCalledTimes(1);
      finish({} as never);
    });

    it('says when there is not enough in the wallet, and keeps the form open', async () => {
      vi.mocked(getInterpreterWallet).mockResolvedValue(LIVE);
      vi.mocked(requestPayout).mockRejectedValue(
        new ApiError(400, 'You do not have enough in your wallet.'),
      );
      renderPage();
      const user = userEvent.setup();

      await user.click(await screen.findByRole('button', { name: 'Withdraw funds' }));
      await user.type(screen.getByLabelText('Amount (UGX)'), '900000');
      await user.click(screen.getByRole('button', { name: 'Request payout' }));

      expect(await screen.findByText('You do not have enough in your wallet.')).toBeInTheDocument();
      expect(screen.getByLabelText('Amount (UGX)')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Request payout' })).not.toBeDisabled();
    });

    it('shows only the payouts when asked for the payout history', async () => {
      vi.mocked(getInterpreterWallet).mockResolvedValue(LIVE);
      renderPage();
      const user = userEvent.setup();
      await screen.findByText('Session payment');

      await user.click(screen.getByRole('button', { name: 'View payout history' }));

      expect(screen.getAllByRole('listitem')).toHaveLength(1);
      expect(screen.getByText('Payout')).toBeInTheDocument();
    });

    it('sends a payout to the saved bank account', async () => {
      vi.mocked(getInterpreterWallet).mockResolvedValue(LIVE);
      vi.mocked(getBankAccount).mockResolvedValue(BANK);
      vi.mocked(requestPayout).mockResolvedValue({} as never);
      renderPage();
      const user = userEvent.setup();

      await user.click(await screen.findByRole('button', { name: 'Withdraw funds' }));
      await user.type(screen.getByLabelText('Amount (UGX)'), '20000');
      await user.click(screen.getByLabelText('Bank account'));
      expect(screen.queryByLabelText('Mobile money network')).not.toBeInTheDocument();
      expect(screen.getByTestId('mf-bank')).toHaveTextContent(
        'To Stanbic, Kampala Road: Joy Nakato, 9030012345678',
      );
      await user.click(screen.getByRole('button', { name: 'Request payout' }));

      expect(requestPayout).toHaveBeenCalledWith(
        expect.objectContaining({ amount: 20000, method: 'bank' }),
      );
    });

    it('asks for bank details before a bank payout', async () => {
      vi.mocked(getInterpreterWallet).mockResolvedValue(LIVE);
      renderPage();
      const user = userEvent.setup();

      await user.click(await screen.findByRole('button', { name: 'Withdraw funds' }));
      await user.type(screen.getByLabelText('Amount (UGX)'), '20000');
      await user.click(screen.getByLabelText('Bank account'));
      await user.click(screen.getByRole('button', { name: 'Request payout' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Add your bank details first.');
      expect(requestPayout).not.toHaveBeenCalled();
    });

    it('saves bank details for payouts', async () => {
      vi.mocked(getInterpreterWallet).mockResolvedValue(LIVE);
      vi.mocked(saveBankAccount).mockResolvedValue(BANK);
      renderPage();
      const user = userEvent.setup();

      expect(await screen.findByTestId('iw-bank-summary')).toHaveTextContent('None yet');
      await user.click(screen.getByRole('button', { name: 'Add bank details' }));
      await user.type(screen.getByLabelText('Bank'), BANK.bank_name);
      await user.type(screen.getByLabelText('Account name'), BANK.account_name);
      await user.type(screen.getByLabelText('Account number'), BANK.account_number);
      await user.type(screen.getByLabelText('Branch (optional)'), BANK.branch);
      await user.click(screen.getByRole('button', { name: 'Save bank details' }));

      expect(saveBankAccount).toHaveBeenCalledWith(BANK);
      expect(await screen.findByTestId('iw-bank-summary')).toHaveTextContent(
        'Stanbic, Kampala Road: Joy Nakato, 9030012345678',
      );
    });
  });

  it('says so when the wallet cannot be loaded', async () => {
    vi.mocked(getInterpreterWallet).mockRejectedValue(new Error('Failed to fetch'));
    renderPage();

    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
