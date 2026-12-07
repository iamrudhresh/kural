// A worker's records, linked so that an edit shows.
//
// Each sealed record carries the digest of the one before it. Change a stored
// amount and its own digest no longer matches the content, so that record
// fails — and because verification compares each link against the digest STORED
// on the previous record rather than the one it just recomputed, a single edit
// does not cascade into every later row. That is what lets us say "this entry
// was altered" instead of only "something, somewhere, was altered".
//
// What this does NOT yet do, and must before any of it is worth claiming:
//   - sign on the worker's device with a key the server never holds
//   - anchor the head digest to a third party (RFC 3161), so the chain's age
//     does not rest on our own clock
// Until both exist, a hash chain held entirely by us proves only that we have
// not edited it carelessly. See context/07 §10.7.

import { GENESIS, sha256Record } from './hash.ts';
import type { Canonical } from './canonical.ts';

/** The fields a digest covers. Anything outside this is not protected. */
export interface SealedBody {
  /** Position in the chain, from 0. */
  seq: number;
  /** Digest of the previous record, or GENESIS for the first. */
  prevHash: string;
  /** What kind of record this is. */
  type: 'entry' | 'attestation';
  /** The record's own content — the parsed wage facts, or an attestation. */
  payload: Canonical;
  /** What the speaker actually said, as transcribed. */
  transcript: string | null;
  /** Which language it was spoken in. */
  lang: string | null;
  /** SHA-256 of the audio clip, when one was kept. */
  audioSha256: string | null;
  /** When this was sealed, ISO 8601. Our own clock, for now. */
  at: string;
}

export interface Sealed extends SealedBody {
  /** SHA-256 over the canonical encoding of the SealedBody fields. */
  hash: string;
}

const bodyOf = (record: Sealed): SealedBody => ({
  seq: record.seq,
  prevHash: record.prevHash,
  type: record.type,
  payload: record.payload,
  transcript: record.transcript,
  lang: record.lang,
  audioSha256: record.audioSha256,
  at: record.at,
});

/** Seal one record onto the end of a chain. */
export async function seal(
  chain: readonly Sealed[],
  body: Omit<SealedBody, 'seq' | 'prevHash'>,
): Promise<Sealed> {
  const previous = chain.at(-1);
  const full: SealedBody = {
    ...body,
    seq: previous ? previous.seq + 1 : 0,
    prevHash: previous ? previous.hash : GENESIS,
  };
  return { ...full, hash: await sha256Record(full as unknown as Canonical) };
}

export type Problem =
  | 'content changed after sealing'
  | 'chain link broken'
  | 'out of sequence'
  | 'voice note changed';

export interface RecordVerdict {
  seq: number;
  ok: boolean;
  problems: Problem[];
}

export interface ChainVerdict {
  ok: boolean;
  records: RecordVerdict[];
  /** Index of the first record that failed, or null if the chain is intact. */
  firstBreak: number | null;
}

/**
 * Check every record in a chain.
 *
 * `audioDigests` maps a record's audioSha256 to the digest of the clip as it is
 * stored right now. A record whose clip has gone missing is reported, not
 * quietly passed — the seal must not read "intact" over evidence that has
 * evaporated.
 */
export async function verifyChain(
  chain: readonly Sealed[],
  audioDigests?: ReadonlyMap<string, string | null>,
): Promise<ChainVerdict> {
  const records: RecordVerdict[] = [];
  let expectedPrev = GENESIS;
  let firstBreak: number | null = null;

  for (const [index, record] of chain.entries()) {
    const problems: Problem[] = [];

    const recomputed = await sha256Record(bodyOf(record) as unknown as Canonical);
    if (recomputed !== record.hash) problems.push('content changed after sealing');
    if (record.prevHash !== expectedPrev) problems.push('chain link broken');
    if (record.seq !== index) problems.push('out of sequence');

    if (record.audioSha256 && audioDigests) {
      // A clip we cannot find is a clip we cannot vouch for.
      if (audioDigests.get(record.audioSha256) !== record.audioSha256) {
        problems.push('voice note changed');
      }
    }

    records.push({ seq: record.seq, ok: problems.length === 0, problems });
    if (problems.length > 0 && firstBreak === null) firstBreak = index;

    // Advance using the STORED digest, so one altered record does not invalidate
    // the records after it. This is what makes a break locatable.
    expectedPrev = record.hash;
  }

  return { ok: firstBreak === null, records, firstBreak };
}
