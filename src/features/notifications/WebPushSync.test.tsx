import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { syncWebPush, webPushSupported } from '../../services/webPush';
import { WebPushSync } from './WebPushSync';

vi.mock('../../services/webPush', () => ({
  webPushSupported: vi.fn(),
  syncWebPush: vi.fn(),
}));

describe('WebPushSync', () => {
  beforeEach(() => {
    vi.mocked(webPushSupported).mockReturnValue(true);
    vi.mocked(syncWebPush).mockReset();
    vi.mocked(syncWebPush).mockResolvedValue(true);
  });

  it('registers the browser for the signed-in person as soon as the app opens', () => {
    render(<WebPushSync userId="interpreter-1" />);
    expect(syncWebPush).toHaveBeenCalledTimes(1);
  });

  it('registers again when a different person signs in on the same browser', () => {
    const { rerender } = render(<WebPushSync userId="deaf-1" />);
    rerender(<WebPushSync userId="interpreter-1" />);
    expect(syncWebPush).toHaveBeenCalledTimes(2);
  });

  it('does nothing in a browser that cannot show notifications', () => {
    vi.mocked(webPushSupported).mockReturnValue(false);
    render(<WebPushSync userId="interpreter-1" />);
    expect(syncWebPush).not.toHaveBeenCalled();
  });

  it('never breaks the app when the server cannot be reached', async () => {
    vi.mocked(syncWebPush).mockRejectedValue(new Error('offline'));
    expect(() => render(<WebPushSync userId="interpreter-1" />)).not.toThrow();
    await Promise.resolve();
  });
});
