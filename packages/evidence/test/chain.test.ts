import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canonicalise,
  GENESIS,
  KEY_ALGORITHM,
  keyIdOf,
  publicKeyJwk,
  seal,
  sha256Bytes,
  signDigest,
  verifyChain,
  verifyDigest,
  type PublicKeyJwk,
  type Sealed,
  type Signer,
} from '../src/index.ts';

/** A stand-in for a phone: the same non-extractable key device-key.ts creates. */
async function device() {
  const pair = await crypto.subtle.generateKey(KEY_ALGORITHM, false, ['sign', 'verify']);
  const publicKey = publicKeyJwk(await crypto.subtle.exportKey('jwk', pair.publicKey));
  const keyId = await keyIdOf(publicKey);
  return { signer: { privateKey: pair.privateKey, keyId } as Signer, publicKey, keyId };
}

const entry = (rupees: number) => ({
  type: 'entry' as const,
  payload: { kind: 'wage', rate: rupees, days: 1 },
  transcript: 'இன்று எழுநூறு ரூபாய்',
  lang: 'ta',
  audioSha256: null,
  at: '2026-12-07T10:00:00.000Z',
});

async function chainOf(signer: Signer, ...amounts: number[]) {
  const chain: Sealed[] = [];
  for (const amount of amounts) chain.push(await seal(chain, entry(amount), signer));
  return chain;
}

const keyring = (...devices: { keyId: string; publicKey: PublicKeyJwk }[]) =>
  new Map(devices.map((d) => [d.keyId, d.publicKey]));

// ---------------------------------------------------------------- encoding

test('key order does not change the encoding', () => {
  assert.equal(canonicalise({ b: 1, a: 2 }), canonicalise({ a: 2, b: 1 }));
});

test('undefined is dropped, null is kept', () => {
  assert.equal(canonicalise({ a: 1, b: undefined }), '{"a":1}');
  assert.equal(canonicalise({ a: 1, b: null }), '{"a":1,"b":null}');
});

test('a non-finite amount is refused rather than rounded', () => {
  assert.throws(() => canonicalise({ rate: Number.NaN }), TypeError);
});

// ------------------------------------------------------------------- keys

test('the private key cannot be exported, even by us', async () => {
  const pair = await crypto.subtle.generateKey(KEY_ALGORITHM, false, ['sign', 'verify']);
  assert.equal(pair.privateKey.extractable, false);
  await assert.rejects(() => crypto.subtle.exportKey('jwk', pair.privateKey));
  await assert.rejects(() => crypto.subtle.exportKey('pkcs8', pair.privateKey));
});

test('a keyId is stable for a key and different between keys', async () => {
  const a = await device();
  const b = await device();
  assert.equal(await keyIdOf(a.publicKey), a.keyId);
  assert.notEqual(a.keyId, b.keyId);
  assert.match(a.keyId, /^[0-9a-f]{16}$/);
});

test('a signature verifies, and a corrupt one is refused without throwing', async () => {
  const { signer, publicKey } = await device();
  const digest = await sha256Bytes(new TextEncoder().encode('x'));
  const sig = await signDigest(signer.privateKey, digest);

  assert.equal(await verifyDigest(publicKey, digest, sig), true);
  assert.equal(await verifyDigest(publicKey, digest, 'not base64 at all'), false);
  assert.equal(await verifyDigest(publicKey, 'not a digest', sig), false);
  assert.equal(await verifyDigest({ ...publicKey, x: 'wrong' }, digest, sig), false);
});

// ------------------------------------------------------------------ chain

test('the first record points at genesis, and links run forward', async () => {
  const { signer } = await device();
  const chain = await chainOf(signer, 700, 650, 700);
  assert.equal(chain[0].prevHash, GENESIS);
  assert.equal(chain[1].prevHash, chain[0].hash);
  assert.equal(chain[2].prevHash, chain[1].hash);
  assert.deepEqual(chain.map((r) => r.seq), [0, 1, 2]);
});

test('an untouched signed chain verifies', async () => {
  const d = await device();
  const verdict = await verifyChain(await chainOf(d.signer, 700, 650, 700), keyring(d));
  assert.equal(verdict.ok, true);
  assert.equal(verdict.firstBreak, null);
});

