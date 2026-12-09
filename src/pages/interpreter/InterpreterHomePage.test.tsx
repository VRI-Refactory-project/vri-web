import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { INTERPRETER_NAV } from '../../features/interpreter/navigation';
import { InterpreterLayout } from '../../components/interpreter/InterpreterLayout';
import { AuthContext } from '../../features/auth/authContext';
import type { AuthSession } from '../../types';
import { InterpreterHomePage } from './InterpreterHomePage';

const session: AuthSession = {
  token: 't',
  refreshToken: 'r',
  user: { id: '1', name: 'Amina Okafor', role: 'interpreter', mustChangePassword: false },
};

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);
// What GET /api/v1/notifications/ answers. Tests replace it before rendering.
const reply = (ok: boolean, status: number, body: unknown) => ({
  ok,
  status,
  statusText: 'x',
  json: async () => body,
});
const noNotifications = () => reply(true, 200, []);
let notifications: ReturnType<typeof reply> = noNotifications();
// What GET /interpreters/booked-sessions/ and GET /interpreters/me/sessions/ answer.
let booked: ReturnType<typeof reply> = reply(true, 200, []);
let mySessions: ReturnType<typeof reply> = reply(true, 200, []);

afterEach(() => {
  fetchMock.mockReset();
  notifications = noNotifications();
  booked = reply(true, 200, []);
  mySessions = reply(true, 200, []);
});

const tomorrow = () => {
  const day = new Date();
  day.setDate(day.getDate() + 1);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
};

const booking = (id: number, name: string, time = '09:00:00', extra = {}) => ({
  id,
  deaf_name: name,
  deaf_photo: null,
  date: tomorrow(),
  time,
  duration: 45,
  session_type_label: 'Medical / Healthcare',
  status: 'PENDING',
  ...extra,
});

const taken = (id: number, name: string, status: 'ASSIGNED' | 'COMPLETED', minutesAgo: number) => ({
  id,
  status,
  requester_name: name,
  requester_photo: null,
  assigned_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
  ended_at: status === 'COMPLETED' ? new Date().toISOString() : null,
  duration_minutes: status === 'COMPLETED' ? 12 : null,
});

/** The card with this heading. */
const card = (title: string) =>
  screen.getByRole('heading', { name: new RegExp(title) }).closest('section') as HTMLElement;

type Reason = 'not_approved' | 'switched_off' | 'day_off' | 'outside_hours' | null;

const status = (isAvailable: boolean, reason: Reason = null) => ({
  is_available: isAvailable,
  available_now: isAvailable && reason === null,
  reason,
});

function mockProfile(
  isAvailable: boolean,
  patch?: ReturnType<typeof reply>,
  reason: Reason = null,
) {
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (String(url).includes('/offers/')) return reply(true, 200, []);
    if (String(url).includes('/notifications/')) return notifications;
    if (String(url).includes('/booked-sessions/')) return booked;
    if (String(url).includes('/me/sessions/')) return mySessions;
    return init?.method === 'PATCH'
      ? (patch ?? reply(true, 200, status(!isAvailable)))
      : reply(true, 200, status(isAvailable, reason));
  });
}

function renderHome() {
  if (!fetchMock.getMockImplementation()) mockProfile(true);
  const router = createMemoryRouter(
    [
      {
        path: '/dashboard/interpreter',
        element: <InterpreterLayout />,
        children: [
          { index: true, element: <InterpreterHomePage /> },
          { path: 'sessions/booked', element: <p>Booked sessions page</p> },
        ],
      },
    ],
    { initialEntries: ['/dashboard/interpreter'] },
  );
  return render(
    <AuthContext.Provider
      value={{
        session,
        selectedRole: null,
        selectRole: () => {},
        login: () => {},
        logout: () => {},
        updateUser: () => {},
      }}
    >
      <RouterProvider router={router} />
    </AuthContext.Provider>,
  );
}

