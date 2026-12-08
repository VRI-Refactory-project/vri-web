import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../auth/authContext';
import type { AuthSession } from '../../types';
import { AdminLayout } from './AdminLayout';

vi.mock('../../services/admin', () => ({
  fetchAdminSummary: vi.fn().mockResolvedValue({ pendingVerifications: 0 }),
}));
vi.mock('../../services/support', () => ({
  getAdminSupportRequests: vi.fn().mockResolvedValue({ count: 0 }),
}));

const session: AuthSession = {
  token: 'test-access-token',
  refreshToken: 'test-refresh-token',
  user: { id: '9', name: 'Admin User', role: 'admin', mustChangePassword: false },
};

describe('AdminLayout account navigation', () => {
  it('opens the administrator profile from View account', async () => {
    const user = userEvent.setup();
    const router = createMemoryRouter(
      [
        {
          path: '/dashboard/admin',
          element: <AdminLayout />,
          children: [
            { path: 'settings', element: <p>Settings page</p> },
            { path: 'profile', element: <p>Profile page</p> },
          ],
        },
      ],
      { initialEntries: ['/dashboard/admin/settings'] },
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

    await user.click(screen.getByRole('link', { name: /View account/i }));

    expect(await screen.findByText('Profile page')).toBeInTheDocument();
    expect(screen.queryByText('Settings page')).not.toBeInTheDocument();
  });
});
