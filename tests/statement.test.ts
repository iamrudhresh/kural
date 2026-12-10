import assert from 'node:assert';
import test from 'node:test';
import { recordingCount, rowHasRecording, sealedAudioOf, statementRows } from '@kural/core';
import type { Entry } from '@kural/core';
import type { Sealed } from '@kural/evidence';
import { buildDemo } from '../src/lib/demo.ts';

const NOW = new Date(2026, 11, 13, 20).getTime();
let n = 0;
const id = () => `id${n++}`;

/** A sealed record with only the fields this file reads. The signature is not
 *  checked here — verifyChain() is what makes these trustworthy, and it has
 *  its own tests in packages/evidence. */
const sealedRecord = (seq: number, audioSha256: string | null): Sealed => ({
  seq, prevHash: 'x', type: 'entry', payload: {}, transcript: null, lang: 'ta',
  audioSha256, at: new Date(NOW).toISOString(), hash: `h${seq}`, sig: 's', keyId: 'k',
});

test('the worked example declares no recordings, rather than implying it has some', () => {
  const { job, entries } = buildDemo(NOW, id);

  // This is the honest position and it is deliberate: no worker's voice was
  // invented to fill the Voice column. The assertion is a guard, not a wish —
  // if someone attaches clips to the example later, this fails and makes them
  // decide whether the audio is real.
  assert.equal(recordingCount(job, entries), 0);
  for (const e of entries) assert.equal(e.hasAudio, false);
});

test('every example row says so individually, so the column is never ambiguous', () => {
  const { job, entries } = buildDemo(NOW, id);
  const rows = statementRows(job, entries);

  assert.equal(rows.length, 23);
  assert.ok(rows.every((r) => r.hasAudio === false));
});

test('recordingCount counts the rows a statement can actually play', () => {
  const job = { id: 'j', rate: 800 };
  const entries: Entry[] = [
    { id: 'a', jobId: 'j', at: NOW, day: 1, overtime_hours: 0, advance: 0, transcript: '', status: 'confirmed', hasAudio: true },
    { id: 'b', jobId: 'j', at: NOW, day: 1, overtime_hours: 0, advance: 0, transcript: '', status: 'confirmed', hasAudio: false },
    { id: 'c', jobId: 'j', at: NOW, day: 1, overtime_hours: 0, advance: 0, transcript: '', status: 'confirmed' },
  ];

  assert.equal(recordingCount(job, entries), 1);
});

test('a replaced row is not offered for playback, so it is not counted', () => {
  const job = { id: 'j', rate: 800 };
  const entries: Entry[] = [
    { id: 'a', jobId: 'j', at: NOW, day: 1, overtime_hours: 0, advance: 0, transcript: '', status: 'replaced', hasAudio: true },
    { id: 'b', jobId: 'j', at: NOW, day: 1, overtime_hours: 0, advance: 0, transcript: '', status: 'confirmed', hasAudio: true },
  ];

  // The statement hides replaced rows, so counting them would promise a play
  // button that never renders.
  assert.equal(recordingCount(job, entries), 1);
  assert.equal(statementRows(job, entries).length, 1);
});

test("another job's recordings do not count towards this statement", () => {
  const job = { id: 'j', rate: 800 };
  const entries: Entry[] = [
    { id: 'a', jobId: 'other', at: NOW, day: 1, overtime_hours: 0, advance: 0, transcript: '', status: 'confirmed', hasAudio: true },
  ];

  assert.equal(recordingCount(job, entries), 0);
});

// The same shape as the rate bug: a display field with evidentiary meaning that
// the chain did not cover. `hasAudio` lives unsealed in localStorage, so on its
// own it would put a play button and "carries a recording" on a row whose
// sealed record holds no audio at all — while the panel still read "Seal
// intact". Where a row is sealed, the seal decides.

test('the seal overrides an unsealed hasAudio that claims a recording', () => {
  const chain = [sealedRecord(0, null)];
  const row = { seq: 0, hasAudio: true };

  assert.equal(sealedAudioOf(0, chain), false);
  assert.equal(rowHasRecording(row, chain), false);
});

test('the seal overrides an unsealed hasAudio that hides a recording', () => {
  const chain = [sealedRecord(0, 'abc123')];

  assert.equal(rowHasRecording({ seq: 0, hasAudio: false }, chain), true);
});

test('an unsealed row falls back to the flag, because we cannot tell why it is unsealed', () => {
  // A row predating the seal, one saved with no signing key, and one an
  // attacker removed are indistinguishable. Saying "no recording" with
  // confidence would be a claim we cannot support.
  assert.equal(sealedAudioOf(null, []), null);
  assert.equal(sealedAudioOf(7, [sealedRecord(0, null)]), null);
  assert.equal(rowHasRecording({ seq: null, hasAudio: true }, []), true);
  assert.equal(rowHasRecording({ seq: null, hasAudio: false }, []), false);
});

test('the count follows the seal too, so the caption cannot be edited into lying', () => {
  const job = { id: 'j', rate: 800 };
  const entries: Entry[] = [
    { id: 'a', jobId: 'j', seq: 0, at: NOW, day: 1, overtime_hours: 0, advance: 0, transcript: '', status: 'confirmed', hasAudio: true },
    { id: 'b', jobId: 'j', seq: 1, at: NOW, day: 1, overtime_hours: 0, advance: 0, transcript: '', status: 'confirmed', hasAudio: true },
  ];
  const chain = [sealedRecord(0, 'abc123'), sealedRecord(1, null)];

  // Row b claims audio the chain never sealed, so it does not count.
  assert.equal(recordingCount(job, entries, chain), 1);
  // Without the chain the edit would have gone unnoticed — this is the bug.
  assert.equal(recordingCount(job, entries), 2);
});

test('the sealed example is unaffected: no chain record carries audio', () => {
  const { job, entries } = buildDemo(NOW, id);
  const chain = entries.map((_, i) => sealedRecord(i + 1, null));

  assert.equal(recordingCount(job, entries, chain), 0);
});
