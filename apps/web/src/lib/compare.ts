// Compare two saved copies of a record, e.g. the worker's and the one the
// maistry or a union was given earlier. Nothing here decides who is right:
// it says where the two agree, where one only adds newer days, and where they
// split. Whether each copy is intact is checkBundle()'s job.

import { totals } from '@kural/core';
import type { Bundle } from './bundle.ts';

export type ChainRelation =
  | { kind: 'same'; length: number }
  /** One copy is the other plus newer sealed records: normal for a later copy. */
  | { kind: 'continues'; longer: 'a' | 'b'; common: number; extra: number }
  /** The copies hold different records from this index on. */
  | { kind: 'split'; at: number }
  | { kind: 'unsealed' };

export type DayDiff = {
  entryId: string;
  maistry: string;
  date: number;
  /** a = only in copy A, b = only in copy B, changed = in both but different. */
  where: 'a' | 'b' | 'changed';
  a?: string;
  b?: string;
};

export type Comparison = {
  chain: ChainRelation;
  sameKeys: boolean;
  days: DayDiff[];
  dues: { maistry: string; a: number | null; b: number | null }[];
};

const describe = (e: Bundle['data']['entries'][number]) =>
  `${e.day ?? '-'} day${e.overtime_hours ? `, OT ${e.overtime_hours}h` : ''}${e.advance ? `, advance ₹${e.advance}` : ''}${e.status === 'replaced' ? ' (withdrawn)' : ''}`;

export function compareCopies(a: Bundle, b: Bundle): Comparison {
  const ca = a.data.chain ?? [];
  const cb = b.data.chain ?? [];
  let chain: ChainRelation;
  if (!ca.length || !cb.length) chain = { kind: 'unsealed' };
  else {
    let common = 0;
    while (common < ca.length && common < cb.length && ca[common].hash === cb[common].hash) common++;
    if (common === ca.length && common === cb.length) chain = { kind: 'same', length: common };
    else if (common === Math.min(ca.length, cb.length))
      chain = { kind: 'continues', longer: ca.length > cb.length ? 'a' : 'b', common, extra: Math.abs(ca.length - cb.length) };
    else chain = { kind: 'split', at: common };
  }

  const keysA = Object.keys(a.data.keys ?? {}).sort().join();
  const keysB = Object.keys(b.data.keys ?? {}).sort().join();

  const maistryOf = (bundle: Bundle, jobId: string) => bundle.data.jobs.find((j) => j.id === jobId)?.maistry || '?';
  const inB = new Map(b.data.entries.map((e) => [e.id, e]));
  const inA = new Map(a.data.entries.map((e) => [e.id, e]));
  const days: DayDiff[] = [];
  for (const e of a.data.entries) {
    const other = inB.get(e.id);
    if (!other) days.push({ entryId: e.id, maistry: maistryOf(a, e.jobId), date: e.at, where: 'a', a: describe(e) });
    else if (describe(e) !== describe(other) || e.at !== other.at)
      days.push({ entryId: e.id, maistry: maistryOf(a, e.jobId), date: e.at, where: 'changed', a: describe(e), b: describe(other) });
  }
  for (const e of b.data.entries) {
    if (!inA.has(e.id)) days.push({ entryId: e.id, maistry: maistryOf(b, e.jobId), date: e.at, where: 'b', b: describe(e) });
  }
  days.sort((x, y) => x.date - y.date);

  const names = new Set([...a.data.jobs, ...b.data.jobs].map((j) => j.maistry || '?'));
  const dueIn = (bundle: Bundle, maistry: string) => {
    const job = bundle.data.jobs.find((j) => (j.maistry || '?') === maistry);
    return job ? totals(job, bundle.data.entries).due : null;
  };
  const dues = [...names].map((m) => ({ maistry: m, a: dueIn(a, m), b: dueIn(b, m) }));

  return { chain, sameKeys: keysA === keysB, days, dues };
}
