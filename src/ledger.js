// Kural Saatchi — wage arithmetic. Shared by the server (tests) and the browser.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Ledger = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Overtime is paid at one-eighth of the daily rate per hour (an 8-hour day).
  const OT_DIVISOR = 8;

  function activeEntries(entries, jobId) {
    return entries.filter((e) => e.jobId === jobId && e.status !== 'replaced');
  }

  function entryEarned(entry, rate) {
    const day = typeof entry.day === 'number' ? entry.day : 0;
    const ot = entry.overtime_hours || 0;
    return Math.round(day * rate + ot * (rate / OT_DIVISOR));
  }

  function totals(job, entries) {
    const list = activeEntries(entries, job.id);
    let days = 0; let earned = 0; let received = 0; let otHours = 0;
    for (const e of list) {
      if (typeof e.day === 'number') days += e.day;
      otHours += e.overtime_hours || 0;
      earned += entryEarned(e, job.rate);
      received += e.advance || 0;
    }
    return { days, earned, received, due: earned - received, otHours, count: list.length };
  }

  // One row per calendar date, oldest first, for the printable statement.
  function statementRows(job, entries) {
    const rows = activeEntries(entries, job.id)
      .slice()
      .sort((a, b) => a.at - b.at)
      .map((e) => ({
        id: e.id,
        date: new Date(e.at),
        day: e.day,
        overtime: e.overtime_hours || 0,
        advance: e.advance || 0,
        earned: entryEarned(e, job.rate),
        hasAudio: !!e.hasAudio,
        status: e.status,
        place: e.place || null,
      }));
    let running = 0;
    for (const r of rows) { running += r.earned - r.advance; r.runningDue = running; }
    return rows;
  }

  function hasEntryOn(entries, jobId, date) {
    const d = new Date(date).toDateString();
    return activeEntries(entries, jobId).some((e) => typeof e.day === 'number' && new Date(e.at).toDateString() === d);
  }

  return { totals, statementRows, entryEarned, hasEntryOn, OT_DIVISOR };
}));
