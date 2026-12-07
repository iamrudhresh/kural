// Signing, and the identity of the key that signed.
//
// Why ECDSA P-256 and not Ed25519: Ed25519 is the better algorithm and the
// nicer API, but WebCrypto only got it in Chrome 137, and a worker's phone at a
// demo is whatever Android build it happens to be. P-256 has shipped in every
// browser for a decade. Correctness we cannot run on the actual device is not
// correctness.
//
// Signatures are raw r||s (64 bytes), which is what WebCrypto both produces and
// expects — not DER. Both sides of the check run this module, so the encoding
// never has to be negotiated.

import { canonicalise } from './canonical.ts';

const SIGN_ALGORITHM = { name: 'ECDSA', hash: 'SHA-256' } as const;
export const KEY_ALGORITHM = { name: 'ECDSA', namedCurve: 'P-256' } as const;

/** A public key as it travels: printable, self-describing, safe to publish. */
export interface PublicKeyJwk {
  kty: 'EC';
  crv: 'P-256';
  x: string;
  y: string;
  /** Closed to anything else, so the keyId covers the whole key. */
  [field: string]: string;
}

const base64 = (buf: ArrayBuffer) => {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};

const unbase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

const hexToBytes = (hex: string) => {
  if (!/^[0-9a-f]+$/.test(hex) || hex.length % 2 !== 0) {
    throw new TypeError(`not a lowercase hex digest: ${hex}`);
  }
  return Uint8Array.from(hex.match(/../g)!, (byte) => parseInt(byte, 16));
};

/** Strip the fields WebCrypto adds on export, keeping only the key itself. */
export function publicKeyJwk(jwk: JsonWebKey): PublicKeyJwk {
  const { kty, crv, x, y } = jwk;
  if (kty !== 'EC' || crv !== 'P-256' || !x || !y) {
    throw new TypeError('expected a P-256 public key');
  }
  return { kty, crv, x, y };
}

/**
 * A short, stable name for a public key.
 *
 * Records store this rather than the key itself, so a chain can be verified
 * against whichever key signed each record — including one from a phone the
 * worker no longer owns. Verifying everything against "the current key", as
 * some implementations do, means replacing a phone silently invalidates every
 * record made before it.
 */
export async function keyIdOf(key: PublicKeyJwk): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalise({ ...key }));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 16);
}

/** Sign a hex digest. Returns base64. */
export async function signDigest(privateKey: CryptoKey, hashHex: string): Promise<string> {
  const signature = await crypto.subtle.sign(SIGN_ALGORITHM, privateKey, hexToBytes(hashHex));
  return base64(signature);
}

/** Check a base64 signature over a hex digest. Never throws on bad input. */
export async function verifyDigest(
  key: PublicKeyJwk,
  hashHex: string,
  signatureBase64: string,
): Promise<boolean> {
  try {
    const publicKey = await crypto.subtle.importKey('jwk', key, KEY_ALGORITHM, false, ['verify']);
    return await crypto.subtle.verify(
      SIGN_ALGORITHM,
      publicKey,
      unbase64(signatureBase64),
      hexToBytes(hashHex),
    );
  } catch {
    // A malformed key, digest or signature is a failed check, not a crash. A
    // verifier handed a corrupt record must return "no", not fall over.
    return false;
  }
}
