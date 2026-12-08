// The one key we hold, and the only thing it is allowed to sign.
//
// Everything a worker records is signed on his own phone by a key the browser
// will not export, which is why we can say we are unable to rewrite his
// records. This key is different and weaker by nature: it signs "the holder of
// this number entered the code we sent", which is a statement only a server can
// make. We hold it. We could forge one. The UI says so.
//
// It is configured, never generated on the fly. A key invented at startup would
// change on every cold start, so an attestation signed at 09:14 would stop
// verifying at 09:20 — and on serverless the same would happen to the OTP
// secret, rejecting codes that were correct. Both failures look like a bug in
// the crypto rather than a missing environment variable, at the worst possible
// moment. Better to refuse clearly.
//
// Generate one with:
//   node --input-type=module -e "
//     const k = await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'}, true, ['sign']);
//     console.log(JSON.stringify(await crypto.subtle.exportKey('jwk', k.privateKey)));
//   "

import { KEY_ALGORITHM, publicKeyJwk, type PublicKeyJwk } from '@kural/evidence';

export class ServerKeyMissing extends Error {
  constructor(what: string) {
    super(`${what} is not set, so this deployment cannot vouch for a phone number`);
    this.name = 'ServerKeyMissing';
  }
}

let cached: Promise<{ privateKey: CryptoKey; publicKey: PublicKeyJwk }> | null = null;

async function load() {
  const raw = process.env.KURAL_SERVER_KEY;
  if (!raw) throw new ServerKeyMissing('KURAL_SERVER_KEY');

  let jwk: JsonWebKey;
  try {
    jwk = JSON.parse(raw) as JsonWebKey;
  } catch {
    throw new ServerKeyMissing('KURAL_SERVER_KEY (not JSON)');
  }

  const privateKey = await crypto.subtle.importKey('jwk', jwk, KEY_ALGORITHM, false, ['sign']);
  // The public half is the private JWK without `d`; derive it rather than
  // asking for a second variable that could disagree with the first.
  const { d: _private, key_ops: _ops, ext: _ext, ...pub } = jwk as Record<string, unknown>;
  return { privateKey, publicKey: publicKeyJwk(pub as JsonWebKey) };
}

/** Cached per instance. Throws ServerKeyMissing when unconfigured. */
export function serverKey() {
  cached ??= load().catch((e: unknown) => {
    cached = null; // so a fixed variable takes effect without a redeploy
    throw e;
  });
  return cached;
}

export function otpSecret(): string {
  const secret = process.env.OTP_SECRET;
  if (!secret || secret.length < 32) {
    throw new ServerKeyMissing('OTP_SECRET (needs at least 32 characters)');
  }
  return secret;
}

export const attestationConfigured = (): boolean =>
  Boolean(process.env.KURAL_SERVER_KEY && (process.env.OTP_SECRET || '').length >= 32);
