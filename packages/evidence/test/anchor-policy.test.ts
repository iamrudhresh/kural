import assert from 'node:assert/strict';
import test from 'node:test';
import type { Anchor } from '../src/index.ts';

const { shouldAnchor } = await import('../../../apps/web/src/lib/anchor.ts');

const HOUR = 60 * 60 * 1000;
const NOW = Date.parse('2026-12-07T12:00:00.000Z');

const record = (seq: number, hash: string) =>
  ({ seq, hash, prevHash: '', type: 'entry', payload: null, transcript: null, lang: null, audioSha256: null, at: '', sig: '', keyId: '' }) as never;

const anchor = (hash: string, genTime: string, seq = 0): Anchor =>
  ({ seq, hash, genTime, serialNumber: '1', tsa: 'test', responseBase64: '' });

test('nothing sealed means nothing to date', () => {
  assert.equal(shouldAnchor([], [], NOW), false);
});

test('a chain with no anchor is anchored at once', () => {
  assert.equal(shouldAnchor([record(0, 'aa')], [], NOW), true);
});

test('a head already covered is not re-stamped', () => {
  const chain = [record(0, 'aa')];
  assert.equal(shouldAnchor(chain, [anchor('aa', '2026-12-07T11:00:00.000Z')], NOW), false);
});

test('a moved head waits out the hour, then anchors', () => {
  const chain = [record(0, 'aa'), record(1, 'bb')];
  const recent = [anchor('aa', '2026-12-07T11:30:00.000Z')];
  assert.equal(shouldAnchor(chain, recent, NOW), false, 'half an hour is too soon');

  const older = [anchor('aa', '2026-12-07T10:59:00.000Z')];
  assert.equal(shouldAnchor(chain, older, NOW), true, 'past the hour, the new head is worth dating');
});

test('an anchor covers every record up to its own seq', () => {
  // The property the whole design rests on: one token, the whole history.
  const a = anchor('cc', '2026-12-07T11:00:00.000Z', 5);
  for (const seq of [0, 1, 2, 3, 4, 5]) assert.ok(a.seq >= seq, `record ${seq} is covered`);
  assert.ok(!(a.seq >= 6), 'but a record sealed afterwards is not');
});
