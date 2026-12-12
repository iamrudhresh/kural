'use client';

import { useSyncExternalStore } from 'react';
import { browserVoice } from '@/lib/voice';
import { createPlatform, type Platform, type PlatformState } from '@/lib/flow/platform';
import { browserKV, emptyFlowData } from '@/lib/flow/store';
import { startTeamSync } from './team-sync';

// One platform per tab, shared by every Flow page, so the store, the hub and the
// khata see the same installed skills and the same book.
let platform: Platform | null = null;

export function getPlatform(): Platform {
  if (!platform) {
    platform = createPlatform({
      kv: browserKV(),
      speak: (text, lang) => browserVoice.speak(text, lang),
    });
    // Another tab saved: pick it up, so two open tabs never overwrite each other's book.
    if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === 'flow.v1') platform?.reload(); });
    if (typeof window !== 'undefined') startTeamSync(platform);
  }
  return platform;
}

// The server has no localStorage; it renders the empty state and the client fills in.
const SERVER: PlatformState = { data: emptyFlowData(), turn: null, history: [] };

export function usePlatform(): [PlatformState, Platform | null] {
  const state = useSyncExternalStore(
    (fn) => getPlatform().subscribe(fn),
    () => getPlatform().getState(),
    () => SERVER,
  );
  return [state, typeof window === 'undefined' ? null : getPlatform()];
}
