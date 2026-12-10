// Wage arithmetic, shared by the screens, the statement and the tests.

import type { Sealed } from '@kural/evidence';
import type { Entry, Job } from './types.ts';

/** Overtime is paid at one-eighth of the daily rate per hour (an 8-hour day). */
export const OT_DIVISOR = 8;

type Rated = Pick<Job, 'id' | 'rate'>;

function activeEntries(entries: Entry[], jobId: string) {
  return entries.filter((e) => e.jobId === jobId && e.status !== 'replaced');
}

export function entryEarned(entry: Entry, rate: number) {
  const day = typeof entry.day === 'number' ? entry.day : 0;
  const ot = entry.overtime_hours || 0;
  return Math.round(day * rate + ot * (rate / OT_DIVISOR));
}

export function totals(job: Rated, entries: Entry[]) {
  const list = activeEntries(entries, job.id);
  let days = 0;
  let earned = 0;
  let received = 0;
  let otHours = 0;
  for (const e of list) {
    if (typeof e.day === 'number') days += e.day;
    otHours += e.overtime_hours || 0;
    earned += entryEarned(e, job.rate);
    received += e.advance || 0;
  }
  return { days, earned, received, due: earned - received, otHours, count: list.length };
}

/** One row per entry, oldest first, for the printable statement. */
export function statementRows(job: Rated, entries: Entry[]) {
  let running = 0;
  return activeEntries(entries, job.id)
    .slice()
    .sort((a, b) => a.at - b.at)
    .map((e) => {
      const earned = entryEarned(e, job.rate);
      running += earned - (e.advance || 0);
      return {
        id: e.id,
        date: new Date(e.at),
        day: e.day,
        overtime: e.overtime_hours || 0,
        advance: e.advance || 0,
        earned,
        hasAudio: Boolean(e.hasAudio),
        status: e.status,
        place: e.place || null,
        runningDue: running,
        /** Where this row sits in the signed chain, or null if unsealed. */
        seq: e.seq ?? null,
      };
    });
}

/**
 * Does the row at this chain position carry a recording, according to the seal?
 *
 * `Entry.hasAudio` is an unsealed convenience flag in localStorage. The sealed
 * record's `audioSha256` is the claim that was actually signed, and it is the
 * one the clip digest is verified against. Reading only the flag is the same
 * mistake the daily rate made before 8 Dec 2026 (see terms.ts): editing it in
 * devtools would put a play button, a tick on the printed statement and
 * "carries a recording" in the caption onto a row whose sealed record holds no
 * audio at all — while the panel still read "Seal intact".
 *
 * Returns null when the row is not sealed. A row that pre-dates the seal, one
 * saved on a device with no signing key, and one an attacker removed are
 * genuinely indistinguishable, and the UI must not imply that we can tell them
 * apart.
 *
 * Like checkJobTerms(), this only means anything when the chain itself
 * verifies. Always show it alongside the chain verdict.
 */
export function sealedAudioOf(
  seq: number | null | undefined,
  chain: readonly Sealed[] | undefined,
): boolean | null {
  if (typeof seq !== 'number') return null;
  const record = (chain ?? []).find((r) => r.seq === seq);
  return record ? Boolean(record.audioSha256) : null;
}

/** Whether to offer playback for a statement row: the seal decides where there
 *  is one, the unsealed flag only where there is not. */
export function rowHasRecording(
  row: { seq: number | null; hasAudio: boolean },
  chain?: readonly Sealed[],
) {
  return sealedAudioOf(row.seq, chain) ?? row.hasAudio;
}

/**
 * How many rows of this statement can actually be played back.
 *
 * The Voice column carries the project's whole claim — the audio is the thing
 * kept, not a by-product of reading the sentence back — so a column of blanks
 * underneath that claim reads as a feature that does not work. The screens use
 * this to say "no recordings" in words instead of leaving the column empty.
 *
 * Replaced rows are excluded on purpose: the statement does not show them, so
 * counting them would promise a play button that never renders.
 */
export function recordingCount(job: Rated, entries: Entry[], chain?: readonly Sealed[]) {
  return activeEntries(entries, job.id).filter((e) =>
    rowHasRecording({ seq: e.seq ?? null, hasAudio: Boolean(e.hasAudio) }, chain),
  ).length;
}

export function hasEntryOn(entries: Entry[], jobId: string, date: number) {
  const day = new Date(date).toDateString();
  return activeEntries(entries, jobId).some((e) => typeof e.day === 'number' && new Date(e.at).toDateString() === day);
}

/**
 * Every recorded confirmation filed under this maistry's name.
 *
 * For a person to listen to side by side. Nothing here compares voices, and the
 * app must not say or imply that it does.
 */
export function maistryRecordings(jobs: readonly Job[], job: Job): Job[] {
  if (!job.maistry) return [];
  return jobs
    .filter((j) => j.maistry === job.maistry && j.confirmAudioId)
    .sort((a, b) => (a.confirmedAt ?? 0) - (b.confirmedAt ?? 0));
}
