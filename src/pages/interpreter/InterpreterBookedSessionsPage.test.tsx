import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InterpreterBookedSessionsPage } from './InterpreterBookedSessionsPage';

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

const reply = (ok: boolean, status: number, body: unknown) => ({
  ok,
  status,
  statusText: 'x',
  json: async () => body,
});

afterEach(() => fetchMock.mockReset());

const tomorrow = () => {
  const day = new Date();
  day.setDate(day.getDate() + 1);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
};

const booking = (id: number, name: string) => ({
  id,
  deaf_name: name,
  deaf_photo: null,
  date: tomorrow(),
  time: '09:00:00',
  duration: 45,
  session_type_label: 'Medical / Healthcare',
  status: 'PENDING',
});

function renderPage(bookings: unknown[]) {
  fetchMock.mockImplementation(async () => reply(true, 200, bookings));
  const router = createMemoryRouter(
    [
      { path: '/dashboard/interpreter', element: <p>Interpreter home</p> },
      {
        path: '/dashboard/interpreter/sessions/booked',
        element: <InterpreterBookedSessionsPage />,
      },
    ],
    { initialEntries: ['/dashboard/interpreter/sessions/booked'] },
  );
  return render(<RouterProvider router={router} />);
}

describe('InterpreterBookedSessionsPage', () => {
  it('lists every booked session, not only the first four', async () => {
    renderPage(Array.from({ length: 6 }, (_, index) => booking(index + 1, `Person ${index + 1}`)));

    const list = screen.getByRole('region', { name: 'Booked sessions' });
    expect(await within(list).findByText('Person 6')).toBeInTheDocument();
    for (let n = 1; n <= 6; n += 1) {
      expect(within(list).getByText(`Person ${n}`)).toBeInTheDocument();
    }
  });

  it('has a heading and says so when nothing has been booked', async () => {
    renderPage([]);

    expect(screen.getByRole('heading', { level: 1, name: 'Booked sessions' })).toBeInTheDocument();
    expect(await screen.findByText('No sessions have been booked yet.')).toBeInTheDocument();
  });

  it('offers Accept and Decline on a session that is waiting for an answer', async () => {
    renderPage([{ ...booking(1, 'Sierah Tabbuti'), my_state: 'offered' }]);

    const list = screen.getByRole('region', { name: 'Booked sessions' });
    await within(list).findByText('Sierah Tabbuti');
    expect(within(list).getByRole('button', { name: 'Accept' })).toBeInTheDocument();
    expect(within(list).getByRole('button', { name: 'Decline' })).toBeInTheDocument();
  });

  it('goes back to the home page', async () => {
    const user = userEvent.setup();
    renderPage([]);

    await user.click(screen.getByRole('button', { name: 'Back' }));

    expect(await screen.findByText('Interpreter home')).toBeInTheDocument();
  });
});
