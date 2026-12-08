import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAdministrators, messageAdministrators } from '../../services/institutionAdmins';
import { MessageAdministrator } from './MessageAdministrator';

vi.mock('../../services/institutionAdmins', () => ({
  getAdministrators: vi.fn(),
  messageAdministrators: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(getAdministrators)
    .mockReset()
    .mockResolvedValue([{ name: 'Dr Okello', email: 'okello@mulago.example' }]);
  vi.mocked(messageAdministrators).mockReset().mockResolvedValue({ id: 1, sent_to: 1 });
});

describe('MessageAdministrator', () => {
  it('shows who the administrators are', async () => {
    render(<MessageAdministrator />);
    expect(await screen.findByRole('link', { name: 'okello@mulago.example' })).toHaveAttribute(
      'href',
      'mailto:okello@mulago.example',
    );
    expect(screen.getByText('Dr Okello')).toBeInTheDocument();
  });

  it('sends a message to them and says replies come by email', async () => {
    const user = userEvent.setup();
    render(<MessageAdministrator />);
    await user.type(screen.getByLabelText('Subject'), 'Minutes running low');
    await user.type(screen.getByLabelText('Message'), 'Can we add minutes before Friday?');
    await user.click(screen.getByRole('button', { name: /Send to my administrators/ }));

    expect(messageAdministrators).toHaveBeenCalledWith(
      'Minutes running low',
      'Can we add minutes before Friday?',
    );
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Your administrators will reply'),
    );
  });
});
