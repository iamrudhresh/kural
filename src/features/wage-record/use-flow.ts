'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { browserStore } from '@/lib/store';
import type { Place, Understanding } from '@kural/core';
import { browserVoice } from '@/lib/voice';
import { deviceSealer } from '@/lib/sealer';
import { anchorHead } from '@/lib/anchor';
import { startOtp, termsDigest, verifyOtp } from '@/lib/attest-client';
import { transcribeClip } from '@/lib/transcribe-client';
import { createFlow, initialState, type Deps } from './controller';

async function parse(body: Record<string, unknown>): Promise<Understanding> {
  const res = await fetch('/api/parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error('parse failed');
  return res.json();
}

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
  parse,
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
  useEffect(() => { void flow.init(window.location.search); }, [flow]);
  return { flow, state };
}
