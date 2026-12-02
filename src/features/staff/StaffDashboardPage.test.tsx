import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StaffDashboardPage } from './StaffDashboardPage';
import type { HistoryItem } from '../../services/mySessions';

// The tutorial has its own tests (StaffTutorial.test.tsx); here it stays closed.
vi.mock('../../services/staffTutorial', () => ({
  getTutorial: () =>
    Promise.resolve({ steps: [], step: 0, completed: true, skipped: false, show: false }),
  saveTutorial: () => Promise.resolve(),
}));

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    session: { user: { name: 'Sarah Kimuli', role: 'institution' } },
  }),
}));

// A plain function, not a spy: the test runner reports any rejected promise a spy returns, even one
// the page handles, and one test here needs the list to fail to load.
const source = vi.hoisted(() => ({
  load: (() => Promise.resolve([])) as () => Promise<unknown>,
}));
vi.mock('../../services/mySessions', () => ({
  getMySessions: () => source.load(),
}));

// The institution's name comes from a second call. A plain function again, for the same reason.
const institution = vi.hoisted(() => ({
  load: (() =>
    Promise.resolve({
      name: 'Northside Medical Center',
    })) as () => Promise<unknown>,
}));
vi.mock('../../services/institutionDashboard', () => ({
  getInstitutionOverview: () => institution.load(),
}));

// Sessions made today show in the calendar's list, which starts on today.
const TODAY = new Date().toISOString();

const item = (over: Partial<HistoryItem>): HistoryItem => ({
  id: '1',
  status: 'completed',
  interpreterName: 'Amina Okafor',
  emergency: false,
  createdAt: '2026-10-01T10:00:00Z',
  ...over,
});

function renderPage() {
  render(
    <MemoryRouter>
      <StaffDashboardPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  source.load = () => Promise.resolve([]);
  institution.load = () => Promise.resolve({ name: 'Northside Medical Center' });
});

describe('StaffDashboardPage', () => {
  it('greets the staff member and offers the three ways to ask for an interpreter', async () => {
    renderPage();
    const hero = screen.getByRole('region', { name: 'Start a VRI session' });
    expect(within(hero).getByRole('heading', { level: 1 })).toHaveTextContent(/, Sarah$/);
    expect(within(hero).getByRole('link', { name: /Start interpreter session/ })).toHaveAttribute(
      'href',
      '/dashboard/staff/start-session',
    );
    expect(within(hero).getByRole('link', { name: /Emergency request/ })).toHaveAttribute(
      'href',
      '/dashboard/staff/start-session?priority=emergency',
    );
    expect(within(hero).getByRole('link', { name: /Schedule a session/ })).toHaveAttribute(
      'href',
      '/dashboard/staff/schedule-session',
    );
    // The photo is decoration, so screen readers skip it (empty alt).
    expect(hero.querySelector('img')).toHaveAttribute('alt', '');
    expect(await screen.findByText('Your past sessions will show here.')).toBeInTheDocument();
  });

  it('keeps the tutorial targets on the start and schedule buttons', () => {
    renderPage();
    expect(document.querySelector('[data-tour="start-session"]')).toHaveTextContent(
      /Start interpreter session/,
    );
    expect(document.querySelector('[data-tour="book-session"]')).toHaveTextContent(
      /Schedule a session/,
    );
  });

  it('has no chat, account chip or help card: chat is for Deaf users, the sidebar has the rest', async () => {
    renderPage();
    await screen.findByText('Your past sessions will show here.');
    expect(screen.queryByRole('heading', { name: 'Chat' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /chat/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Need help?')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Signed in as')).not.toBeInTheDocument();
  });

  it('shows which institution the staff member belongs to', async () => {
    renderPage();
    expect(await screen.findByText('Northside Medical Center')).toBeInTheDocument();
  });

  it('opens without the institution name when it cannot be loaded', async () => {
    institution.load = () => Promise.reject(new Error('offline'));
    renderPage();
    await screen.findByText('Your past sessions will show here.');
    expect(screen.queryByText('Northside Medical Center')).not.toBeInTheDocument();
  });

  it('shows no active-session strip when nothing is in progress', async () => {
    renderPage();
    await screen.findByText('Your past sessions will show here.');
    expect(screen.queryByRole('region', { name: 'Active session' })).not.toBeInTheDocument();
  });

  it('shows a request that is still looking as a strip that opens it', async () => {
    source.load = () =>
      Promise.resolve([item({ id: '9', status: 'waiting', interpreterName: null })]);
    renderPage();
    const active = await screen.findByRole('region', { name: 'Active session' });
    expect(within(active).getByText('Looking for an interpreter')).toBeInTheDocument();
    expect(within(active).getByRole('link', { name: /Open session/ })).toHaveAttribute(
      'href',
      '/dashboard/staff/sessions/9',
    );
  });

  it('lists the last three finished sessions, newest first, with a link to all', async () => {
    source.load = () =>
      Promise.resolve([
        item({ id: '1', interpreterName: 'Oldest One', createdAt: '2026-10-01T10:00:00Z' }),
        item({ id: '2', interpreterName: 'Newest One', createdAt: '2026-10-05T10:00:00Z' }),
        item({
          id: '3',
          status: 'missed',
          interpreterName: null,
          createdAt: '2026-10-04T10:00:00Z',
        }),
        item({ id: '4', interpreterName: 'Middle One', createdAt: '2026-10-03T10:00:00Z' }),
        item({
          id: '5',
          status: 'waiting',
          interpreterName: null,
          createdAt: '2026-10-06T10:00:00Z',
        }),
      ]);
    renderPage();
    const recent = (await screen.findByRole('heading', { name: 'Recent sessions' })).closest(
      'section',
    )!;
    const rows = await within(recent).findAllByRole('listitem');
    expect(rows.map((row) => within(row).getByRole('link').getAttribute('href'))).toEqual([
      '/dashboard/staff/sessions/2',
      '/dashboard/staff/sessions/3',
      '/dashboard/staff/sessions/4',
    ]);
    expect(within(recent).queryByText('Oldest One')).not.toBeInTheDocument();
    expect(within(recent).getByRole('link', { name: /View all sessions/ })).toHaveAttribute(
      'href',
      '/dashboard/staff/sessions',
    );
  });

  it('still opens when the sessions cannot be loaded', async () => {
    source.load = () => Promise.reject(new Error('offline'));
    renderPage();
    expect(await screen.findByText('Your past sessions will show here.')).toBeInTheDocument();
    expect(screen.getByText('No sessions this day.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Start interpreter session/ })).toBeInTheDocument();
  });

  it('keeps the calendar, with the month and today picked, and today’s sessions in it', async () => {
    source.load = () =>
      Promise.resolve([item({ id: '7', interpreterName: 'Amina Okafor', createdAt: TODAY })]);
    renderPage();
    const calendar = screen.getByRole('region', { name: 'Calendar' });
    expect(within(calendar).getByRole('button', { name: 'Next month' })).toBeInTheDocument();
    expect(await within(calendar).findByRole('link', { name: /Amina Okafor/ })).toHaveAttribute(
      'href',
      '/dashboard/staff/sessions/7',
    );
  });
});