test('editing an amount fails that record ALONE, and names it', async () => {
  const d = await device();
  const chain = await chainOf(d.signer, 700, 650, 700);
  (chain[1].payload as { rate: number }).rate = 300;

  const verdict = await verifyChain(chain, keyring(d));
  assert.equal(verdict.ok, false);
  assert.equal(verdict.firstBreak, 1, 'the break is located, not just detected');
  assert.deepEqual(verdict.records.map((r) => r.ok), [true, false, true]);
  assert.deepEqual(verdict.records[1].problems, ['content changed after sealing']);
});

test('THE POINT: an operator who rewrites a row cannot re-sign it', async () => {
  const d = await device();
  const chain = await chainOf(d.signer, 700, 650, 700);

  // A custodian with full write access does the thorough job Saakshi's design
  // cannot detect: change the amount, recompute the digest, relink the rest.
  // Everything they can reach is consistent — and it still fails, because the
  // one thing they cannot reach is the key that lives on the worker's phone.
  const forged = { ...chain[1], payload: { kind: 'wage', rate: 300, days: 1 } };
  const { sha256Record } = await import('../src/hash.ts');
  const { sig: _discard, keyId, ...body } = forged;
  forged.hash = await sha256Record(body as never);
  chain[1] = forged;
  chain[2] = { ...chain[2], prevHash: forged.hash };
  chain[2].hash = await sha256Record((({ sig, keyId: k, ...b }) => b)(chain[2]) as never);

  const verdict = await verifyChain(chain, keyring(d));
  assert.equal(verdict.ok, false, 'a forged chain must not verify');
  assert.ok(
    verdict.records[1].problems.includes('signature invalid'),
    'the forged row must fail on the signature it could not produce',
  );
});

test('removing a record breaks the link at the join', async () => {
  const d = await device();
  const chain = await chainOf(d.signer, 700, 650, 700);
  const verdict = await verifyChain([chain[0], chain[2]], keyring(d));
  assert.equal(verdict.ok, false);
  assert.equal(verdict.firstBreak, 1);
  assert.deepEqual(verdict.records[1].problems.sort(), ['chain link broken', 'out of sequence']);
});

test('a new phone does not invalidate what the old one signed', async () => {
  const oldPhone = await device();
  const newPhone = await device();

  const chain = await chainOf(oldPhone.signer, 700, 650);
  chain.push(await seal(chain, entry(700), newPhone.signer));

  const both = await verifyChain(chain, keyring(oldPhone, newPhone));
  assert.equal(both.ok, true, 'two devices, one history');

  // Verifying everything against only the current key is the bug we are avoiding.
  const onlyNew = await verifyChain(chain, keyring(newPhone));
  assert.equal(onlyNew.ok, false);
  assert.deepEqual(onlyNew.records.map((r) => r.problems), [
    ['signing key not known'],
    ['signing key not known'],
    [],
  ]);
});

test('an unknown key reads as unknown, not as forged', async () => {
  const d = await device();
  const chain = await chainOf(d.signer, 700);
  const verdict = await verifyChain(chain, new Map());
  assert.deepEqual(verdict.records[0].problems, ['signing key not known']);
  assert.ok(!verdict.records[0].problems.includes('signature invalid'));
});

// ------------------------------------------------------------------ audio

test('a missing voice note is reported, not silently passed', async () => {
  const d = await device();
  const clip = new TextEncoder().encode('pretend this is webm audio');
  const digest = await sha256Bytes(clip);
  const chain = [await seal([], { ...entry(700), audioSha256: digest }, d.signer)];

  const present = await verifyChain(chain, keyring(d), new Map([[digest, digest]]));
  assert.equal(present.ok, true);

  const gone = await verifyChain(chain, keyring(d), new Map([[digest, null]]));
  assert.equal(gone.ok, false, 'the seal must not read intact over a clip that has vanished');
  assert.deepEqual(gone.records[0].problems, ['voice note changed']);
});

test('a swapped voice note is caught', async () => {
  const d = await device();
  const digest = await sha256Bytes(new TextEncoder().encode('the real clip'));
  const other = await sha256Bytes(new TextEncoder().encode('a different clip'));
  const chain = [await seal([], { ...entry(700), audioSha256: digest }, d.signer)];

  const verdict = await verifyChain(chain, keyring(d), new Map([[digest, other]]));
  assert.equal(verdict.ok, false);
  assert.deepEqual(verdict.records[0].problems, ['voice note changed']);
});
