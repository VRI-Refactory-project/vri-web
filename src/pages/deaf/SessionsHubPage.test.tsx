import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { SessionsHubPage } from './SessionsHubPage';

afterEach(cleanup);

describe('SessionsHubPage', () => {
  it('links session details to history and omits the unused confirmation card', () => {
    render(
      <MemoryRouter>
        <SessionsHubPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: /Start session/ }).getAttribute('href')).toBe(
      '/dashboard/deaf/sessions/new',
    );
    expect(screen.getByRole('link', { name: /Session history/ }).getAttribute('href')).toBe(
      '/dashboard/deaf/sessions/history',
    );
    expect(screen.getByRole('link', { name: /Session details/ }).getAttribute('href')).toBe(
      '/dashboard/deaf/sessions/history',
    );
    expect(screen.queryByText('Session confirmation')).not.toBeInTheDocument();
    expect(screen.queryByText('Soon')).not.toBeInTheDocument();
  });
});
