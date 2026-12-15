import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { VideoTile } from './VideoTile';

describe('VideoTile names and tags', () => {
  it('shows the Interpreter tag under the name', () => {
    render(<VideoTile name="Amina Okafor" role="interpreter" />);
    expect(screen.getByText('Interpreter')).toBeInTheDocument();
  });

  it('shows the Hearing guest tag under the name', () => {
    render(<VideoTile name="Peter" role="guest" />);
    expect(screen.getByText('Hearing guest')).toBeInTheDocument();
  });

  it('shows no tag for everyone else', () => {
    render(<VideoTile name="Sam" />);
    expect(screen.queryByText('Interpreter')).not.toBeInTheDocument();
    expect(screen.queryByText('Hearing guest')).not.toBeInTheDocument();
  });

  it('does not show a rename button on the tile', () => {
    render(<VideoTile name="Sam" />);
    expect(screen.queryByRole('button', { name: 'Rename yourself' })).not.toBeInTheDocument();
  });

  it('shows a raised hand on the tile', () => {
    render(<VideoTile name="Sam" handRaised />);
    expect(screen.getByRole('img', { name: 'Sam has a hand raised' })).toBeInTheDocument();
  });

  it('shows no hand when it is down', () => {
    render(<VideoTile name="Sam" />);
    expect(screen.queryByRole('img', { name: /hand raised/ })).not.toBeInTheDocument();
  });
});
