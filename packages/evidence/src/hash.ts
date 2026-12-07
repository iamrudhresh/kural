// SHA-256 over WebCrypto, which Node 22 and every target browser both provide.
//
// Using the same implementation on both sides is the point: a digest computed on
// the worker's phone has to match the one a verifier recomputes later, and the
// cheapest way to guarantee that is to run identical code.

import { canonicalise, type Canonical } from './canonical.ts';

const hex = (buf: ArrayBuffer) =>
  Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

/** Lowercase hex SHA-256 of raw bytes — used for audio clips. */
export async function sha256Bytes(bytes: BufferSource): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', bytes));
}

/** Lowercase hex SHA-256 of a record, via the canonical encoding. */
export async function sha256Record(value: Canonical): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalise(value));
  return hex(await crypto.subtle.digest('SHA-256', bytes));
}

/** The genesis link: what the first record in a chain points back to. */
export const GENESIS = '0'.repeat(64);
