// The maistry (or a witness) signs on their own phone, and the answer comes back
// by QR. These check what the worker's phone will and will not accept.
import assert from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import {
  KEY_ALGORITHM, countersign, decodeAnswer, decodeRequest, encodeAnswer, encodeRequest,
  keyIdOf, publicKeyJwk, verifyCountersignature, bindDigest, type SignRequest,
} from '@kural/evidence';

async function phoneKey() {
  const pair = await crypto.subtle.generateKey(KEY_ALGORITHM, false, ['sign', 'verify']);
  const publicKey = publicKeyJwk(await crypto.subtle.exportKey('jwk', pair.publicKey));
  return { privateKey: pair.privateKey, publicKey, keyId: await keyIdOf(publicKey) };
}

const request: SignRequest = { jobId: 'j1', maistry: 'முருகன்', site: 'Avinashi Road', rate: 800, role: 'maistry' };
const AT = '2026-12-10T10:00:00.000Z';

test('a request survives the QR, Tamil names included', () => {
  assert.deepEqual(decodeRequest(encodeRequest(request)), request);
});

test('a damaged or incomplete request is refused', () => {
  for (const bad of ['', 'zzz', encodeRequest({ ...request, rate: 0 }), encodeRequest(request).slice(0, 20)]) {
    assert.equal(decodeRequest(bad), null, bad);
  }
});

test('agreeing and refusing are both signed, and fit one QR', async () => {
  const key = await phoneKey();
  for (const verdict of ['agree', 'refuse'] as const) {
    const text = encodeAnswer(await countersign(request, verdict, key, AT));
    assert.ok(text.length < 450, `${text.length} characters`);
    const answer = decodeAnswer(text)!;
    assert.equal(answer.verdict, verdict);
    assert.equal(await verifyCountersignature(answer, await bindDigest(request)), true);
  }
});

test('a signature cannot be moved to other terms or turned round', async () => {
  const answer = await countersign(request, 'refuse', await phoneKey(), AT);
  assert.equal(await verifyCountersignature(answer, await bindDigest({ ...request, rate: 600 })), false);
  const bind = await bindDigest(request);
  assert.equal(await verifyCountersignature({ ...answer, verdict: 'agree' }, bind), false);
  assert.equal(await verifyCountersignature({ ...answer, role: 'witness' }, bind), false);
  assert.equal(await verifyCountersignature({ ...answer, at: '2026-01-01T00:00:00.000Z' }, bind), false);
});

test('nonsense scanned from another QR is refused quietly', () => {
  for (const bad of ['https://example.com', 'KS1.', 'KS1.!!!', 'KS1.W10']) assert.equal(decodeAnswer(bad), null, bad);
});

test('the scanner engine we serve is the one the library expects', () => {
  const served = readFileSync('public/zxing_reader.wasm');
  // npm workspaces hoist dependencies to the monorepo root, two levels up.
  const wasm = 'node_modules/zxing-wasm/dist/reader/zxing_reader.wasm';
  const library = readFileSync(existsSync(wasm) ? wasm : `../../${wasm}`);
  assert.ok(served.equals(library), 'copy node_modules/zxing-wasm/dist/reader/zxing_reader.wasm to public/');
});
