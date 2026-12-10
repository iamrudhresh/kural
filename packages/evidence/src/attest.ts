// Somebody proved they hold a phone number, and said so in a way we can check.
//
// This is the weakest link in the whole evidence layer, deliberately and
// visibly so. Everything else here is signed by a key that only the worker's
// phone holds, which is why we can say we are unable to forge his records.
// A phone-possession check cannot work that way: the maistry has no app and no
// key, so something else has to vouch for him, and that something is our
// server. We hold that key. We could forge one of these.
//
// Two consequences, both of which the UI states rather than hides:
//   1. A maistry attestation is evidence against the WORKER fabricating one
//      (he cannot sign it), not evidence against us.
//   2. It binds a phone NUMBER, not a person. Numbers are traceable and a
//      maistry can be confronted with one, which is the point — but nobody
//      should call this proof of identity.
//
// The attestation covers a digest of what was agreed (`bind`), so a signature
// obtained for one job cannot be lifted onto another.

import { canonicalise, type Canonical } from './canonical.ts';
import { sha256Record } from './hash.ts';
import { keyIdOf, publicKeyJwk, signDigest, verifyDigest, type PublicKeyJwk } from './sign.ts';

/** A type alias, not an interface: only an alias is assignable to Canonical,
 *  and this has to travel inside a sealed record's payload. */
export type PhoneAttestation = {
  v: 1;
  /** E.164, e.g. +919876543210. Stored whole; shown masked. */
  phone: string;
  /** Digest of what is being confirmed — the job terms. */
  bind: string;
  /** How the code reached him. Absent on records made before this was kept. */
  delivery?: 'sms' | 'screen';
  /** The server's clock, ISO 8601. Not independently anchored. */
  verifiedAt: string;
};

export type SignedAttestation = {
  attestation: PhoneAttestation;
  /** Base64 ECDSA P-256 over the SHA-256 of the canonical attestation. */
  signature: string;
  /** Which server key signed it, so a rotated key does not orphan old records. */
  keyId: string;
};

/** Reject anything whose shape we would not be able to re-encode identically. */
export function isPhoneAttestation(value: unknown): value is PhoneAttestation {
  if (typeof value !== 'object' || value === null) return false;
  const a = value as Record<string, unknown>;
  return (
    a.v === 1 &&
    typeof a.phone === 'string' &&
    typeof a.bind === 'string' &&
    typeof a.verifiedAt === 'string'
  );
}

export const attestationDigest = (attestation: PhoneAttestation): Promise<string> =>
  sha256Record(attestation satisfies Canonical);

export async function signAttestation(
  attestation: PhoneAttestation,
  privateKey: CryptoKey,
  publicKey: PublicKeyJwk,
): Promise<SignedAttestation> {
  const digest = await attestationDigest(attestation);
  return {
    attestation,
    signature: await signDigest(privateKey, digest),
    keyId: await keyIdOf(publicKey),
  };
}

/**
 * Check a signed attestation against the server's published key.
 *
 * Never throws: a verifier handed a corrupt record must answer "no", not fall
 * over. `expectedBind`, when given, is what makes this non-replayable — without
 * it a valid signature for some other job would pass.
 */
export async function verifyAttestation(
  signed: SignedAttestation,
  key: PublicKeyJwk,
  expectedBind?: string,
): Promise<boolean> {
  try {
    if (!isPhoneAttestation(signed?.attestation)) return false;
    if (typeof signed.signature !== 'string' || typeof signed.keyId !== 'string') return false;
    if (expectedBind !== undefined && signed.attestation.bind !== expectedBind) return false;
    if (signed.keyId !== (await keyIdOf(key))) return false;
    return await verifyDigest(key, await attestationDigest(signed.attestation), signed.signature);
  } catch {
    return false;
  }
}

/** The digest an attestation binds to: the job terms, and nothing else. */
export function bindDigest(terms: {
  jobId: string;
  maistry: string | null;
  site: string | null;
  rate: number;
}): Promise<string> {
  return sha256Record({
    jobId: terms.jobId,
    maistry: terms.maistry,
    site: terms.site,
    rate: terms.rate,
  });
}

/** +919876543210 -> +91 98••• ••210. Never show a maistry's number in full. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 6) return '•'.repeat(Math.max(digits.length, 4));
  const tail = digits.slice(-3);
  const head = digits.slice(0, digits.length - 10) || '';
  const local = digits.slice(-10);
  return `${head ? `+${head} ` : ''}${local.slice(0, 2)}••• ••${tail}`;
}

export { publicKeyJwk };
