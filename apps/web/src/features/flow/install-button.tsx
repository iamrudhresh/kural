'use client';

import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';

// The browser's own install prompt, offered as one button. Hidden once installed, and on
// browsers (iPhone Safari) that only install through Share → Add to Home Screen.
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export function InstallButton() {
  const [ask, setAsk] = useState<InstallEvent | null>(null);
  useEffect(() => {
    const keep = (e: Event) => { e.preventDefault(); setAsk(e as InstallEvent); };
    const done = () => setAsk(null);
    window.addEventListener('beforeinstallprompt', keep);
    window.addEventListener('appinstalled', done);
    return () => { window.removeEventListener('beforeinstallprompt', keep); window.removeEventListener('appinstalled', done); };
  }, []);
  if (!ask) return null;
  return (
    <button
      type="button"
      onClick={() => { void ask.prompt(); void ask.userChoice.finally(() => setAsk(null)); }}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-primary p-2 sm:px-2.5 sm:py-1.5 text-sm font-semibold text-primary-foreground"
    >
      <Download className="size-4" aria-hidden /> <span className="sr-only sm:not-sr-only">Install</span>
    </button>
  );
}
