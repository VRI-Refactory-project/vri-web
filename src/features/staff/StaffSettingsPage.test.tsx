import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StaffSettingsPage } from './StaffSettingsPage';

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  logout: vi.fn(),
  changePassword: vi.fn(),
  loadNotificationSettings: vi.fn(),
  saveNotificationSettings: vi.fn(),
}));

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ login: mocks.login, logout: mocks.logout }),
}));

vi.mock('../../services/auth', () => ({
  changePassword: mocks.changePassword,
}));

vi.mock('../../components/BrowserNotificationsCard', () => ({
  BrowserNotificationsCard: () => null,
}));

vi.mock('../interpreter/notificationSettings', () => ({
  loadNotificationSettings: mocks.loadNotificationSettings,
  saveNotificationSettings: mocks.saveNotificationSettings,
}));

const GOOD = 'Str0ng!Passw0rd#';

const DEFAULT_NOTIFICATIONS = {
  sessionRequests: true,
  sessionReminders: true,
  productUpdates: false,
};

async function fill(current: string, next: string, confirm: string) {
  const user = userEvent.setup();

  // Open the password form.
  await user.click(screen.getByRole('button', { name: /change password/i }));

  // Fill in the password fields.
  await user.type(screen.getByLabelText('Current password'), current);
  await user.type(screen.getByLabelText('New password'), next);
  await user.type(screen.getByLabelText('Confirm new password'), confirm);

  // Submit the form by pressing Enter in the last password field.
  await user.keyboard('{Enter}');

  return user;
}

beforeEach(() => {
  vi.clearAllMocks();

  mocks.loadNotificationSettings.mockResolvedValue(DEFAULT_NOTIFICATIONS);

  mocks.saveNotificationSettings.mockImplementation(async (settings) => settings);
});

const renderSettings = () =>
  render(
    <MemoryRouter>
      <StaffSettingsPage />
    </MemoryRouter>,
  );

describe('StaffSettingsPage', () => {
  it('links to Help & Support from Settings', async () => {
    renderSettings();

    expect(await screen.findByRole('link', { name: /Open Help & Support/ })).toHaveAttribute(
      'href',
      '/dashboard/staff/help',
    );
    const headings = screen
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.textContent);
    expect(headings.indexOf('Help & Support')).toBeLessThan(headings.indexOf('Account'));
  });

  // PASSWORD TESTS

  it('changes the password and stores the fresh session', async () => {
    const session = { token: 't' };
    mocks.changePassword.mockResolvedValue(session);

    renderSettings();

    await fill('OldPass!1', GOOD, GOOD);

    await waitFor(() => {
      expect(mocks.changePassword).toHaveBeenCalledWith('OldPass!1', GOOD);
    });

    expect(mocks.login).toHaveBeenCalledWith(session);
    expect(await screen.findByText('Your password has been changed.')).toBeInTheDocument();
  });
  it('clears password fields when the form is cancelled', async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.click(screen.getByRole('button', { name: /change password/i }));

    await user.type(screen.getByLabelText('Current password'), 'OldPass!1');
    await user.type(screen.getByLabelText('New password'), GOOD);
    await user.type(screen.getByLabelText('Confirm new password'), GOOD);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByLabelText('Current password')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /change password/i }));

    expect(screen.getByLabelText('Current password')).toHaveValue('');
    expect(screen.getByLabelText('New password')).toHaveValue('');
    expect(screen.getByLabelText('Confirm new password')).toHaveValue('');
  });

  it('does not call the server when the passwords differ', async () => {
    renderSettings();

    await fill('OldPass!1', GOOD, GOOD + 'x');

    expect(await screen.findByText('Passwords do not match.')).toBeInTheDocument();

    expect(mocks.changePassword).not.toHaveBeenCalled();
  });

  it('shows an error when the server refuses', async () => {
    mocks.changePassword.mockRejectedValue(new Error('nope'));

    renderSettings();

    await fill('OldPass!1', GOOD, GOOD);

    const passwordForm = screen.getByRole('button', { name: /update password/i }).closest('form');

    expect(passwordForm).not.toBeNull();

    expect(await within(passwordForm!).findByRole('alert')).toHaveTextContent(
      'We could not reach the server.',
    );

    expect(mocks.login).not.toHaveBeenCalled();
  });

  // NOTIFICATION TESTS

  it('loads saved notification preferences', async () => {
    mocks.loadNotificationSettings.mockResolvedValue({
      sessionRequests: false,
      sessionReminders: true,
      productUpdates: false,
    });

    renderSettings();

    expect(await screen.findByRole('switch', { name: 'Session updates' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Session requests' })).not.toBeChecked();
    expect(screen.getByRole('switch', { name: 'System notifications' })).not.toBeChecked();

    expect(mocks.loadNotificationSettings).toHaveBeenCalledTimes(1);
  });

  it('shows an error when notification preferences fail to load', async () => {
    mocks.loadNotificationSettings.mockRejectedValue(new Error('Network error'));

    renderSettings();

    expect(
      await screen.findByText('Could not load notification preferences. Please refresh the page.'),
    ).toBeInTheDocument();
  });

  it('saves a changed notification preference', async () => {
    const user = userEvent.setup();

    renderSettings();

    const sessionUpdates = await screen.findByRole('switch', {
      name: 'Session updates',
    });

    expect(sessionUpdates).toBeChecked();

    await user.click(sessionUpdates);

    await waitFor(() => {
      expect(mocks.saveNotificationSettings).toHaveBeenCalledWith({
        ...DEFAULT_NOTIFICATIONS,
        sessionReminders: false,
      });
    });

    await waitFor(() => {
      expect(sessionUpdates).not.toBeChecked();
    });
  });

  it('restores the previous notification preference when saving fails', async () => {
    const user = userEvent.setup();

    mocks.saveNotificationSettings.mockRejectedValueOnce(new Error('Network error'));

    renderSettings();

    const sessionUpdates = await screen.findByRole('switch', {
      name: 'Session updates',
    });

    expect(sessionUpdates).toBeChecked();

    await user.click(sessionUpdates);

    expect(
      await screen.findByText('Could not save this notification preference. Please try again.'),
    ).toBeInTheDocument();

    expect(sessionUpdates).toBeChecked();
  });

  // SIGN-OUT TESTS

  it('shows a confirmation dialog without signing out immediately', async () => {
    renderSettings();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Sign out' }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();

    expect(
      screen.getByText('Are you sure you want to sign out of SignConnect on this device?'),
    ).toBeInTheDocument();

    expect(mocks.logout).not.toHaveBeenCalled();
  });

  it('closes the confirmation dialog when Cancel is clicked', async () => {
    renderSettings();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Sign out' }));

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mocks.logout).not.toHaveBeenCalled();
  });

  it('signs out after confirmation', async () => {
    renderSettings();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Sign out' }));

    const dialog = screen.getByRole('dialog');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Sign out' }));

    expect(mocks.logout).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
