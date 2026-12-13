// A copy of the record the worker can keep somewhere else: the entries, the
// sealed chain, the public keys, the timestamps and the recordings.
//
// The private key is never in it and cannot be: the browser will not export it.
// So a copy can be checked on any device but cannot be added to or re-signed
// with the worker's key. What the check cannot tell on its own is whether the
// whole file was rebuilt under a different key - compare the key IDs and the
// seal numbers with a statement printed earlier.

import { checkEntries, checkJobTerms, type AppData, type EntryCheck } from '@kural/core';
import { sha256Bytes, verifyChain, type ChainVerdict, type Sealed } from '@kural/evidence';
import { readCountersignatures, type CountersignRead } from './countersign.ts';

export interface Bundle {
  format: 'kural-saatchi-record';
  v: 1;
  exportedAt: string;
  data: AppData;
  clips: Record<string, { type: string; base64: string }>;
}

/** Which stored clip a record's digest refers to. */
export function clipIdFor(record: Sealed): string | null {
  const p = record.payload as Record<string, unknown> | null;
  const id = p?.clipId ?? p?.entryId ?? p?.jobId;
  return typeof id === 'string' ? id : null;
}

function toBase64(bytes: Uint8Array) {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

export const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export async function buildBundle(
  data: AppData,
  getClip: (id: string) => Promise<Blob | null>,
  now: number,
): Promise<Bundle> {
  const ids = new Set<string>();
  for (const record of data.chain ?? []) {
    const id = record.audioSha256 ? clipIdFor(record) : null;
    if (id) ids.add(id);
  }
  for (const entry of data.entries) if (entry.hasAudio) ids.add(entry.id);
  for (const job of data.jobs) {
    if (job.hasAudio) ids.add(job.id);
    if (job.confirmAudioId) ids.add(job.confirmAudioId);
  }

  const clips: Bundle['clips'] = {};
  for (const id of ids) {
    const blob = await getClip(id);
    if (blob) clips[id] = { type: blob.type, base64: toBase64(new Uint8Array(await blob.arrayBuffer())) };
  }
  return { format: 'kural-saatchi-record', v: 1, exportedAt: new Date(now).toISOString(), data, clips };
}

export function readBundle(text: string): Bundle {
  try {
    const b = JSON.parse(text) as Bundle;
    if (b?.format === 'kural-saatchi-record' && b.v === 1 && Array.isArray(b.data?.jobs)
      && Array.isArray(b.data.entries) && b.clips && typeof b.clips === 'object') return b;
  } catch {
    /* falls through to the one error a person can act on */
  }
  throw new Error('This is not a Kural Saatchi record.');
}

export interface BundleCheck {
  /** Null when nothing in the file was ever sealed. */
  chain: ChainVerdict | null;
  recordings: number;
  /** Maistries whose rate in the file differs from the sealed one. */
  rateMismatches: string[];
  /** Live entries against their sealed records. */
  entries: EntryCheck;
  /** Signatures from a second phone, re-verified. */
  countersignatures: (CountersignRead & { maistry: string })[];
}

export async function checkBundle(bundle: Bundle): Promise<BundleCheck> {
  const chain = bundle.data.chain ?? [];
  const digests = new Map<string, string | null>();
  for (const record of chain) {
    if (!record.audioSha256) continue;
    const clip = bundle.clips[clipIdFor(record) ?? ''];
    digests.set(record.audioSha256, clip ? await sha256Bytes(fromBase64(clip.base64)) : null);
  }
  return {
    chain: chain.length ? await verifyChain(chain, new Map(Object.entries(bundle.data.keys ?? {})), digests) : null,
    recordings: Object.keys(bundle.clips).length,
    entries: checkEntries(bundle.data.entries, chain),
    countersignatures: (await Promise.all(
      bundle.data.jobs.map(async (job) => (await readCountersignatures(job, chain)).map((s) => ({ ...s, maistry: job.maistry || '?' }))),
    )).flat(),
    rateMismatches: bundle.data.jobs
      .filter((job) => checkJobTerms(job, chain).status === 'mismatch')
      .map((job) => job.maistry || '?'),
  };
}

// ---------- The code on a printed statement ----------
//
// A saved copy can only be checked against its own keys, so one rebuilt from
// scratch would pass. The last seal printed on paper is what such a copy cannot
// reproduce.

export type PrintedSeal = { seq: number; hash: string };

export function printedSeal(chain: readonly Sealed[]): string | null {
  const last = chain.at(-1);
  return last ? `#seal=${last.seq}.${last.hash}` : null;
}

export function parsePrintedSeal(fragment: string): PrintedSeal | null {
  const match = /^#seal=(\d+)\.([0-9a-f]{64})$/.exec(fragment);
  return match ? { seq: Number(match[1]), hash: match[2] } : null;
}

/** Later entries are fine: the copy only has to still contain that record. */
export const holdsSeal = (bundle: Bundle, seal: PrintedSeal): boolean =>
  bundle.data.chain?.find((r) => r.seq === seal.seq)?.hash === seal.hash;

// ---------- A practice tamper, for people learning to read the check ----------
//
// Works on a copy in memory: the worker's stored record is never touched. It
// does what a forger without the worker's key would do: raise one day's advance
// both in the entry and in its sealed record. The hash no longer matches, and
// because verification advances on the stored hash, exactly that one record
// fails, not every record after it.

export function tamperedCopy(bundle: Bundle): { bundle: Bundle; entryId: string } | null {
  const copy = JSON.parse(JSON.stringify(bundle)) as Bundle;
  const candidates = copy.data.entries
    .filter((e) => e.status !== 'replaced' && typeof e.seq === 'number' && copy.data.chain?.[e.seq])
    .sort((a, b) => a.at - b.at);
  // A day in the middle: shows that the days before and after it still check.
  const target = candidates[Math.floor(candidates.length / 2)];
  if (!target) return null;
  const record = copy.data.chain![target.seq!];
  const advance = (target.advance ?? 0) + 500;
  target.advance = advance;
  record.payload = { ...(record.payload as Record<string, unknown>), advance };
  return { bundle: copy, entryId: target.id };
}
