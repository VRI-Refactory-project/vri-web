import { useEffect } from 'react';
import { syncWebPush, webPushSupported } from '../../services/webPush';

/** Do not ask the server again more often than this when the person comes back to the tab. */
const RESYNC_AFTER_MS = 5 * 60 * 1000;

/**
 * Keeps the browser's notification subscription tied to whoever is signed in.
 *
 * Without this, a browser was only registered from a Settings page. If someone else had used the
 * browser, or the server had switched the subscription off, the signed-in person stopped getting
 * notifications until they happened to open Settings. Nothing is shown and nobody is asked for
 * permission here: it only re-registers a subscription the person already allowed in this browser.
 */
export function WebPushSync({ userId }: { userId: string }) {
  useEffect(() => {
    if (!webPushSupported()) return;

    let lastSync = 0;
    const sync = () => {
      lastSync = Date.now();
      void syncWebPush().catch(() => {
        // Not being able to refresh the registration must never get in the way of using the app.
      });
    };

    sync();

    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastSync > RESYNC_AFTER_MS) {
        sync();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [userId]);

  return null;
}
