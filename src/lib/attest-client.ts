// Talking to our own server about a phone number.
//
// Kept out of the controller so the flow can be tested without a network, and
// out of @kural/evidence because that package must stay verifiable offline —
// it checks attestations, it does not fetch them.

import { bindDigest, type PublicKeyJwk, type SignedAttestation } from '@kural/evidence';
import type { Job } from '@kural/core';

export type Challenge = {
  phone: string; bind: string; exp: number; nonce: string; tag: string; delivery?: 'sms' | 'screen';
};

export type StartResult = {
  challenge: Challenge;
  /** 'sms' when it was really sent; 'screen' when there is no gateway. */
  delivery: 'sms' | 'screen';
  /** Present only on the 'screen' path. */
  code?: string;
  expiresAt: number;
};

export type Attested = SignedAttestation & { publicKey: PublicKeyJwk };

export class AttestError extends Error {
  reason: string;
  constructor(message: string, reason: string) {
    super(message);
    this.name = 'AttestError';
    this.reason = reason;
  }
}

/** What the maistry is agreeing to. Computed here, never taken from the server. */
export const termsDigest = (job: Job): Promise<string> =>
  bindDigest({ jobId: job.id, maistry: job.maistry, site: job.site, rate: job.rate });

async function post(url: string, body: unknown): Promise<unknown> {
  let reply: Response;
  try {
    reply = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
  } catch {
    throw new AttestError('no connection', 'offline');
  }

  const data = (await reply.json().catch(() => null)) as { error?: string; reason?: string } | null;
  if (!reply.ok) {
    throw new AttestError(data?.error || `the server answered ${reply.status}`, data?.reason || String(reply.status));
  }
  return data;
}

export const startOtp = (phone: string, bind: string): Promise<StartResult> =>
  post('/api/otp/start', { phone, bind }) as Promise<StartResult>;

export const verifyOtp = (challenge: Challenge, code: string): Promise<Attested> =>
  post('/api/otp/verify', { challenge, code }) as Promise<Attested>;
