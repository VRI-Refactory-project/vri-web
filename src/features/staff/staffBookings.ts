import { useNavigate } from 'react-router-dom';
import { hasEnded, useMyBookings, type MyBooking } from '../sessions/myBookings';

const LIVE_PATH = '/live/institution';

/** A booking's date and time, e.g. "Tue 2 Dec, 14:30". */
export const whenOf = (b: MyBooking) =>
  new Date(`${b.date}T${b.time}`).toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

/** Only what is still to come or can still be joined: not cancelled, missed or finished ones. */
export const upcomingBookings = (bookings: MyBooking[]) =>
  bookings.filter((b) => b.status !== 'CANCELLED' && !hasEnded(b));

/** The staff member's bookings, and opening a booked call (which goes to the live screen). */
export function useStaffBookings() {
  const navigate = useNavigate();
  return useMyBookings((id) => navigate(`${LIVE_PATH}/${id}`));
}

export type StaffBookingsState = ReturnType<typeof useStaffBookings>;
