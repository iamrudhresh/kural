import assert from 'node:assert';
import test from 'node:test';
import { maistryRecordings, type Job } from '@kural/core';

const job = (id: string, maistry: string | null, confirmAudioId: string | null, confirmedAt?: number): Job =>
  ({ id, maistry, site: null, rate: 800, createdAt: 0, confirmed: false, confirmAudioId, confirmedAt });

test('the recordings under one maistry name are listed oldest first, for a person to compare', () => {
  const jobs = [job('b', 'Murugan', 'b-m', 2), job('a', 'Murugan', 'a-m', 1), job('c', 'Selvam', 'c-m', 3), job('d', 'Murugan', null)];
  assert.deepEqual(maistryRecordings(jobs, jobs[0]).map((j) => j.id), ['a', 'b']);
  assert.deepEqual(maistryRecordings(jobs, job('x', null, 'x-m')), []);
});
