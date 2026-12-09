import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getPayouts,
  markPayoutSent,
  rejectPayout,
  type Payout,
  type PayoutList,
} from '../../services/adminPayouts';
import { ApiError } from '../../services/api';
import { PayoutsPage } from './PayoutsPage';

vi.mock('../../services/adminPayouts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/adminPayouts')>();
  return { ...actual, getPayouts: vi.fn(), markPayoutSent: vi.fn(), rejectPayout: vi.fn() };
});

const payout = (over: Partial<Payout> = {}): Payout => ({
  id: 7,
  reference: 'payout-abc',
  interpreter_id: 3,
  interpreter_name: 'Joy Interpreter',
  amount: 30000,
  network: 'MTN',
  phone_number: '256771234567',
  status: 'pending',
  failure_reason: '',
  provider_ref: '',
  requested_at: '2026-12-01T09:00:00Z',
  settled_at: null,
  ...over,
});

const list = (results: Payout[], count = results.length, amount = 30000): PayoutList => ({
  summary: { pending_count: count, pending_amount: amount },
  results,
});

beforeEach(() => {
  vi.mocked(getPayouts)
    .mockReset()
    .mockResolvedValue(list([payout()]));
  vi.mocked(markPayoutSent)
    .mockReset()
    .mockResolvedValue(payout({ status: 'completed' }));
  vi.mocked(rejectPayout)
    .mockReset()
    .mockResolvedValue(payout({ status: 'failed' }));
});

describe('PayoutsPage', () => {
  it('lists waiting payouts with the number to send to and what is owed', async () => {
    render(<PayoutsPage />);

    const row = await screen.findByTestId('payout');
    expect(within(row).getByText('Joy Interpreter')).toBeInTheDocument();
    expect(within(row).getByText(/MTN Mobile Money \+256 771 234 567/)).toBeInTheDocument();
    expect(within(row).getByText('UGX 30,000')).toBeInTheDocument();
    expect(screen.getByTestId('payout-summary')).toHaveTextContent(
      '1 waiting, UGX 30,000 to send.',
    );
    expect(getPayouts).toHaveBeenCalledWith('pending');
  });

  it('says so when nothing is waiting', async () => {
    vi.mocked(getPayouts).mockResolvedValue(list([], 0, 0));
    render(<PayoutsPage />);

    expect(await screen.findByText('No payouts are waiting.')).toBeInTheDocument();
    expect(screen.getByTestId('payout-summary')).toHaveTextContent(
      'Nothing is waiting to be paid.',
    );
  });

  it('marks a payout sent with the transaction reference and reloads', async () => {
    const user = userEvent.setup();
    render(<PayoutsPage />);

    await user.click(
      within(await screen.findByTestId('payout')).getByRole('button', { name: 'Mark sent' }),
    );
    await user.type(screen.getByLabelText(/Transaction reference/), 'MTN-778899');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Mark sent' }));

    expect(markPayoutSent).toHaveBeenCalledWith(7, {
      sent_from: 'airtel_merchant',
      transfer_charge: 0,
      provider_ref: 'MTN-778899',
    });
    await waitFor(() => expect(getPayouts).toHaveBeenCalledTimes(2));
  });

  it('records the account it was sent from and the charge the interpreter bears', async () => {
    vi.mocked(getPayouts).mockResolvedValue(
      list([
        payout({
          method: 'bank',
          bank_details: 'Stanbic, Kampala Road: Joy Nakato, 9030012345678',
          network: '',
          phone_number: '',
          amount: 100000,
        }),
      ]),
    );
    const user = userEvent.setup();
    render(<PayoutsPage />);

    const row = await screen.findByTestId('payout');
    expect(within(row).getByText(/Bank: Stanbic, Kampala Road: Joy Nakato/)).toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: 'Mark sent' }));
    expect(screen.getByLabelText('Bank account')).toBeChecked(); // a bank payout: from the bank
    const charge = screen.getByLabelText(/Transfer charge/);
    await user.clear(charge);
    await user.type(charge, '1500');
    expect(screen.getByTestId('payout-receives')).toHaveTextContent(
      'The interpreter receives UGX 98,500.',
    );
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Mark sent' }));

    expect(markPayoutSent).toHaveBeenCalledWith(7, {
      sent_from: 'bank',
      transfer_charge: 1500,
      provider_ref: '',
    });
  });

  it('says where a sent payout went from and what it cost', async () => {
    vi.mocked(getPayouts).mockResolvedValue(
      list([
        payout({
          status: 'completed',
          settled_at: '2026-12-02T09:00:00Z',
          sent_from: 'airtel_merchant',
          transfer_charge: 500,
          provider_ref: 'TX1',
        }),
      ]),
    );
    render(<PayoutsPage />);

    expect(await screen.findByTestId('payout')).toHaveTextContent(
      /sent .* from the airtel merchant, charge UGX 500, ref TX1/,
    );
  });

  it('rejects a payout with a reason', async () => {
    const user = userEvent.setup();
    render(<PayoutsPage />);

    await user.click(
      within(await screen.findByTestId('payout')).getByRole('button', { name: 'Reject' }),
    );
    await user.type(screen.getByLabelText(/Reason/), 'Number not registered');
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Reject payout' }),
    );

    expect(rejectPayout).toHaveBeenCalledWith(7, 'Number not registered');
    await waitFor(() => expect(getPayouts).toHaveBeenCalledTimes(2));
  });

  it('shows the server message when a payout was already settled', async () => {
    vi.mocked(markPayoutSent).mockRejectedValue(
      new ApiError(400, 'This payout has already been settled.'),
    );
    const user = userEvent.setup();
    render(<PayoutsPage />);

    await user.click(
      within(await screen.findByTestId('payout')).getByRole('button', { name: 'Mark sent' }),
    );
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Mark sent' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('already been settled');
    expect(getPayouts).toHaveBeenCalledTimes(1);
  });

  it('sent and rejected payouts have no actions and show how they ended', async () => {
    vi.mocked(getPayouts).mockResolvedValue(
      list(
        [
          payout({
            id: 1,
            status: 'completed',
            provider_ref: 'MTN-1',
            settled_at: '2026-12-02T10:00:00Z',
          }),
          payout({ id: 2, status: 'failed', failure_reason: 'Number not registered' }),
        ],
        0,
        0,
      ),
    );
    const user = userEvent.setup();
    render(<PayoutsPage />);

    await user.click(screen.getByRole('button', { name: 'All' }));
    const rows = await screen.findAllByTestId('payout');

    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText(/sent .*ref MTN-1/)).toBeInTheDocument();
    expect(within(rows[1]).getByText(/rejected: Number not registered/)).toBeInTheDocument();
    for (const row of rows) expect(within(row).queryByRole('button')).not.toBeInTheDocument();
    expect(getPayouts).toHaveBeenCalledWith('all');
  });
});
