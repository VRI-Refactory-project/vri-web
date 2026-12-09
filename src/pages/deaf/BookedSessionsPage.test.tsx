import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BookedSessionsPage } from './BookedSessionsPage';

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

const ok = (body: unknown) => ({
  ok: true,
  status: 200,
  statusText: 'OK',
  json: async () => body,
});

// Days ahead, so the tests keep working as the calendar moves on.
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

const booking = (id: number, days: number, status = 'PENDING', extra: object = {}) => ({
  id,
  date: inDays(days),
  time: '10:00',
  duration: 30,
  session_type: 'medical',
  status,
  interpreter_name: null,
  ...extra,
});

function respondWith(bookings: unknown[]) {
  fetchMock.mockImplementation(async () => ok(bookings));
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/dashboard/deaf/sessions/booked']}>
      <Routes>
        <Route path="/dashboard/deaf/sessions/booked" element={<BookedSessionsPage />} />
        <Route path="/dashboard/deaf/sessions" element={<p>Sessions hub</p>} />
        <Route path="/dashboard/deaf/schedule" element={<p>Schedule page</p>} />
        <Route path="/live/deaf/:id" element={<p>In the call</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('BookedSessionsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    respondWith([]);
  });
  afterEach(cleanup);

  it('shows every booked session, not only the first four', async () => {
    respondWith([1, 2, 3, 4, 5, 6, 7].map((n) => booking(n, n)));
    renderPage();

    const grid = await screen.findByLabelText('Booked sessions');
    expect(within(grid).getAllByText(/medical session/i)).toHaveLength(7);
    expect(screen.getByRole('heading', { name: 'My booked sessions' })).toBeInTheDocument();
  });

  it('lists the soonest first and leaves cancelled bookings out', async () => {
    respondWith([
      booking(1, 9, 'CONFIRMED', { interpreter_name: 'Later Person' }),
      booking(2, 2, 'CONFIRMED', { interpreter_name: 'Sooner Person' }),
      booking(3, 4, 'CANCELLED'),
    ]);
    renderPage();

    const badges = await screen.findAllByText(/^Confirmed with /);
    expect(badges.map((b) => b.textContent)).toEqual([
      'Confirmed with Sooner Person',
      'Confirmed with Later Person',
    ]);
    expect(screen.queryByText('Cancelled')).not.toBeInTheDocument();
  });

  it('says there is nothing booked, and offers to book, once the list has loaded', async () => {
    renderPage();
    expect(await screen.findByText(/you have no booked sessions yet/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: /book a session for later/i }));
    expect(await screen.findByText('Schedule page')).toBeInTheDocument();
  });

  it('does not say nothing is booked while the list is still loading', () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    renderPage();
    expect(screen.queryByText(/you have no booked sessions yet/i)).not.toBeInTheDocument();
  });

  it('goes back to the Sessions page', async () => {
    renderPage();
    await userEvent.click(screen.getByRole('link', { name: /back/i }));
    expect(await screen.findByText('Sessions hub')).toBeInTheDocument();
  });

  it('opens the call from Join call', async () => {
    respondWith([booking(3, 0, 'CONFIRMED', { interpreter_name: 'Amina', can_join: true })]);
    renderPage();
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) =>
      init?.method === 'POST' ? ok({ request_id: 41 }) : ok([]),
    );

    await userEvent.click(await screen.findByRole('button', { name: 'Join call' }));

    expect(await screen.findByText('In the call')).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(String(post?.[0])).toContain('/interpreters/sessions/booked/3/start/');
  });

  it('cancels a booking and removes its card', async () => {
    respondWith([booking(7, 3)]);
    renderPage();
    const base = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) =>
      init?.method === 'POST' ? ok({ id: 7, status: 'CANCELLED' }) : base(url),
    );

    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel booking' }));

    expect(await screen.findByText(/you have no booked sessions yet/i)).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(String(post?.[0])).toContain('/interpreters/sessions/booked/7/cancel/');
  });
});
