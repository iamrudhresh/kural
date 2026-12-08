import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Sealed } from '@kural/evidence';

import { checkJobTerms, liveTermsOf, sealedTermsOf } from '../src/terms.ts';
import type { Job } from '../src/types.ts';

const job = (over: Partial<Job> = {}): Job => ({
  id: 'j1',
  maistry: 'Murugan',
  site: 'Avinashi Road',
  rate: 800,
  createdAt: Date.UTC(2026, 10, 30, 6, 0),
  confirmed: false,
  confirmAudioId: null,
  transcript: 'Murugan, Avinashi Road, 800 a day',
  ...over,
});

/** A sealed record is only shaped here; nothing in terms.ts checks signatures. */
const record = (over: Partial<Sealed> = {}): Sealed => ({
  seq: 0,
  prevHash: 'GENESIS',
  type: 'job',
  payload: { jobId: 'j1', maistry: 'Murugan', site: 'Avinashi Road', rate: 800 },
  transcript: null,
  lang: 'ta',
  audioSha256: null,
  at: '2026-11-30T06:00:00.000Z',
  hash: 'h0',
  sig: 's0',
  keyId: 'k0',
  ...over,
});

test('a job with no sealed terms reports unsealed, not match', () => {
  assert.deepEqual(checkJobTerms(job(), []), { status: 'unsealed' });
  assert.deepEqual(checkJobTerms(job(), undefined), { status: 'unsealed' });
});

test('entry and attestation records are never mistaken for terms', () => {
  const chain = [record({ type: 'entry' }), record({ type: 'attestation', seq: 1 })];
  assert.equal(checkJobTerms(job(), chain).status, 'unsealed');
  assert.equal(sealedTermsOf(record({ type: 'entry' })), null);
});

test('terms sealed for a different job do not cover this one', () => {
  const chain = [record({ payload: { jobId: 'other', maistry: 'X', site: 'Y', rate: 900 } })];
  assert.equal(checkJobTerms(job(), chain).status, 'unsealed');
});

test('an untouched job matches its sealed terms', () => {
  const check = checkJobTerms(job(), [record()]);
  assert.equal(check.status, 'match');
  assert.equal(check.status === 'match' && check.sealed.rate, 800);
  assert.equal(check.status === 'match' && check.seq, 0);
});

test('THE BUG THIS EXISTS FOR: an edited rate is caught', () => {
  const check = checkJobTerms(job({ rate: 900 }), [record()]);
  assert.equal(check.status, 'mismatch');
  if (check.status !== 'mismatch') return;
  assert.deepEqual(check.fields, ['rate']);
  assert.equal(check.sealed.rate, 800);
  assert.equal(check.live.rate, 900);
});

test('a rate edited to zero is caught, not read as absent', () => {
  const check = checkJobTerms(job({ rate: 0 }), [record()]);
  assert.equal(check.status, 'mismatch');
  assert.deepEqual(check.status === 'mismatch' && check.fields, ['rate']);
});

test('an edited maistry or site is named, not lumped together', () => {
  const both = checkJobTerms(job({ maistry: 'Someone else', site: 'Another site' }), [record()]);
  assert.deepEqual(both.status === 'mismatch' && both.fields, ['maistry', 'site']);
});

test('whitespace and empty strings are not treated as edits', () => {
  const check = checkJobTerms(job({ maistry: '  Murugan  ' }), [record()]);
  assert.equal(check.status, 'match');

  const blank = checkJobTerms(
    job({ site: '   ' }),
    [record({ payload: { jobId: 'j1', maistry: 'Murugan', site: null, rate: 800 } })],
  );
  assert.equal(blank.status, 'match');
});

test('the LAST sealed record wins, so an appended correction is what counts', () => {
  const chain = [
    record({ seq: 0, at: '2026-11-30T06:00:00.000Z' }),
    record({
      seq: 1,
      at: '2026-12-02T06:00:00.000Z',
      payload: { jobId: 'j1', maistry: 'Murugan', site: 'Avinashi Road', rate: 850 },
    }),
  ];
  const raised = checkJobTerms(job({ rate: 850 }), chain);
  assert.equal(raised.status, 'match');
  assert.equal(raised.status === 'match' && raised.at, '2026-12-02T06:00:00.000Z');

  // The superseded 800 no longer matches.
  assert.equal(checkJobTerms(job({ rate: 800 }), chain).status, 'mismatch');
});

test('a malformed payload is refused rather than read as terms', () => {
  assert.equal(sealedTermsOf(record({ payload: null })), null);
  assert.equal(sealedTermsOf(record({ payload: { jobId: 'j1' } })), null);
  assert.equal(sealedTermsOf(record({ payload: { jobId: 'j1', rate: '800' } })), null);
  // NaN would compare unequal to itself and report a permanent, unfixable mismatch.
  assert.equal(sealedTermsOf(record({ payload: { jobId: 'j1', rate: Number.NaN } })), null);
  assert.equal(sealedTermsOf(record({ payload: { jobId: 'j1', rate: Number.POSITIVE_INFINITY } })), null);
});

test('liveTermsOf normalises the same way sealedTermsOf does', () => {
  assert.deepEqual(liveTermsOf(job({ maistry: '  Murugan ', site: '' })), {
    jobId: 'j1',
    maistry: 'Murugan',
    site: null,
    rate: 800,
  });
});
