// Does the statement's daily rate match the rate that was sealed?
//
// Every rupee on a statement is days x job.rate, so the rate is the single
// number with the most leverage over the total. Until 8 Dec 2026 it lived only
// in localStorage: editing it there silently rewrote every wage and the total
// while the seal panel still read "seal intact", because the chain covered the
// entries and never covered the terms they were priced at.
//
// Sealing the job record fixed half of that. This is the other half. A sealed
// record nobody reads back is decoration: something has to compare the live job
// against the sealed one and say so when they differ.
//
// IMPORTANT: this check only means anything when the chain itself verifies.
// It trusts the latest sealed job record, which is only trustworthy because
// records are signed by a non-extractable device key and a reordered or edited
// chain fails verifyChain() first. Always show the chain verdict alongside it.

import type { Sealed } from '@kural/evidence';
import type { Job } from './types.ts';

/** The terms a job was agreed on, as sealed into the chain. */
export type SealedTerms = {
  jobId: string;
  maistry: string | null;
  site: string | null;
  rate: number;
};

export type TermsField = 'rate' | 'maistry' | 'site';

export type TermsCheck =
  /**
   * No sealed terms for this job. It may pre-date the job seal, it may have
   * been created on a device with no key, or the record may have been removed.
   * We cannot tell those apart, and the UI must not imply that we can.
   */
  | { status: 'unsealed' }
  | { status: 'match'; sealed: SealedTerms; at: string; seq: number }
  | {
      status: 'mismatch';
      sealed: SealedTerms;
      live: SealedTerms;
      at: string;
      seq: number;
      /** Which terms differ, so the UI can name them instead of saying "something". */
      fields: TermsField[];
    };

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);

/** Read the terms out of a sealed record, or null if it is not a job record. */
export function sealedTermsOf(record: Sealed): SealedTerms | null {
  if (record.type !== 'job') return null;
  const p = record.payload as Record<string, unknown> | null;
  if (!p || typeof p.jobId !== 'string') return null;
  // A rate must be a real, finite number. A sealed NaN would compare unequal to
  // itself and report a permanent mismatch, so refuse it as "not sealed terms".
  if (typeof p.rate !== 'number' || !Number.isFinite(p.rate)) return null;
  return { jobId: p.jobId, maistry: str(p.maistry), site: str(p.site), rate: p.rate };
}

/** The terms a live job is currently claiming, in the same shape. */
export function liveTermsOf(job: Job): SealedTerms {
  return { jobId: job.id, maistry: str(job.maistry), site: str(job.site), rate: job.rate };
}

/**
 * Compare a job against the last terms sealed for it.
 *
 * The *last* record wins, not the first: there is no UI today that changes a
 * rate after the job is created, but if one is ever added it must append a new
 * sealed record rather than edit the old one, and this will then read the
 * current terms. Appending is the only option anyway - the old record's hash
 * cannot be rewritten without breaking the chain.
 */
export function checkJobTerms(job: Job, chain: readonly Sealed[] | undefined): TermsCheck {
  let sealed: SealedTerms | null = null;
  let at = '';
  let seq = -1;
  for (const record of chain ?? []) {
    const terms = sealedTermsOf(record);
    if (terms && terms.jobId === job.id) {
      sealed = terms;
      at = record.at;
      seq = record.seq;
    }
  }
  if (!sealed) return { status: 'unsealed' };

  const live = liveTermsOf(job);
  const fields: TermsField[] = [];
  if (live.rate !== sealed.rate) fields.push('rate');
  if (live.maistry !== sealed.maistry) fields.push('maistry');
  if (live.site !== sealed.site) fields.push('site');

  return fields.length === 0
    ? { status: 'match', sealed, at, seq }
    : { status: 'mismatch', sealed, live, at, seq, fields };
}
