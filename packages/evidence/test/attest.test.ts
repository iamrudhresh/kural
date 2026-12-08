import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  attestationDigest,
  bindDigest,
  isPhoneAttestation,
  maskPhone,
  signAttestation,
  verifyAttestation,
  type PhoneAttestation,
} from '../src/attest.ts';
import { KEY_ALGORITHM, publicKeyJwk, type PublicKeyJwk } from '../src/sign.ts';

async function serverKey() {
  const pair = await crypto.subtle.generateKey(KEY_ALGORITHM, true, ['sign', 'verify']);
  const jwk = publicKeyJwk(await crypto.subtle.exportKey('jwk', pair.publicKey));
  return { privateKey: pair.privateKey, publicKey: jwk };
}

const attestation = (over: Partial<PhoneAttestation> = {}): PhoneAttestation => ({
  v: 1,
  phone: '+919876543210',
  bind: 'a'.repeat(64),
  verifiedAt: '2026-12-13T09:14:22.000Z',
  ...over,
});

test('a signed attestation verifies against the key that signed it', async () => {
  const { privateKey, publicKey } = await serverKey();
  const signed = await signAttestation(attestation(), privateKey, publicKey);

  assert.equal(await verifyAttestation(signed, publicKey), true);
});

test('it is refused by a different key, so one server cannot vouch as another', async () => {
  const mine = await serverKey();
  const theirs = await serverKey();
  const signed = await signAttestation(attestation(), mine.privateKey, mine.publicKey);

  assert.equal(await verifyAttestation(signed, theirs.publicKey), false);
});

test('changing any field breaks the signature', async () => {
  const { privateKey, publicKey } = await serverKey();
  const signed = await signAttestation(attestation(), privateKey, publicKey);

  for (const field of ['phone', 'bind', 'verifiedAt'] as const) {
    const tampered = {
      ...signed,
      attestation: { ...signed.attestation, [field]: 'something else' },
    };
    assert.equal(await verifyAttestation(tampered, publicKey), false, `${field} went unnoticed`);
  }
});

test('an attestation for one job cannot be replayed onto another', async () => {
  const { privateKey, publicKey } = await serverKey();
  const forThisJob = await bindDigest({ jobId: 'j1', maistry: 'Murugan', site: 'Avinashi', rate: 700 });
  const forThatJob = await bindDigest({ jobId: 'j2', maistry: 'Murugan', site: 'Avinashi', rate: 700 });
  const signed = await signAttestation(attestation({ bind: forThisJob }), privateKey, publicKey);

  // The signature itself is perfectly good — which is exactly the trap.
  assert.equal(await verifyAttestation(signed, publicKey), true);
  assert.equal(await verifyAttestation(signed, publicKey, forThisJob), true);
  assert.equal(await verifyAttestation(signed, publicKey, forThatJob), false);
});

test('the bind digest changes when the agreed rate changes', async () => {
  const terms = { jobId: 'j1', maistry: 'Murugan', site: 'Avinashi', rate: 700 };

  assert.notEqual(await bindDigest(terms), await bindDigest({ ...terms, rate: 600 }));
});

test('verification answers no, rather than throwing, on junk', async () => {
  const { publicKey } = await serverKey();
  const junk = [
    null,
    undefined,
    {},
    { attestation: null, signature: 'x', keyId: 'y' },
    { attestation: attestation(), signature: 'not base64 !!', keyId: 'y' },
    { attestation: { ...attestation(), v: 2 }, signature: 'x', keyId: 'y' },
  ];

  for (const value of junk) {
    assert.equal(
      await verifyAttestation(value as never, publicKey),
      false,
      `threw or passed on ${JSON.stringify(value)}`,
    );
  }
});

test('a malformed public key is a failed check, not a crash', async () => {
  const { privateKey, publicKey } = await serverKey();
  const signed = await signAttestation(attestation(), privateKey, publicKey);

  assert.equal(await verifyAttestation(signed, { kty: 'EC', crv: 'P-256', x: '!', y: '!' } as PublicKeyJwk), false);
});

test('the digest is stable across key order', async () => {
  const a: PhoneAttestation = { v: 1, phone: '+91987', bind: 'b', verifiedAt: 't' };
  const b: PhoneAttestation = { verifiedAt: 't', bind: 'b', phone: '+91987', v: 1 };

  assert.equal(await attestationDigest(a), await attestationDigest(b));
});

test('isPhoneAttestation rejects shapes we could not re-encode', () => {
  assert.equal(isPhoneAttestation(attestation()), true);
  assert.equal(isPhoneAttestation({ ...attestation(), v: 2 }), false);
  assert.equal(isPhoneAttestation({ ...attestation(), phone: 919876543210 }), false);
  assert.equal(isPhoneAttestation(null), false);
  assert.equal(isPhoneAttestation('+919876543210'), false);
});

test('a masked number shows enough to recognise and not enough to dial', () => {
  const masked = maskPhone('+919876543210');

  assert.equal(masked, '+91 98••• ••210');
  assert.ok(!masked.includes('9876543'), 'the middle digits leaked');
  assert.equal(maskPhone('9876543210'), '98••• ••210');
  assert.equal(maskPhone('12'), '••••');
});
