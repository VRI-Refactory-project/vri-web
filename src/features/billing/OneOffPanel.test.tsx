import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  acceptOneOff,
  declineOneOff,
  getOneOffBookings,
  type OneOffBooking,
} from '../../services/oneOff';
import { OneOffPanel } from './OneOffPanel';

vi.mock('../../services/oneOff', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/oneOff')>()),
  getOneOffBookings: vi.fn(),
  acceptOneOff: vi.fn(),
  declineOneOff: vi.fn(),
}));

const BOOKING: OneOffBooking = {
  id: 3,
  organisation_name: 'Kampala Legal Aid',
  tin: '1012345678',
  contact_name: 'Ruth Nambi',
  email: 'ruth@legalaid.test',
  phone: '256772555111',
  date: '2026-12-15',
  time: '10:00:00',
  duration: 60,
  session_type: 'legal',
  note: 'Client hearing',
  rate: 400,
  price: 24000,
  status: 'requested',
  status_label: 'Waiting for review',
  description: 'Legal / Court, Tue 15 Dec 2026 at 10:00, 1 hour',
  decline_reason: '',
  invoice_number: '',
  invoice_status: '',
  link: '',
  reviewed_by_name: '',
  reviewed_at: null,
  confirmed_at: null,
  created_at: '2026-12-09T10:00:00Z',
};

beforeEach(() => {
  vi.mocked(getOneOffBookings).mockReset().mockResolvedValue([BOOKING]);
  vi.mocked(acceptOneOff)
    .mockReset()
    .mockResolvedValue({ ...BOOKING, status: 'accepted' });
  vi.mocked(declineOneOff)
    .mockReset()
    .mockResolvedValue({ ...BOOKING, status: 'declined' });
});

describe('OneOffPanel', () => {
  it('lists the requests waiting for review', async () => {
    render(<OneOffPanel />);

    const row = await screen.findByTestId('one-off');
    expect(row).toHaveTextContent('Kampala Legal Aid');
    expect(row).toHaveTextContent('Legal / Court, Tue 15 Dec 2026 at 10:00, 1 hour');
    expect(row).toHaveTextContent('ruth@legalaid.test');
    expect(row).toHaveTextContent('UGX 24,000');
    expect(getOneOffBookings).toHaveBeenCalledWith('requested');
  });

  it('accepts a request after saying what it does', async () => {
    const user = userEvent.setup();
    render(<OneOffPanel />);

    await user.click(
      within(await screen.findByTestId('one-off')).getByRole('button', { name: 'Accept' }),
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('ruth@legalaid.test gets one email');
    expect(dialog).toHaveTextContent('booking link (no account)');
    expect(dialog).not.toHaveTextContent('sign-in');
    await user.click(screen.getByRole('button', { name: 'Accept and send' }));

    expect(acceptOneOff).toHaveBeenCalledWith(3);
    await waitFor(() => expect(getOneOffBookings).toHaveBeenCalledTimes(2));
  });

  it('declines with a reason', async () => {
    const user = userEvent.setup();
    render(<OneOffPanel />);

    await user.click(
      within(await screen.findByTestId('one-off')).getByRole('button', { name: 'Decline' }),
    );
    await user.type(screen.getByLabelText(/Reason/), 'No interpreter free that day');
    await user.click(screen.getByRole('button', { name: 'Decline request' }));

    expect(declineOneOff).toHaveBeenCalledWith(3, 'No interpreter free that day');
  });

  it('copies the link of an accepted booking so it can be sent again', async () => {
    const link = 'https://app.test/booking/abc123';
    vi.mocked(getOneOffBookings).mockResolvedValue([
      { ...BOOKING, status: 'accepted', status_label: 'Booked, waiting for payment', link },
    ]);
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    render(<OneOffPanel />);

    const row = await screen.findByTestId('one-off');
    expect(within(row).queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: 'Copy link' }));

    expect(writeText).toHaveBeenCalledWith(link);
    expect(await within(row).findByRole('button', { name: 'Link copied' })).toBeInTheDocument();
  });

  it('names the tabs after what is waiting', async () => {
    render(<OneOffPanel />);
    await screen.findByTestId('one-off');
    expect(screen.getByRole('button', { name: 'Waiting for payment' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Paid' })).toBeInTheDocument();
  });
});
