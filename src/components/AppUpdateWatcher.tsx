import { useEffect } from 'react';

const CHECK_INTERVAL_MS = 30_000;
const VERSION_URL = `/version.json?current=${encodeURIComponent(__APP_VERSION__)}`;

/** Silently reloads the current app when a newer deployment is available. */
export function AppUpdateWatcher() {
  useEffect(() => {
    if (!import.meta.env.PROD) return;

    let disposed = false;
    let checkInProgress = false;
    let reloadRequested = false;

    const checkForUpdate = async () => {
      if (checkInProgress || reloadRequested) return;
      checkInProgress = true;
      try {
        const response = await fetch(VERSION_URL, { cache: 'no-store' });
        if (!response.ok) return;
        const result = (await response.json()) as { version?: unknown };
        if (!disposed && typeof result.version === 'string' && result.version !== __APP_VERSION__) {
          reloadRequested = true;
          window.location.reload();
        }
      } catch {
        // A temporary network failure should not interrupt the current session.
      } finally {
        checkInProgress = false;
      }
    };

    const interval = window.setInterval(() => void checkForUpdate(), CHECK_INTERVAL_MS);
    document.addEventListener('visibilitychange', checkForUpdate);
    void checkForUpdate();

    return () => {
      disposed = true;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', checkForUpdate);
    };
  }, []);

  return null;
}
