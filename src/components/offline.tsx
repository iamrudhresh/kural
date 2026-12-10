'use client';

// Keeps the app opening with no network, and says what stops working then.

import { useEffect, useSyncExternalStore } from 'react';

function watch(changed: () => void) {
  window.addEventListener('online', changed);
  window.addEventListener('offline', changed);
  return () => {
    window.removeEventListener('online', changed);
    window.removeEventListener('offline', changed);
  };
}

export function Offline() {
  const online = useSyncExternalStore(watch, () => navigator.onLine, () => true);

  useEffect(() => {
    // In development a service worker would serve yesterday's code.
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    void navigator.serviceWorker.register('/sw.js').catch(() => {});
    // Ask the browser not to clear the record when the phone runs short of space.
    void navigator.storage?.persist?.().catch(() => {});
  }, []);

  if (online) return null;
  return (
    <p role="status" className="bg-marigold/30 px-4 py-2 text-center text-sm print:hidden">
      இணையம் இல்லை: தட்டச்சு அல்லது பொத்தான்கள் பயன்படுத்துங்க. / No internet: speaking may not work. Type, or use the buttons.
    </p>
  );
}
