import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { changeAdminPassword } from './adminSettings';

vi.mock('./api', () => ({ api: vi.fn() }));

describe('changeAdminPassword', () => {
  afterEach(() => vi.clearAllMocks());

  it('sends both password entries to the administrator password endpoint', async () => {
    vi.mocked(api).mockResolvedValue(undefined);

    await changeAdminPassword({
      currentPassword: 'OldPassword1',
      newPassword: 'NewPassword2',
      confirmPassword: 'NewPassword2',
    });

    expect(api).toHaveBeenCalledWith('/api/v1/administration/change-password/', {
      method: 'POST',
      body: JSON.stringify({
        current_password: 'OldPassword1',
        new_password: 'NewPassword2',
        confirm_password: 'NewPassword2',
      }),
    });
  });
});
