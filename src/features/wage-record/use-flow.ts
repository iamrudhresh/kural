'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { browserStore } from '@/lib/store';
import type { Place } from '@kural/core';
import { understandWith } from '@/lib/parse-client';
import { browserVoice } from '@/lib/voice';
import { deviceSealer } from '@/lib/sealer';
import { anchorHead } from '@/lib/anchor';
import { startOtp, termsDigest, verifyOtp } from '@/lib/attest-client';
import { transcribeClip } from '@/lib/transcribe-client';
import { createFlow, initialState, type Deps } from './controller';

function place(): Promise<Place | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude.toFixed(4), lon: p.coords.longitude.toFixed(4) }),
      () => resolve(null),
      { timeout: 3000, maximumAge: 600000 },
    );
  });
}

const browser: Deps = {
  voice: browserVoice,
  store: browserStore,
  parse: (body) => understandWith((...args) => fetch(...args))(body),
  place,
  transcribe: transcribeClip,
  now: () => Date.now(),
  sealer: deviceSealer,
  anchor: anchorHead,
  attest: { terms: termsDigest, start: startOtp, verify: verifyOtp },
};

/** One flow per page, with its state wired into React. */
export function useFlow() {
  const [flow] = useState(() => createFlow(browser));
  const state = useSyncExternalStore(flow.subscribe, flow.getState, () => initialState);
  useEffect(() => {
    const search = window.location.search;
    // A sentence handed over by Flow is used once; a reload must not submit it again.
    if (new URLSearchParams(search).has('say')) window.history.replaceState(null, '', window.location.pathname);
    void flow.init(search);
  }, [flow]);
  return { flow, state };
}
