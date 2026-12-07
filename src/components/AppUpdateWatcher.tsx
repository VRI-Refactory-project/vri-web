import { useEffect, useState } from 'react';

const CHECK_INTERVAL_MS = 60_000;
const IDLE_BEFORE_RELOAD_MS = 90_000;
const VERSION_URL = `/version.json?current=${encodeURIComponent(__APP_VERSION__)}`;

function isEditingField() {
  const active = document.activeElement;
  return (
    active instanceof HTMLElement &&
    (active.isContentEditable ||
      active.matches('input:not([type="button"]):not([type="submit"]), textarea, select'))
  );
}

/** Checks for a deployed build and refreshes the app after the person has been idle. */
export function AppUpdateWatcher() {
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    if (!import.meta.env.PROD) return;

    let disposed = false;
    let reloadTimer: number | undefined;
    let checkInProgress = false;

    const reloadWhenSafe = () => {
      if (disposed || !updateAvailable || document.hidden || isEditingField()) return;
      window.location.reload();
    };

    const scheduleReload = () => {
      if (reloadTimer !== undefined) window.clearTimeout(reloadTimer);
      if (!updateAvailable) return;
      reloadTimer = window.setTimeout(reloadWhenSafe, IDLE_BEFORE_RELOAD_MS);
    };

    const checkForUpdate = async () => {
      if (checkInProgress || document.hidden) return;
      checkInProgress = true;
      try {
        const response = await fetch(VERSION_URL, { cache: 'no-store' });
        if (!response.ok) return;
        const result = (await response.json()) as { version?: unknown };
        if (!disposed && typeof result.version === 'string' && result.version !== __APP_VERSION__) {
          setUpdateAvailable(true);
        }
      } catch {
        // A temporary network failure should not interrupt the current session.
      } finally {
        checkInProgress = false;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) return;
      void checkForUpdate();
      scheduleReload();
    };
    const onActivity = () => scheduleReload();

    void checkForUpdate();
    const interval = window.setInterval(() => void checkForUpdate(), CHECK_INTERVAL_MS);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pointerdown', onActivity, { passive: true });
    window.addEventListener('keydown', onActivity);
    window.addEventListener('input', onActivity);
    window.addEventListener('focus', onActivity);
    document.addEventListener('focusout', onActivity);
    if (updateAvailable) scheduleReload();

    return () => {
      disposed = true;
      window.clearInterval(interval);
      if (reloadTimer !== undefined) window.clearTimeout(reloadTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
      window.removeEventListener('input', onActivity);
      window.removeEventListener('focus', onActivity);
      document.removeEventListener('focusout', onActivity);
    };
  }, [updateAvailable]);

  if (!updateAvailable) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        zIndex: 9999,
        right: 16,
        bottom: 16,
        maxWidth: 360,
        padding: '12px 16px',
        borderRadius: 12,
        background: '#1f174b',
        color: '#fff',
        boxShadow: '0 8px 28px rgb(15 23 42 / 24%)',
        font: '500 14px/1.5 Manrope, sans-serif',
      }}
    >
      A new version is ready. This page will update automatically when you are idle.
      <button
        type="button"
        onClick={() => window.location.reload()}
        style={{
          display: 'block',
          marginTop: 8,
          padding: 0,
          border: 0,
          background: 'transparent',
          color: 'inherit',
          font: 'inherit',
          fontWeight: 700,
          textDecoration: 'underline',
          cursor: 'pointer',
        }}
      >
        Update now
      </button>
    </div>
  );
}
