import assert from 'node:assert/strict';
import test from 'node:test';
import { canonicalise, GENESIS, seal, sha256Bytes, verifyChain, type Sealed } from '../src/index.ts';

const entry = (rupees: number) => ({
  type: 'entry' as const,
  payload: { kind: 'wage', rate: rupees, days: 1 },
  transcript: 'இன்று எழுநூறு ரூபாய்',
  lang: 'ta',
  audioSha256: null,
  at: '2026-12-07T10:00:00.000Z',
});

async function chainOf(...amounts: number[]) {
  const chain: Sealed[] = [];
  for (const amount of amounts) chain.push(await seal(chain, entry(amount)));
  return chain;
}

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

test('the first record points at genesis, and links run forward', async () => {
  const chain = await chainOf(700, 650, 700);
  assert.equal(chain[0].prevHash, GENESIS);
  assert.equal(chain[1].prevHash, chain[0].hash);
  assert.equal(chain[2].prevHash, chain[1].hash);
  assert.deepEqual(chain.map((r) => r.seq), [0, 1, 2]);
});

test('an untouched chain verifies', async () => {
  const verdict = await verifyChain(await chainOf(700, 650, 700));
  assert.equal(verdict.ok, true);
  assert.equal(verdict.firstBreak, null);
});

test('editing an amount fails that record ALONE, and names it', async () => {
  const chain = await chainOf(700, 650, 700);
  // What a tampering operator would do: change the number, leave the digest.
  (chain[1].payload as { rate: number }).rate = 300;

  const verdict = await verifyChain(chain);
  assert.equal(verdict.ok, false);
  assert.equal(verdict.firstBreak, 1, 'the break is located, not just detected');
  assert.deepEqual(verdict.records.map((r) => r.ok), [true, false, true]);
  assert.deepEqual(verdict.records[1].problems, ['content changed after sealing']);
});

test('removing a record breaks the link at the join', async () => {
  const chain = await chainOf(700, 650, 700);
  const verdict = await verifyChain([chain[0], chain[2]]);
  assert.equal(verdict.ok, false);
  assert.equal(verdict.firstBreak, 1);
  assert.deepEqual(verdict.records[1].problems.sort(), ['chain link broken', 'out of sequence']);
});

test('a missing voice note is reported, not silently passed', async () => {
  const clip = new TextEncoder().encode('pretend this is webm audio');
  const digest = await sha256Bytes(clip);

  const chain = [await seal([], { ...entry(700), audioSha256: digest })];

  const present = await verifyChain(chain, new Map([[digest, digest]]));
  assert.equal(present.ok, true);

  const gone = await verifyChain(chain, new Map([[digest, null]]));
  assert.equal(gone.ok, false, 'the seal must not read intact over a clip that has vanished');
  assert.deepEqual(gone.records[0].problems, ['voice note changed']);
});

test('a swapped voice note is caught', async () => {
  const digest = await sha256Bytes(new TextEncoder().encode('the real clip'));
  const other = await sha256Bytes(new TextEncoder().encode('a different clip'));
  const chain = [await seal([], { ...entry(700), audioSha256: digest })];

  const verdict = await verifyChain(chain, new Map([[digest, other]]));
  assert.equal(verdict.ok, false);
  assert.deepEqual(verdict.records[0].problems, ['voice note changed']);
});
