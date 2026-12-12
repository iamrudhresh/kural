// Reading second-device signatures back out of the chain. Everything is checked
// again here: a stored "agreed" flag would prove nothing.

import type { Job } from '@kural/core';
import {
  keyIdOf, verifyCountersignature,
  type Countersignature, type Sealed, type SignRole, type SignVerdict,
} from '@kural/evidence';
import { termsDigest } from './attest-client.ts';

export type CountersignRead = {
  seq: number;
  role: SignRole;
  verdict: SignVerdict;
  /** The signer's phone clock. */
  at: string;
  /** Short name of the signer's key, to compare with the copy on their phone. */
  keyId: string;
  /** The signature covers the terms as they stand and came from another device. */
  valid: boolean;
};

export async function readCountersignatures(job: Job, chain: readonly Sealed[] | undefined): Promise<CountersignRead[]> {
  const records = chain ?? [];
  const ownKeys = new Set(records.map((r) => r.keyId));
  const bind = await termsDigest(job);
  const found: CountersignRead[] = [];
  for (const record of records) {
    const p = record.payload as unknown as Countersignature & { by?: string; jobId?: string };
    if (p?.by !== 'countersign' || p.jobId !== job.id) continue;
    const keyId = await keyIdOf(p.publicKey).catch(() => '?');
    found.push({
      seq: record.seq, role: p.role, verdict: p.verdict, at: p.at, keyId,
      valid: !ownKeys.has(keyId) && (await verifyCountersignature(p, bind)),
    });
  }
  return found;
}

/**
 * What to show at a glance for one role.
 *
 * 'conflict' when different phones gave different answers: otherwise anyone could
 * cover a refusal with a yes from a friend's phone.
 */
export function standingOf(list: readonly CountersignRead[], role: SignRole): SignVerdict | 'conflict' | null {
  const mine = list.filter((s) => s.role === role && s.valid);
  const latestPerPhone = new Map(mine.map((s) => [s.keyId, s.verdict]));
  const verdicts = new Set(latestPerPhone.values());
  return verdicts.size > 1 ? 'conflict' : ([...verdicts][0] ?? null);
}
