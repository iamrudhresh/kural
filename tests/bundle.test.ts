import assert from 'node:assert';
import test from 'node:test';
import { KEY_ALGORITHM, keyIdOf, publicKeyJwk, seal, sha256Bytes, type Sealed } from '@kural/evidence';
import type { AppData } from '@kural/core';
import { buildBundle, checkBundle, holdsSeal, parsePrintedSeal, printedSeal, readBundle } from '../src/lib/bundle.ts';

const audio = new Blob([new Uint8Array([9, 8, 7])], { type: 'audio/webm' });

async function record(): Promise<AppData> {
  const pair = await crypto.subtle.generateKey(KEY_ALGORITHM, false, ['sign', 'verify']);
  const publicKey = publicKeyJwk(await crypto.subtle.exportKey('jwk', pair.publicKey));
  const sealer = { privateKey: pair.privateKey, publicKey, keyId: await keyIdOf(publicKey), persistent: true };
  const chain: Sealed[] = [];
  const at = new Date(2026, 11, 1).toISOString();
  chain.push(await seal(chain, { type: 'job', payload: { jobId: 'j1', maistry: 'M', site: null, rate: 800 }, transcript: null, lang: 'ta', audioSha256: null, at }, sealer));
  chain.push(await seal(chain, { type: 'entry', payload: { entryId: 'e1', jobId: 'j1', day: 1, overtime_hours: 0, advance: 0 }, transcript: 'full day', lang: 'ta', audioSha256: await sha256Bytes(await audio.arrayBuffer()), at }, sealer));
  return {
    lang: 'ta', activeJobId: 'j1', chain, keys: { [sealer.keyId]: publicKey },
    jobs: [{ id: 'j1', maistry: 'M', site: null, rate: 800, createdAt: 0, confirmed: false, confirmAudioId: null }],
    entries: [{ id: 'e1', jobId: 'j1', at: Date.parse(at), day: 1, status: 'confirmed', seq: 1, hasAudio: true }],
  };
}
const getClip = async (id: string) => (id === 'e1' ? audio : null);
const copy = async () => readBundle(JSON.stringify(await buildBundle(await record(), getClip, 0)));

test('a saved copy carries the record and its recordings, and checks out elsewhere', async () => {
  const bundle = await copy();
  assert.deepEqual(Object.keys(bundle.clips), ['e1']);
  const result = await checkBundle(bundle);
  assert.equal(result.chain!.ok, true);
  assert.equal(result.recordings, 1);
  assert.deepEqual(result.rateMismatches, []);
});

test('no private key can be in the copy', async () => {
  const text = JSON.stringify(await copy());
  assert.equal(/"d":|privateKey/.test(text), false);
});

test('an altered amount, a swapped recording and a rewritten rate are all caught', async () => {
  const amount = await copy();
  (amount.data.chain![1].payload as { advance: number }).advance = 500;
  assert.equal((await checkBundle(amount)).chain!.ok, false);

  const swapped = await copy();
  swapped.clips.e1.base64 = 'AAAA';
  assert.equal((await checkBundle(swapped)).chain!.ok, false);

  const rate = await copy();
  rate.data.jobs[0].rate = 600;
  assert.deepEqual((await checkBundle(rate)).rateMismatches, ['M']);
});

test('a file that is not a saved record is refused', () => {
  assert.throws(() => readBundle('{"hello":1}'), /not a Kural Saatchi record/);
  assert.throws(() => readBundle('nonsense'), /not a Kural Saatchi record/);
});

test('a saved copy with an edited entry does not pass', async () => {
  const bundle = await copy();
  assert.equal((await checkBundle(bundle)).entries.ok, true);
  bundle.data.entries[0].advance = 900;
  assert.deepEqual((await checkBundle(bundle)).entries.changed, ['e1']);
});

test('the code printed on a statement shows whether a copy still holds that seal', async () => {
  const bundle = await copy();
  const printed = printedSeal(bundle.data.chain!)!;
  assert.deepEqual(parsePrintedSeal(printed), { seq: 1, hash: bundle.data.chain![1].hash });
  assert.equal(holdsSeal(bundle, parsePrintedSeal(printed)!), true);
  // A copy rebuilt under another key has other hashes, however consistent it is with itself.
  assert.equal(holdsSeal(await copy(), parsePrintedSeal(`#seal=1.${'0'.repeat(64)}`)!), false);
  assert.equal(parsePrintedSeal('#seal=x.y'), null);
  assert.equal(printedSeal([]), null);
});
