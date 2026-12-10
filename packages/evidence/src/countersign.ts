// A second person signs the terms on their own phone, with their own key.
//
// Unlike the phone-code attestation (attest.ts), no server vouches for this: the
// key is generated on the signer's device and cannot be exported, so neither the
// worker nor we can make this signature. It shows that a SECOND DEVICE agreed to,
// or refused, these terms. It does not show who was holding that device.
//
// Both directions travel by QR, so the encodings are compact on purpose.

import { bindDigest } from './attest.ts';
import { sha256Record } from './hash.ts';
import { publicKeyJwk, signDigest, verifyDigest, type PublicKeyJwk } from './sign.ts';

export type SignRole = 'maistry' | 'witness';
export type SignVerdict = 'agree' | 'refuse';

/** What the signer is shown. The digest they sign is computed from these. */
export type SignRequest = {
  jobId: string;
  maistry: string | null;
  site: string | null;
  rate: number;
  role: SignRole;
};

export type Countersignature = {
  role: SignRole;
  verdict: SignVerdict;
  /** bindDigest() of the terms that were on the signer's screen. */
  bind: string;
  /** The signer's phone clock. Dated independently only once it joins the chain. */
  at: string;
  publicKey: PublicKeyJwk;
  signature: string;
};

const PREFIX = 'KS1.';

function toText(value: unknown): string {
  let binary = '';
  for (const b of new TextEncoder().encode(JSON.stringify(value))) binary += String.fromCharCode(b);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function fromText(text: string): unknown {
  try {
    const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0))));
  } catch {
    return null;
  }
}

const isRole = (v: unknown): v is SignRole => v === 'maistry' || v === 'witness';
const isVerdict = (v: unknown): v is SignVerdict => v === 'agree' || v === 'refuse';
const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isTextOrNull = (v: unknown): v is string | null => v === null || typeof v === 'string';

export const encodeRequest = (r: SignRequest): string => toText([1, r.jobId, r.maistry, r.site, r.rate, r.role]);

export function decodeRequest(text: string): SignRequest | null {
  const a = fromText(text);
  if (!Array.isArray(a) || a.length !== 6 || a[0] !== 1) return null;
  const [, jobId, maistry, site, rate, role] = a as unknown[];
  if (!isText(jobId) || !isTextOrNull(maistry) || !isTextOrNull(site) || !isRole(role)) return null;
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) return null;
  return { jobId, maistry, site, rate, role };
}

const digestOf = (s: Pick<Countersignature, 'role' | 'verdict' | 'bind' | 'at'>) =>
  // `kind` keeps this digest apart from any chain record or attestation.
  sha256Record({ kind: 'countersign', v: 1, role: s.role, verdict: s.verdict, bind: s.bind, at: s.at });

export async function countersign(
  request: SignRequest,
  verdict: SignVerdict,
  signer: { privateKey: CryptoKey; publicKey: PublicKeyJwk },
  at: string,
): Promise<Countersignature> {
  const statement = { role: request.role, verdict, bind: await bindDigest(request), at };
  return {
    ...statement,
    publicKey: signer.publicKey,
    signature: await signDigest(signer.privateKey, await digestOf(statement)),
  };
}

export const encodeAnswer = (s: Countersignature): string =>
  PREFIX + toText([s.role, s.verdict, s.bind, s.at, s.publicKey.x, s.publicKey.y, s.signature]);

export function decodeAnswer(text: string): Countersignature | null {
  if (!text.startsWith(PREFIX)) return null;
  const a = fromText(text.slice(PREFIX.length));
  if (!Array.isArray(a) || a.length !== 7) return null;
  const [role, verdict, bind, at, x, y, signature] = a as unknown[];
  if (!isRole(role) || !isVerdict(verdict) || ![bind, at, x, y, signature].every(isText)) return null;
  return {
    role, verdict, bind: bind as string, at: at as string, signature: signature as string,
    publicKey: publicKeyJwk({ kty: 'EC', crv: 'P-256', x: x as string, y: y as string }),
  };
}

/** Never throws: a corrupt signature is a "no". */
export async function verifyCountersignature(s: Countersignature, expectedBind: string): Promise<boolean> {
  try {
    if (s.bind !== expectedBind || !isRole(s.role) || !isVerdict(s.verdict)) return false;
    return await verifyDigest(s.publicKey, await digestOf(s), s.signature);
  } catch {
    return false;
  }
}
