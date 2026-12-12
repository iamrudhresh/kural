// A one-time code, with nothing kept on the server between the two requests.
//
// The obvious way to do this is a table of pending codes. We cannot: the app
// runs as serverless functions, so the request that sends the code and the
// request that checks it are not guaranteed to reach the same instance, and a
// shared store would be the first database in a project whose whole claim is
// that it does not have one.
//
// So the challenge carries itself. The server returns an opaque blob holding
// the number, what is being confirmed, and an expiry — stamped with an HMAC
// over all of that PLUS the code, which is never in the blob. On the way back
// the client returns the blob and the code; the server recomputes the HMAC and
// compares. A matching tag can only mean the submitted code was the one sent.
//
// What this does not defend against, and nothing stateless can: a client may
// retry a challenge as often as it likes, because there is no counter to
// increment. A six-digit code is a million guesses, the window is five minutes
// and the attacker would have to be the worker attacking his own record — but
// a deployment that mattered would put a rate limit in front of /verify.

import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

export type Challenge = {
  /** E.164. */
  phone: string;
  /** Digest of the job terms being confirmed. */
  bind: string;
  /** Epoch ms. */
  exp: number;
  nonce: string;
  /** 'screen' means no SMS was sent, so the code shows nothing about the number. */
  delivery: 'sms' | 'screen';
  /** HMAC over everything above and the code. */
  tag: string;
};

export const CODE_TTL_MS = 5 * 60 * 1000;

export class OtpError extends Error {
  reason: 'bad phone' | 'bad challenge' | 'expired' | 'wrong code' | 'not configured';
  constructor(reason: OtpError['reason'], message?: string) {
    super(message ?? reason);
    this.name = 'OtpError';
    this.reason = reason;
  }
}

/**
 * Indian mobile numbers, to E.164.
 *
 * Deliberately narrow: this is a Tamil Nadu construction site, and quietly
 * accepting a malformed number would mean sealing a number nobody can trace.
 */
export function normalisePhone(input: string): string {
  const digits = (input || '').replace(/\D/g, '');
  const local = digits.startsWith('91') && digits.length === 12 ? digits.slice(2)
    : digits.startsWith('0') && digits.length === 11 ? digits.slice(1)
    : digits;

  if (!/^[6-9]\d{9}$/.test(local)) {
    throw new OtpError('bad phone', 'not an Indian mobile number');
  }
  return `+91${local}`;
}

/** Six digits, uniformly. `randomInt` is rejection-sampled, `% 1000000` is not. */
export const generateCode = (): string => String(randomInt(0, 1_000_000)).padStart(6, '0');

const tagFor = (secret: string, c: Omit<Challenge, 'tag'>, code: string) =>
  createHmac('sha256', secret).update([c.phone, c.bind, c.exp, c.nonce, c.delivery, code].join('\u0000')).digest('hex');

export function buildChallenge(
  secret: string,
  phone: string,
  bind: string,
  code: string,
  now: number,
  delivery: Challenge['delivery'] = 'screen',
): Challenge {
  const body = { phone, bind, exp: now + CODE_TTL_MS, nonce: randomBytes(12).toString('hex'), delivery };
  return { ...body, tag: tagFor(secret, body, code) };
}

const sameTag = (a: string, b: string) => {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  // timingSafeEqual throws on a length mismatch, which would itself leak.
  return left.length === right.length && timingSafeEqual(left, right);
};

function isChallenge(value: unknown): value is Challenge {
  if (typeof value !== 'object' || value === null) return false;
  const c = value as Record<string, unknown>;
  return (
    typeof c.phone === 'string' &&
    typeof c.bind === 'string' &&
    typeof c.exp === 'number' &&
    Number.isFinite(c.exp) &&
    typeof c.nonce === 'string' &&
    (c.delivery === 'sms' || c.delivery === 'screen') &&
    typeof c.tag === 'string'
  );
}

/** Throws OtpError unless this code is the one that was sent for this challenge. */
export function checkChallenge(
  secret: string,
  challenge: unknown,
  code: string,
  now: number,
): Challenge {
  if (!isChallenge(challenge)) throw new OtpError('bad challenge');
  if (now > challenge.exp) throw new OtpError('expired');
  if (!/^\d{6}$/.test(code || '')) throw new OtpError('wrong code');

  const expected = tagFor(secret, challenge, code);
  if (!sameTag(expected, challenge.tag)) throw new OtpError('wrong code');

  return challenge;
}

/** A 64-hex digest, and nothing else, because it goes into a signed statement. */
export function checkBind(bind: unknown): string {
  if (typeof bind !== 'string' || !/^[0-9a-f]{64}$/.test(bind)) {
    throw new OtpError('bad challenge', 'bind must be a SHA-256 digest');
  }
  return bind;
}
