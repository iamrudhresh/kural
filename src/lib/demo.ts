// The 19-day example. Totals are the same whatever day it is loaded:
// ₹15,200 earned, ₹4,000 received, ₹11,200 due.

import type { Entry, Job } from '@kural/core';

export function buildDemo(now: number, id: () => string): { job: Job; entries: Entry[] } {
  const job: Job = {
    id: id(), maistry: 'Murugan', site: 'Avinashi Road', rate: 800,
    createdAt: 0, confirmed: true, confirmedAt: 0, confirmAudioId: null,
  };
  const entries: Entry[] = [];
  const advanceTimes: number[] = [];
  const day = new Date(now);
  day.setHours(18, 30, 0, 0);
  let worked = 0;
  // 19 working days before today, skipping Sundays; an advance of ₹1,000 on every fifth one.
  // Counting working days (not weekdays) always gives four advances.
  while (worked < 19) {
    day.setDate(day.getDate() - 1);
    if (day.getDay() === 0) continue;
    entries.push({ id: id(), jobId: job.id, at: day.getTime(), day: 1, overtime_hours: 0, advance: 0, transcript: 'demo', status: 'confirmed', hasAudio: false });
    if (worked % 5 === 2) advanceTimes.push(day.getTime() + 60000);
    worked++;
  }
  job.createdAt = day.getTime() - 3600000;
  job.confirmedAt = job.createdAt;
  for (const at of advanceTimes) {
    entries.push({ id: id(), jobId: job.id, at, day: null, overtime_hours: 0, advance: 1000, transcript: 'demo', status: 'confirmed', hasAudio: false });
  }
  return { job, entries };
}
