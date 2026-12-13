import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareCopies } from '../src/lib/compare.ts';
import type { Bundle } from '../src/lib/bundle.ts';

const rec = (seq: number, hash: string) => ({ seq, hash }) as never;
const bundle = (chain: string[], entries: { id: string; advance?: number }[]): Bundle => ({
  format: 'kural-saatchi-record', v: 1, exportedAt: '', clips: {},
  data: {
    lang: 'ta', speechMode: 'ta', activeJobId: 'j', keys: { k1: {} as never },
    jobs: [{ id: 'j', maistry: 'Ravi', site: '', rate: 800, createdAt: 0 } as never],
    entries: entries.map((e, i) => ({ id: e.id, jobId: 'j', day: 'full', advance: e.advance ?? 0, at: i, status: 'confirmed' }) as never),
    chain: chain.map((h, i) => rec(i, h)),
  },
});

test('a later copy is the earlier one plus newer days', () => {
  const c = compareCopies(bundle(['a', 'b'], [{ id: 'e1' }]), bundle(['a', 'b', 'c'], [{ id: 'e1' }, { id: 'e2' }]));
  assert.deepEqual(c.chain, { kind: 'continues', longer: 'b', common: 2, extra: 1 });
  assert.deepEqual(c.days.map((d) => [d.entryId, d.where]), [['e2', 'b']]);
  assert.equal(c.sameKeys, true);
});

test('copies that disagree on a day say where they split', () => {
  const c = compareCopies(bundle(['a', 'b'], [{ id: 'e1' }]), bundle(['a', 'x'], [{ id: 'e1', advance: 500 }]));
  assert.deepEqual(c.chain, { kind: 'split', at: 1 });
  assert.equal(c.days[0].where, 'changed');
  assert.deepEqual(c.dues.map((d) => d.a! - d.b!), [500]);
});
