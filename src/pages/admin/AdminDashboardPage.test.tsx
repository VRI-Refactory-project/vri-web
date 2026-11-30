import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider, useSearchParams } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../features/auth/authContext';
import { AdminDashboardPage } from './AdminDashboardPage';
import {
  fetchActivityFeed,
  fetchAdminSummary,
  fetchInterpreterAvailability,
  fetchInterpreterPerformance,
  fetchSessionActivity,
  fetchUpcomingSessions,
  fetchUserGrowth,
  fetchVerificationStatus,
} from '../../services/admin';
import { fetchAllAdminUsers } from '../../services/adminUsers';
import { fetchInstitutions } from '../../services/institutions';
import { fetchLiveSessions } from '../../services/adminSessions';
import { fetchNotifications } from '../../services/notifications';

vi.mock('../../services/admin', () => ({
  fetchAdminSummary: vi.fn(),
  fetchSessionActivity: vi.fn(),
  fetchActivityFeed: vi.fn(),
  fetchUserGrowth: vi.fn(),
  fetchInterpreterPerformance: vi.fn(),
  fetchVerificationStatus: vi.fn(),
  fetchUpcomingSessions: vi.fn(),
  fetchInterpreterAvailability: vi.fn(),
}));
vi.mock('../../services/adminUsers', () => ({ fetchAllAdminUsers: vi.fn() }));
vi.mock('../../services/institutions', () => ({ fetchInstitutions: vi.fn() }));
vi.mock('../../services/adminSessions', () => ({
  fetchLiveSessions: vi.fn(),
  matchesSearch: (
    session: { id: number; requester: { name: string }; sector: string },
    query: string,
  ) =>
    String(session.id) === query ||
    session.requester.name.toLowerCase().includes(query.toLowerCase()) ||
    session.sector.toLowerCase().includes(query.toLowerCase()),
}));
vi.mock('../../services/notifications', () => ({
  fetchNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
}));
vi.mock('../../features/community/useInterval', () => ({ useInterval: vi.fn() }));

const session = {
  token: 'token',
  refreshToken: 'refresh',
  user: { id: '1', name: 'Admin User', role: 'admin' as const, mustChangePassword: false },
};

function SearchDestination() {
  const [params] = useSearchParams();
  return <p>Destination query: {params.get('search')}</p>;
}

function renderDashboard() {
  const router = createMemoryRouter(
    [
      { path: '/dashboard/admin', element: <AdminDashboardPage /> },
      { path: '/dashboard/admin/users', element: <SearchDestination /> },
      { path: '/dashboard/admin/institutions', element: <SearchDestination /> },
      { path: '/dashboard/admin/sessions', element: <SearchDestination /> },
    ],
    { initialEntries: ['/dashboard/admin'] },
  );

  render(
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
  return router;
}

describe('AdminDashboardPage search', () => {
  afterEach(() => vi.clearAllMocks());

  it('searches users, institutions, and live sessions and opens a filtered admin list', async () => {
    vi.mocked(fetchAdminSummary).mockResolvedValue({
      totalUsers: 0,
      dhhUsers: 0,
      institutions: 0,
      interpreters: 0,
      pendingVerifications: 0,
      top_session_types: [],
    });
    vi.mocked(fetchSessionActivity).mockResolvedValue([]);
    vi.mocked(fetchActivityFeed).mockResolvedValue([]);
    vi.mocked(fetchUserGrowth).mockResolvedValue([]);
    vi.mocked(fetchInterpreterPerformance).mockResolvedValue({
      avgResponseTime: '0m 0s',
      completionRate: '0%',
      responseTrend: '+0%',
      completionTrend: '+0%',
    });
    vi.mocked(fetchVerificationStatus).mockResolvedValue({
      approved: 0,
      pending: 0,
      rejected: 0,
      flagged: 0,
      total: 0,
    });
    vi.mocked(fetchUpcomingSessions).mockResolvedValue([]);
    vi.mocked(fetchInterpreterAvailability).mockResolvedValue({
      total: 0,
      available: 0,
      unavailable: 0,
      interpreters: [],
    });
    vi.mocked(fetchNotifications).mockResolvedValue([]);
    vi.mocked(fetchAllAdminUsers).mockResolvedValue([
      {
        id: '2',
        name: 'Rita Nambasa',
        email: 'rita@example.com',
        phone: '',
        role: 'deaf',
        verificationStatus: 'verified',
        registeredAt: '2026-11-24',
        lastActive: '',
      },
    ]);
    vi.mocked(fetchInstitutions).mockResolvedValue([
      {
        id: '7',
        name: 'Rita Clinic',
        registrationNumber: 'REG-7',
        email: 'clinic@example.com',
        phone: '',
        address: '',
        sector: 'HOSPITAL',
      } as Awaited<ReturnType<typeof fetchInstitutions>>[number],
    ]);
    vi.mocked(fetchLiveSessions).mockResolvedValue([
      {
        id: 19,
        requester: { name: 'Rita Nambasa', role: 'deaf', role_label: 'DHH User' },
        interpreter: null,
        sector: 'Hospital',
        session_type: 'GENERAL',
        status_label: 'Waiting',
      } as Awaited<ReturnType<typeof fetchLiveSessions>>[number],
    ]);

    const user = userEvent.setup();
    renderDashboard();
    const search = screen.getByRole('searchbox', {
      name: 'Search users, institutions or live sessions',
    });
    await user.type(search, 'Rita');
    await user.keyboard('{Enter}');

    expect(await screen.findByText(/Users \(1\)/)).toBeInTheDocument();
    expect(screen.getByText('Rita Nambasa')).toBeInTheDocument();
    expect(screen.getByText(/Institutions \(1\)/)).toBeInTheDocument();
    expect(screen.getByText('Rita Clinic')).toBeInTheDocument();
    expect(screen.getByText(/Live sessions \(1\)/)).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'View all' })[1]);
    expect(await screen.findByText('Destination query: Rita')).toBeInTheDocument();
  });
});
