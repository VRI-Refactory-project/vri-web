import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../features/auth/authContext';
import type { AuthSession } from '../../types';
import {
  changeAdminPassword,
  fetchAdminProfile,
  updateAdminProfile,
} from '../../services/adminSettings';
import { AdminProfilePage } from './AdminProfilePage';

vi.mock('../../services/adminSettings', () => ({
  fetchAdminProfile: vi.fn(),
  updateAdminProfile: vi.fn(),
  changeAdminPassword: vi.fn(),
}));

const session: AuthSession = {
  token: 'test-access-token',
  refreshToken: 'test-refresh-token',
  user: { id: '9', name: 'Admin User', role: 'admin', mustChangePassword: false },
};

function renderProfile() {
  const router = createMemoryRouter(
    [{ path: '/dashboard/admin/profile', element: <AdminProfilePage /> }],
    { initialEntries: ['/dashboard/admin/profile'] },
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
}

describe('AdminProfilePage', () => {
  beforeEach(() => {
    vi.mocked(fetchAdminProfile).mockResolvedValue({
      name: 'Admin User',
      email: 'admin@example.com',
      phone: '+256700000000',
    });
    vi.mocked(updateAdminProfile).mockResolvedValue({
      name: 'Admin User',
      email: 'admin@example.com',
      phone: '+256700000000',
    });
    vi.mocked(changeAdminPassword).mockResolvedValue(undefined);
  });

  afterEach(() => vi.clearAllMocks());

  it('keeps sign out off the profile page', async () => {
    renderProfile();

    await screen.findByDisplayValue('admin@example.com');

    expect(screen.queryByRole('button', { name: /sign out/i })).not.toBeInTheDocument();
  });

  it('requires matching new password entries before saving', async () => {
    const user = userEvent.setup();
    renderProfile();

    await user.click(await screen.findByRole('button', { name: 'Edit profile' }));
    await user.type(screen.getByLabelText('Current password'), 'CurrentPassword1');
    await user.type(screen.getByLabelText('New password'), 'NewPassword2');
    await user.type(screen.getByLabelText('Confirm new password'), 'DifferentPassword3');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Passwords do not match')).toBeInTheDocument();
    expect(changeAdminPassword).not.toHaveBeenCalled();
  });
});
