// Wage arithmetic, shared by the screens, the statement and the tests.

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

export function hasEntryOn(entries: Entry[], jobId: string, date: number) {
  const day = new Date(date).toDateString();
  return activeEntries(entries, jobId).some((e) => typeof e.day === 'number' && new Date(e.at).toDateString() === day);
}
