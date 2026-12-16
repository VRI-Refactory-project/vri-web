import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getInterpreterSessions,
  type InterpreterSession,
} from '../../services/interpreterSessions';
import { InterpreterSessionsPage } from './SessionsPage';

// Keep the real helpers (labels, ordering); only the data source is replaced.
vi.mock('../../services/interpreterSessions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/interpreterSessions')>()),
  getInterpreterSessions: vi.fn(),
}));

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
// Midday, so "in 10 minutes" is always still today.
const NOW = new Date(2026, 9, 30, 12, 0);
const from = (offset: number) => new Date(NOW.getTime() + offset).toISOString();

const SESSIONS: InterpreterSession[] = [
  {
    id: '2',
    withName: 'Mulago Hospital',
    type: 'Interpreted call',
    start: from(-17 * DAY),
    durationMinutes: 45,
    status: 'completed',
  },
  {
    id: '1',
    withName: 'Micheal Kiggundu',
    type: 'Interpreted call',
    start: from(10 * MINUTE),
    durationMinutes: 60,
    status: 'upcoming',
  },
];

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/dashboard/interpreter/sessions']}>
      <Routes>
        <Route path="/dashboard/interpreter/sessions" element={<InterpreterSessionsPage />} />
        <Route path="/dashboard/interpreter" element={<p>interpreter home</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe('InterpreterSessionsPage', () => {
  beforeEach(() => {
    vi.mocked(getInterpreterSessions).mockReset();
    // Only the clock is faked; timers stay real so user events and loading still work.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the heading and the two buttons beside it', async () => {
    vi.mocked(getInterpreterSessions).mockResolvedValue(SESSIONS);
    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Sessions' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /schedule new session/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /calendar view/i })).toBeInTheDocument();
    await screen.findByText('Mulago Hospital');
  });

  it('shows the next session up', async () => {
    vi.mocked(getInterpreterSessions).mockResolvedValue(SESSIONS);
    renderPage();

    const card = await screen.findByRole('region', { name: 'Micheal Kiggundu' });
    expect(within(card).getByText('Up next · starts in 10 mins')).toBeInTheDocument();
    expect(within(card).getByText(/Today at /)).toBeInTheDocument();
  });

  it('lists every session, upcoming first, without an interpreter column', async () => {
    vi.mocked(getInterpreterSessions).mockResolvedValue(SESSIONS);
    renderPage();

    const panel = await screen.findByRole('region', { name: 'All sessions' });
    const rows = within(panel).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText('Micheal Kiggundu')).toBeInTheDocument();
    expect(within(rows[0]).getByText('TODAY')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Booked')).toBeInTheDocument();
    expect(within(rows[1]).getByText('45 mins')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Completed')).toBeInTheDocument();
    expect(within(panel).queryByRole('columnheader', { name: /interpreter/i })).toBeNull();
  });

  it('searches by name', async () => {
    vi.mocked(getInterpreterSessions).mockResolvedValue(SESSIONS);
    renderPage();
    await screen.findByText('Mulago Hospital');

    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Search sessions by name' }),
      'mulago',
    );

    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(within(screen.getByRole('table')).getByText('Mulago Hospital')).toBeInTheDocument();
  });

  it('shows only the chosen status', async () => {
    vi.mocked(getInterpreterSessions).mockResolvedValue(SESSIONS);
    renderPage();
    await screen.findByText('Mulago Hospital');

    await userEvent.click(screen.getByRole('button', { name: /^Completed/ }));

    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(2);
    expect(within(table).queryByText('Micheal Kiggundu')).not.toBeInTheDocument();
  });

  it('shows how many sessions each tab holds', async () => {
    vi.mocked(getInterpreterSessions).mockResolvedValue(SESSIONS);
    renderPage();
    await screen.findByText('Mulago Hospital');

    expect(screen.getByRole('button', { name: /^All Sessions/ })).toHaveTextContent(
      'All Sessions2',
    );
    expect(screen.getByRole('button', { name: /^Upcoming/ })).toHaveTextContent('Upcoming1');
    expect(screen.getByRole('button', { name: /^Completed/ })).toHaveTextContent('Completed1');
  });

  it('opens the details of a session', async () => {
    vi.mocked(getInterpreterSessions).mockResolvedValue(SESSIONS);
    renderPage();
    await screen.findByText('Mulago Hospital');

    await userEvent.click(screen.getByRole('button', { name: 'View Summary' }));

    const dialog = screen.getByRole('dialog', { name: 'Session summary' });
    expect(within(dialog).getByText('Mulago Hospital')).toBeInTheDocument();
    expect(within(dialog).getByText('45 mins')).toBeInTheDocument();
  });

  it('says when nothing matches, instead of claiming there are no sessions', async () => {
    vi.mocked(getInterpreterSessions).mockResolvedValue(SESSIONS);
    renderPage();
    await screen.findByText('Mulago Hospital');

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search sessions by name' }), 'zzz');

    expect(screen.getByText('No sessions match your search or filter.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows the upcoming session without disabled booking actions', async () => {
    vi.mocked(getInterpreterSessions).mockResolvedValue(SESSIONS);
    renderPage();

    expect(await screen.findByRole('region', { name: 'Micheal Kiggundu' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Join when ready' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reschedule' })).not.toBeInTheDocument();
    expect(screen.queryByText('Joining and rescheduling open once booking is live.')).toBeNull();
  });

  it('leaves out the Up next card when nothing is coming up', async () => {
    vi.mocked(getInterpreterSessions).mockResolvedValue([SESSIONS[0]]);
    renderPage();

    expect(await screen.findByText('Mulago Hospital')).toBeInTheDocument();
    expect(screen.queryByText(/Up next/)).not.toBeInTheDocument();
  });

  it('says when there are no sessions yet', async () => {
    vi.mocked(getInterpreterSessions).mockResolvedValue([]);
    renderPage();

    expect(await screen.findByText('No sessions yet.')).toBeInTheDocument();
  });

  it('shows an error when sessions cannot be loaded', async () => {
    vi.mocked(getInterpreterSessions).mockResolvedValue(null);
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent("We couldn't load your sessions.");
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('retries loading sessions when the Retry button is clicked', async () => {
    vi.mocked(getInterpreterSessions).mockResolvedValueOnce(null).mockResolvedValueOnce(SESSIONS);

    renderPage();

    expect(await screen.findByRole('alert')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /retry/i }));

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: 'Micheal Kiggundu',
      }),
    ).toBeInTheDocument();
    expect(getInterpreterSessions).toHaveBeenCalledTimes(2);
  });
});
