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
import type { Entry, Job } from './types.ts';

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

// ---------- The days and the money ----------
//
// The same gap as the rate had, one level down: the statement adds up the live
// entries, and verifyChain() only ever looks at the sealed records. Editing a
// day or an advance in storage changed the total while the seal read intact.

export type EntryCheck = {
  /** Live values differ from what was sealed. */
  changed: string[];
  /** Sealed, but no longer in the record. */
  missing: string[];
  /** Replaced with no sealed note: an older version's undo, or a hidden day. Shown, not condemned. */
  removed: string[];
  /** Counted in the totals but never sealed. */
  unsealed: string[];
  ok: boolean;
};

type SealedFacts = { jobId?: unknown; entryId?: unknown; day?: unknown; overtime_hours?: unknown; advance?: unknown };

/** Compare every live entry with its sealed record. As with the terms, this only
 *  means anything alongside the chain verdict. */
export function checkEntries(entries: readonly Entry[], chain: readonly Sealed[] | undefined): EntryCheck {
  const sealed = new Map<string, Sealed>();
  const withdrawn = new Set<string>();
  for (const record of chain ?? []) {
    const p = (record.payload ?? {}) as SealedFacts & { kind?: unknown };
    if (typeof p.entryId !== 'string') continue;
    if (record.type === 'entry') sealed.set(p.entryId, record);
    else if (p.kind === 'withdraw') withdrawn.add(p.entryId);
  }

  const changed: string[] = [];
  const removed: string[] = [];
  const unsealed: string[] = [];
  for (const e of entries) {
    const record = sealed.get(e.id);
    if (!record) {
      // With nothing sealed at all, the whole record is unsealed and says so elsewhere.
      if (chain?.length && e.status !== 'replaced') unsealed.push(e.id);
      continue;
    }
    const p = record.payload as SealedFacts;
    const same =
      p.jobId === e.jobId &&
      p.day === e.day &&
      p.overtime_hours === (e.overtime_hours ?? 0) &&
      p.advance === (e.advance ?? 0) &&
      Date.parse(record.at) === e.at;
    if (!same || (withdrawn.has(e.id) && e.status !== 'replaced')) changed.push(e.id);
    else if (e.status === 'replaced' && !withdrawn.has(e.id)) removed.push(e.id);
  }

  const live = new Set(entries.map((e) => e.id));
  const missing = [...sealed.keys()].filter((id) => !live.has(id));
  return { changed, missing, removed, unsealed, ok: !(changed.length || missing.length || unsealed.length) };
}

/** The same findings in words, for the statement and the verify page. */
export function entryProblems(check: EntryCheck): string[] {
  const n = (list: string[], what: string) => (list.length ? [`${list.length} ${list.length === 1 ? 'entry' : 'entries'} ${what}`] : []);
  return [
    ...n(check.changed, 'changed since sealing'),
    ...n(check.missing, 'sealed but no longer in the record'),
    ...n(check.removed, 'removed with no sealed note (by an older version of the app, or hidden since)'),
    ...n(check.unsealed, 'counted in the totals but not sealed'),
  ];
}