describe('InterpreterHomePage', () => {
  it('greets the signed-in interpreter by first name', () => {
    renderHome();
    // Changed the regex to allow the emoji at the beginning of the text
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: (name) => /good (morning|afternoon|evening)/i.test(name) && name.includes('Amina'),
      }),
    ).toBeInTheDocument();
  });

  it('shows every sidebar destination and marks Home as current', () => {
    renderHome();
    const nav = screen.getByRole('navigation', { name: 'Interpreter' });
    for (const label of ['Home', 'Sessions', 'Availability', 'Wallet', 'Profile', 'Settings']) {
      expect(nav).toHaveTextContent(label);
    }
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  });

  it('shows the sidebar words defined for the role', () => {
    renderHome();
    expect(INTERPRETER_NAV.map((l) => l.label)).toEqual(
      screen
        .getAllByRole('link')
        .slice(0, INTERPRETER_NAV.length)
        .map((a) => a.textContent?.replace(/\d+$/, '')),
    );
  });

  it('shows the availability switch as on once the status has loaded', async () => {
    mockProfile(true);
    renderHome();

    const toggle = screen.getByRole('button', { name: /toggle availability/i });
    await waitFor(() => expect(toggle).toHaveClass('active'));
    expect(screen.getByText('Available for requests')).toBeInTheDocument();
  });
  it('shows Not available when the switch is on but working hours are over', async () => {
    mockProfile(true, undefined, 'outside_hours');
    renderHome();

    const toggle = screen.getByRole('button', { name: /toggle availability/i });
    await waitFor(() => expect(toggle).toHaveClass('active'));
    expect(screen.getByText('Not available')).toBeInTheDocument();
    expect(screen.getByText(/outside your working hours/i)).toBeInTheDocument();
  });
  it('switches availability off through the API when the toggle is clicked', async () => {
    mockProfile(true);
    renderHome();

    const toggle = screen.getByRole('button', { name: /toggle availability/i });
    await waitFor(() => expect(toggle).toHaveClass('active'));

    fireEvent.click(toggle);

    await waitFor(() => expect(toggle).not.toHaveClass('active'));
    const patchCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(patchCall?.[1]?.body).toBe(JSON.stringify({ is_available: false }));
    expect(screen.getByText('Not available')).toBeInTheDocument();
  });

  it('shows the request and session counts with links to their pages', () => {
    renderHome();

    expect(screen.getByText('Booked sessions', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText("This week's sessions")).toBeInTheDocument();

    const viewAllLinks = screen.getAllByRole('link', { name: /view all/i });
    expect(viewAllLinks.length).toBeGreaterThan(0);
  });
  it('shows how many sessions are booked on the Booked sessions card', async () => {
    booked = reply(true, 200, [
      booking(1, 'Sierah Tabbuti', '09:00:00'),
      booking(2, 'Brian Okello', '11:30:00'),
    ]);
    renderHome();

    const box = screen.getByText('Booked sessions', { selector: 'p' }).parentElement as HTMLElement;
    await waitFor(() =>
      expect(within(box).getByRole('heading', { level: 2 })).toHaveTextContent('2'),
    );
  });

  it('shows the first booked session as the upcoming session', async () => {
    booked = reply(true, 200, [
      booking(1, 'Sierah Tabbuti', '09:00:00', { status: 'CONFIRMED' }),
      booking(2, 'Brian Okello', '14:00:00'),
    ]);
    renderHome();

    const upcoming = card('Upcoming session');
    expect(await within(upcoming).findByText('Sierah Tabbuti')).toBeInTheDocument();
    expect(within(upcoming).getByText('Tomorrow, 9:00 AM')).toBeInTheDocument();
    expect(within(upcoming).getByText(/45 mins • Medical \/ Healthcare/)).toBeInTheDocument();
    expect(within(upcoming).getByText(/Confirmed/)).toBeInTheDocument();
    expect(within(upcoming).queryByText('Brian Okello')).not.toBeInTheDocument();
  });

  it('says the booking is waiting for confirmation until it is confirmed', async () => {
    booked = reply(true, 200, [booking(1, 'Sierah Tabbuti')]);
    renderHome();

    expect(
      await within(card('Upcoming session')).findByText(/Awaiting confirmation/),
    ).toBeVisible();
  });

  it('says so when nothing has been booked', async () => {
    renderHome();

    expect(await screen.findByText('No upcoming sessions booked.')).toBeInTheDocument();
    expect(screen.getByText('No sessions have been booked yet.')).toBeInTheDocument();
  });

  it('lists what different Deaf users booked, soonest first, as a table', async () => {
    booked = reply(true, 200, [
      booking(1, 'Sierah Tabbuti', '09:00:00'),
      booking(2, 'Brian Okello', '11:30:00', { session_type_label: 'Legal / Court' }),
      booking(3, 'Grace Nakato', '15:00:00', { duration: 90 }),
    ]);
    renderHome();

    const list = card('Booked sessions');
    await within(list).findByText('Brian Okello');
    const rows = within(list).getAllByRole('row').slice(1); // the first row is the headings
    const names = rows.map((row) => within(row).getAllByRole('cell')[0].textContent);
    // Each name cell starts with the person's initial (their photo stands-in), so match the end.
    expect(names).toHaveLength(3);
    expect(names[0]).toMatch(/Sierah Tabbuti$/);
    expect(names[1]).toMatch(/Brian Okello$/);
    expect(names[2]).toMatch(/Grace Nakato$/);
    expect(within(list).getByText('Legal / Court')).toBeInTheDocument();
    expect(within(list).getByText('11:30 AM')).toBeInTheDocument();
    expect(within(list).getByText('1 hr 30 mins')).toBeInTheDocument();
  });

  it('shows the booking form fields and the status as columns', async () => {
    booked = reply(true, 200, [
      booking(1, 'Sierah Tabbuti', '09:00:00', { my_state: 'offered' }),
      booking(2, 'Brian Okello', '11:30:00', { my_state: 'confirmed', status: 'CONFIRMED' }),
    ]);
    renderHome();

    const list = card('Booked sessions');
    await within(list).findByText('Brian Okello');
    const headings = within(list)
      .getAllByRole('columnheader')
      .map((heading) => heading.textContent);
    expect(headings).toEqual([
      'Deaf user',
      'Date',
      'Time',
      'Duration',
      'Session type',
      'Status',
      'Actions',
    ]);

    const [offered, confirmed] = within(list).getAllByRole('row').slice(1);
    expect(within(offered).getByText('Pending')).toBeInTheDocument();
    expect(within(offered).getByText('Tomorrow')).toBeInTheDocument();
    expect(within(offered).getByText('9:00 AM')).toBeInTheDocument();
    expect(within(offered).getByText('45 mins')).toBeInTheDocument();
    expect(within(offered).getByText('Medical / Healthcare')).toBeInTheDocument();
    expect(within(confirmed).getByText('Confirmed')).toBeInTheDocument();
    expect(within(offered).getByRole('button', { name: 'Accept' })).toBeInTheDocument();
    expect(within(offered).getByRole('button', { name: 'Decline' })).toBeInTheDocument();
    const statusCell = offered.querySelector('[data-label="Status"]');
    expect(statusCell).toHaveTextContent('Pending');
    expect(statusCell).not.toContainElement(
      within(offered).getByRole('button', { name: 'Accept' }),
    );
  });

  it('shows only the next 4 booked sessions', async () => {
    booked = reply(
      true,
      200,
      Array.from({ length: 6 }, (_, index) => booking(index + 1, `Person ${index + 1}`)),
    );
    renderHome();

    const list = card('Booked sessions');
    await within(list).findByText('Person 4');
    expect(within(list).queryByText('Person 5')).not.toBeInTheDocument();
  });

  it('opens the full Booked sessions page from View all when over four are booked', async () => {
    booked = reply(
      true,
      200,
      Array.from({ length: 6 }, (_, index) => booking(index + 1, `Person ${index + 1}`)),
    );
    renderHome();

    const list = card('Booked sessions');
    await within(list).findByText('Person 4');
    fireEvent.click(within(list).getByRole('link', { name: /view all/i }));

    expect(await screen.findByText('Booked sessions page')).toBeInTheDocument();
  });

  it('has no View all when four or fewer sessions are booked', async () => {
    booked = reply(
      true,
      200,
      Array.from({ length: 4 }, (_, index) => booking(index + 1, `Person ${index + 1}`)),
    );
    renderHome();

    const list = card('Booked sessions');
    await within(list).findByText('Person 4');
    expect(within(list).queryByRole('link', { name: /view all/i })).not.toBeInTheDocument();
  });

  it('replaces Recent activity with Recent sessions, newest first, with the length', async () => {
    mySessions = reply(true, 200, [
      taken(2, 'Sierah Tabbuti', 'COMPLETED', 30),
      taken(1, 'Brian Okello', 'COMPLETED', 120),
    ]);
    renderHome();

    const recent = card('Recent sessions');
    await within(recent).findByText('Sierah Tabbuti');
    const names = within(recent)
      .getAllByRole('heading', { level: 4 })
      .map((heading) => heading.textContent);
    expect(names).toEqual(['Sierah Tabbuti', 'Brian Okello']);
    expect(within(recent).getAllByText(/· 12 mins/)).toHaveLength(2);
    expect(screen.queryByText('Recent activity')).not.toBeInTheDocument();
  });

  it('offers Details, not Join, for every recent session', async () => {
    mySessions = reply(true, 200, [
      taken(5, 'Sierah Tabbuti', 'COMPLETED', 90),
      taken(9, 'Brian Okello', 'ASSIGNED', 10),
    ]);
    renderHome();

    const recent = card('Recent sessions');
    const details = await within(recent).findAllByRole('link', { name: 'Details' });
    expect(details).toHaveLength(2);
    details.forEach((link) =>
      expect(link).toHaveAttribute('href', '/dashboard/interpreter/sessions'),
    );
    expect(within(recent).queryByRole('link', { name: /join/i })).not.toBeInTheDocument();
  });

  it('says so when there are no sessions yet', async () => {
    renderHome();

    expect(await screen.findByText('No sessions yet.')).toBeInTheDocument();
  });

  it('no longer shows the made-up connection requests', () => {
    renderHome();
    expect(screen.queryByText(/James Carter's connection request/)).not.toBeInTheDocument();
  });
  it('shows the real current month and highlights today', () => {
    renderHome();
    const now = new Date();
    const label = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

    expect(screen.getByText(label)).toBeInTheDocument();
    expect(document.querySelector('.ih-cal-day-active')).toHaveTextContent(String(now.getDate()));
  });

  it('moves the calendar to the next month, where nothing is highlighted', () => {
    renderHome();
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const label = next.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

    fireEvent.click(screen.getByRole('button', { name: /next month/i }));

    expect(screen.getByText(label)).toBeInTheDocument();
    expect(document.querySelector('.ih-cal-day-active')).toBeNull();
  });

  describe('scheduled session routing', () => {
    const post = () => fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');

    it('asks for an answer on an offered booking and shows the count', async () => {
      booked = reply(true, 200, [
        booking(1, 'Sierah Tabbuti', '09:00:00', { my_state: 'offered' }),
        booking(2, 'Brian Okello', '11:00:00', { my_state: 'confirmed', status: 'CONFIRMED' }),
      ]);
      renderHome();

      const list = card('Booked sessions');
      expect(await within(list).findByRole('button', { name: 'Accept' })).toBeInTheDocument();
      expect(within(list).getAllByRole('button', { name: 'Decline' })).toHaveLength(1);
      expect(within(list).getByRole('button', { name: 'Give back' })).toBeInTheDocument();
      expect(screen.getByText('1 to answer')).toBeInTheDocument();
    });

    it('does not show an unanswered offer as the upcoming session', async () => {
      booked = reply(true, 200, [
        booking(1, 'Sierah Tabbuti', '09:00:00', { my_state: 'offered' }),
        booking(2, 'Brian Okello', '11:00:00', { my_state: 'confirmed', status: 'CONFIRMED' }),
      ]);
      renderHome();

      const upcoming = card('Upcoming session');
      expect(await within(upcoming).findByText('Brian Okello')).toBeInTheDocument();
      expect(within(upcoming).queryByText('Sierah Tabbuti')).not.toBeInTheDocument();
    });

    it('accepts an offer and reloads the list', async () => {
      booked = reply(true, 200, [
        booking(4, 'Sierah Tabbuti', '09:00:00', { my_state: 'offered' }),
      ]);
      renderHome();
      fireEvent.click(await screen.findByRole('button', { name: 'Accept' }));

      await waitFor(() => expect(post()).toBeTruthy());
      expect(String(post()?.[0])).toContain('/interpreters/booked-sessions/4/accept/');
    });

    it('declines an offer and gives back a confirmed session', async () => {
      booked = reply(true, 200, [
        booking(4, 'Sierah Tabbuti', '09:00:00', { my_state: 'offered' }),
        booking(5, 'Brian Okello', '11:00:00', { my_state: 'confirmed', status: 'CONFIRMED' }),
      ]);
      renderHome();
      fireEvent.click(await screen.findByRole('button', { name: 'Decline' }));
      await waitFor(() => expect(post()).toBeTruthy());
      expect(String(post()?.[0])).toContain('/booked-sessions/4/decline/');

      fireEvent.click(await screen.findByRole('button', { name: 'Give back' }));
      await waitFor(() =>
        expect(
          fetchMock.mock.calls.some(
            ([url, init]) =>
              init?.method === 'POST' && String(url).includes('/booked-sessions/5/release/'),
          ),
        ).toBe(true),
      );
    });

    it('offers Join call, not Give back, once the call can be opened', async () => {
      booked = reply(true, 200, [
        booking(5, 'Brian Okello', '11:00:00', {
          my_state: 'confirmed',
          status: 'CONFIRMED',
          can_join: true,
        }),
      ]);
      renderHome();

      expect(await screen.findByRole('button', { name: 'Join call' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Give back' })).not.toBeInTheDocument();
    });

    it('opens the call for the booking when Join call is pressed', async () => {
      booked = reply(true, 200, [
        booking(5, 'Brian Okello', '11:00:00', {
          my_state: 'confirmed',
          status: 'CONFIRMED',
          can_join: true,
        }),
      ]);
      renderHome();
      const base = fetchMock.getMockImplementation()!;
      fetchMock.mockImplementation(async (url: string, init?: RequestInit) =>
        init?.method === 'POST' ? reply(true, 200, { request_id: 77 }) : base(url, init),
      );
      fireEvent.click(await screen.findByRole('button', { name: 'Join call' }));

      await waitFor(() => expect(post()).toBeTruthy());
      expect(String(post()?.[0])).toContain('/interpreters/sessions/booked/5/start/');
    });

    it('shows why the call cannot be opened yet', async () => {
      booked = reply(true, 200, [
        booking(5, 'Brian Okello', '11:00:00', {
          my_state: 'confirmed',
          status: 'CONFIRMED',
          can_join: true,
        }),
      ]);
      renderHome();
      const base = fetchMock.getMockImplementation()!;
      fetchMock.mockImplementation(async (url: string, init?: RequestInit) =>
        init?.method === 'POST'
          ? reply(false, 400, { detail: 'This session is over.' })
          : base(url, init),
      );
      fireEvent.click(await screen.findByRole('button', { name: 'Join call' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('This session is over.');
    });

    it('shows the server message when someone else took the booking first', async () => {
      booked = reply(true, 200, [
        booking(4, 'Sierah Tabbuti', '09:00:00', { my_state: 'offered' }),
      ]);
      renderHome();
      const base = fetchMock.getMockImplementation()!;
      fetchMock.mockImplementation(async (url: string, init?: RequestInit) =>
        init?.method === 'POST'
          ? reply(false, 400, { detail: 'Another interpreter has already taken this session.' })
          : base(url, init),
      );
      fireEvent.click(await screen.findByRole('button', { name: 'Accept' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Another interpreter has already taken this session.',
      );
    });
  });
});
