import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { SessionsHubPage } from './SessionsHubPage';

afterEach(cleanup);

describe('SessionsHubPage', () => {
  it('shows session history without duplicate details or confirmation cards', () => {
    render(
      <MemoryRouter>
        <SessionsHubPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: /Start session/ }).getAttribute('href')).toBe(
      '/dashboard/deaf/sessions/new',
    );
    expect(screen.getByRole('link', { name: /My booked sessions/ }).getAttribute('href')).toBe(
      '/dashboard/deaf/sessions/booked',
    );
    expect(screen.getByRole('link', { name: /Session history/ }).getAttribute('href')).toBe(
      '/dashboard/deaf/sessions/history',
    );
    expect(screen.queryByText('Session details')).not.toBeInTheDocument();
    expect(screen.queryByText('Session confirmation')).not.toBeInTheDocument();
    expect(screen.queryByText('Soon')).not.toBeInTheDocument();
  });
});
