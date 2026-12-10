import assert from 'node:assert';
import test from 'node:test';
import { standingOf } from '../src/lib/countersign.ts';
import { holdsSeal, type Bundle } from '../src/lib/bundle.ts';

const read = (verdict: 'agree' | 'refuse', keyId: string, valid = true) =>
  ({ seq: 0, role: 'maistry' as const, verdict, keyId, at: '', valid });

test('a yes from another phone does not hide an earlier no', () => {
  assert.equal(standingOf([read('refuse', 'a'), read('agree', 'b')], 'maistry'), 'conflict');
  assert.equal(standingOf([read('refuse', 'a'), read('agree', 'a')], 'maistry'), 'agree', 'the same phone may change its answer');
  assert.equal(standingOf([read('refuse', 'a')], 'maistry'), 'refuse');
  assert.equal(standingOf([read('agree', 'a', false)], 'maistry'), null);
  assert.equal(standingOf([read('agree', 'a')], 'witness'), null);
});

test('the printed seal is looked up by its number, not its place in the file', () => {
  const bundle = { data: { chain: [{ seq: 1, hash: 'b' }, { seq: 0, hash: 'a' }] } } as unknown as Bundle;
  assert.equal(holdsSeal(bundle, { seq: 0, hash: 'a' }), true);
});
