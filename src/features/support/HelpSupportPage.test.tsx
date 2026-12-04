import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { HelpSupportPage, type SupportAudience } from './HelpSupportPage';

vi.mock('../../services/support', () => ({
  getMySupportRequests: vi.fn().mockResolvedValue({
    count: 0,
    next: null,
    previous: null,
    results: [],
  }),
  submitSupportRequest: vi.fn(),
}));

const SETTINGS_PATHS: [SupportAudience, string][] = [
  ['deaf', '/dashboard/deaf/settings'],
  ['interpreter', '/dashboard/interpreter/settings'],
  ['institution_admin', '/dashboard/institution/settings'],
  ['institution_staff', '/dashboard/staff/settings'],
];

describe('HelpSupportPage', () => {
  it.each(SETTINGS_PATHS)('returns %s users to their Settings page', async (audience, path) => {
    render(
      <MemoryRouter initialEntries={['/help']}>
        <Routes>
          <Route path="/help" element={<HelpSupportPage audience={audience} />} />
          <Route path={path} element={<h1>Settings page</h1>} />
        </Routes>
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole('link', { name: /back to settings/i }));

    expect(screen.getByRole('heading', { name: 'Settings page' })).toBeInTheDocument();
  });
});
