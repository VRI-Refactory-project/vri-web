import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { creditMinutes, getOverview, type Overview } from '../../services/money';
import { OverviewPanel } from './OverviewPanel';

vi.mock('../../services/money', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/money')>()),
  getOverview: vi.fn(),
  creditMinutes: vi.fn(),
}));

const OVERVIEW: Overview = {
  institutions: [
    {
      id: 4,
      name: 'Demo Hospital',
      plan: 'Standard',
      used: 180,
      included: 150,
      credited: 5,
      extra: 25,
      owed: 177000,
      unpaid_count: 1,
      overdue: true,
      paused: false,
      last_paid: '2026-12-02T06:00:00Z',
    },
  ],
  revenue: [
    { month: '2026-11-01', invoiced: 0, paid: 0, deaf_calls: 0 },
    { month: '2026-12-01', invoiced: 376600, paid: 64900, deaf_calls: 12000 },
  ],
  credits: [
    {
      id: 1,
      institution: 'Demo Hospital',
      minutes: 5,
      reason: 'Failed call on 3 Dec',
      by: 'Ada',
      created_at: '2026-12-04T09:00:00Z',
      applied: false,
    },
  ],
};

beforeEach(() => {
  vi.mocked(getOverview).mockReset().mockResolvedValue(OVERVIEW);
  vi.mocked(creditMinutes).mockReset().mockResolvedValue({ credits: [] });
});

describe('OverviewPanel', () => {
  it('shows each institution’s month, the revenue and the minutes given back', async () => {
    render(<OverviewPanel />);

    const row = await screen.findByTestId('overview-institution');
    expect(row).toHaveTextContent('Demo Hospital');
    expect(row).toHaveTextContent('Overdue');
    expect(row).toHaveTextContent('180 of 150');
    expect(row).toHaveTextContent('5 credited');
    expect(row).toHaveTextContent('25 charged extra');
    expect(row).toHaveTextContent('UGX 177,000');
    const revenue = screen.getByTestId('overview-revenue');
    expect(within(revenue).getByText('UGX 376,600')).toBeInTheDocument();
    expect(within(revenue).getByText('UGX 12,000')).toBeInTheDocument();
    expect(screen.getByTestId('overview-credit')).toHaveTextContent('Demo Hospital: 5 minutes');
    expect(screen.getByTestId('overview-credit')).toHaveTextContent('This month');
  });

  it('gives an institution minutes back with a reason', async () => {
    const user = userEvent.setup();
    render(<OverviewPanel />);

    await user.click(
      within(await screen.findByTestId('overview-institution')).getByRole('button', {
        name: 'Give minutes back',
      }),
    );
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Minutes'), '15');
    await user.type(within(dialog).getByLabelText('Reason'), 'Failed call on 3 Dec');
    await user.click(within(dialog).getByRole('button', { name: 'Give minutes back' }));

    expect(creditMinutes).toHaveBeenCalledWith(4, 15, 'Failed call on 3 Dec');
    await waitFor(() => expect(getOverview).toHaveBeenCalledTimes(2));
  });
});
