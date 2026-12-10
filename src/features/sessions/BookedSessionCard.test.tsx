import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { BookedSessionCard } from './BookedSessionCard';
import type { MyBooking } from './myBookings';

/** Today's date plus this many days, as YYYY-MM-DD. */
const inDays = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const MESSAGE =
  'You need at least UGX 18,000 in your wallet (45 minutes) to start a call. Please add money on My Payments.';

const booking = (over: Partial<MyBooking> = {}): MyBooking => ({
  id: 4,
  date: inDays(1),
  time: '10:00:00',
  duration: 45,
  session_type: 'medical',
  status: 'CONFIRMED',
  interpreter_name: 'Moses Okello',
  ...over,
});

const show = (b: MyBooking) =>
  render(
    <MemoryRouter>
      <BookedSessionCard booking={b} onJoin={vi.fn()} onChanged={vi.fn()} />
    </MemoryRouter>,
  );

describe('BookedSessionCard: the wallet note', () => {
  it('asks for money, with a link to My Payments, while the wallet is short', () => {
    show(booking({ wallet_message: MESSAGE }));

    expect(screen.getByRole('status')).toHaveTextContent(/UGX 18,000/);
    expect(screen.getByRole('link', { name: 'Add money' })).toHaveAttribute(
      'href',
      '/dashboard/deaf/payments',
    );
  });

  it('says nothing when the wallet is fine', () => {
    show(booking({ wallet_message: null }));

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Add money' })).not.toBeInTheDocument();
  });

  it('says nothing for a cancelled booking', () => {
    show(booking({ status: 'CANCELLED', wallet_message: MESSAGE }));

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('keeps asking when the start time has passed but the call has not opened yet', () => {
    show(
      booking({
        date: inDays(0),
        time: '00:01:00',
        duration: 1440,
        can_join: true,
        wallet_message: MESSAGE,
      }),
    );

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Join call' })).toBeInTheDocument();
  });
});
