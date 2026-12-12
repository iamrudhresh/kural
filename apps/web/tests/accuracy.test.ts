import assert from 'node:assert';
import test from 'node:test';
import { charErrorRate, compareFields, summarise, wordErrorRate } from '../src/lib/accuracy.ts';

const close = (a: number, b: number, why = '') => assert.ok(Math.abs(a - b) < 1e-9, `${why} got ${a}, want ${b}`);

test('word error rate counts substitutions, deletions and insertions', () => {
  close(wordErrorRate('full day today advance', 'full day today advance').wer, 0, 'identical');
  // one word of four replaced
  close(wordErrorRate('full day today advance', 'full day today advanced').wer, 0.25, 'substitution');
  // one word of four dropped
  close(wordErrorRate('full day today advance', 'full day today').wer, 0.25, 'deletion');
  // one word added to four
  close(wordErrorRate('full day today advance', 'full day today advance please').wer, 0.25, 'insertion');
});

test('word error rate reports the counts behind the number', () => {
  const r = wordErrorRate('innikku full day velai', 'innikku full day');
  assert.equal(r.words, 4);
  assert.deepEqual([r.substitutions, r.deletions, r.insertions], [0, 1, 0]);
});

test('word error rate ignores case, punctuation and extra spaces', () => {
  close(wordErrorRate('Full day today, 200 advance.', 'full day today 200 advance').wer, 0);
});

test('word error rate handles empty input without dividing by zero', () => {
  close(wordErrorRate('', '').wer, 0, 'both empty');
  close(wordErrorRate('full day', '').wer, 1, 'nothing heard');
  close(wordErrorRate('', 'full day').wer, 1, 'heard words that were never said');
});

test('character error rate is gentler than word error rate on Tamil endings', () => {
  // One wrong ending in a long agglutinated word is a whole word gone by WER,
  // but only a few characters by CER. Both numbers belong in the report.
  const ref = 'இன்னைக்கு முழு நாள் வேலை';
  const hyp = 'இன்னைக்கு முழு நாள் வேலைக்கு';
  const w = wordErrorRate(ref, hyp).wer;
  const c = charErrorRate(ref, hyp);
  close(w, 0.25, 'one word of four wrong');
  assert.ok(c < w, `CER ${c} should be below WER ${w}`);
  assert.ok(c > 0, 'but not zero');
});

test('character error rate is zero for an exact match and one for nothing heard', () => {
  close(charErrorRate('full day', 'full day'), 0);
  close(charErrorRate('full day', ''), 1);
});

test('field comparison scores only the fields a case cares about', () => {
  const expected = { day: 1, overtime_hours: 2, advance: 200 };
  const r = compareFields(expected, { day: 1, overtime_hours: 2, advance: 200, intent: 'daily_entry' });
  assert.equal(r.total, 3);
  assert.equal(r.correct, 3);
  assert.ok(r.exact);
});

test('field comparison names the field that went wrong', () => {
  const r = compareFields({ day: 1, advance: 0 }, { day: 1, advance: 200 });
  assert.equal(r.correct, 1);
  assert.equal(r.total, 2);
  assert.ok(!r.exact);
  const bad = r.fields.filter((f) => !f.ok);
  assert.equal(bad.length, 1);
  assert.equal(bad[0].name, 'advance');
  assert.equal(bad[0].expected, 0);
  assert.equal(bad[0].actual, 200);
});

test('field comparison treats a missing field as wrong, not as zero', () => {
  const r = compareFields({ advance: 0 }, {});
  assert.equal(r.correct, 0);
  assert.equal(r.fields[0].actual, undefined);
});

test('the summary counts fields and whole sentences separately', () => {
  const s = summarise([
    { fields: { correct: 3, total: 3, exact: true, fields: [] } },
    { fields: { correct: 2, total: 3, exact: false, fields: [] } },
  ]);
  assert.equal(s.cases, 2);
  assert.equal(s.fieldsCorrect, 5);
  assert.equal(s.fieldsTotal, 6);
  close(s.fieldAccuracy, 5 / 6, 'field accuracy');
  assert.equal(s.exactCases, 1);
  close(s.exactAccuracy, 0.5, 'whole-sentence accuracy');
});

test('the summary averages error rates over only the cases that had audio', () => {
  const s = summarise([
    { fields: { correct: 1, total: 1, exact: true, fields: [] }, wer: 0.2, cer: 0.1 },
    { fields: { correct: 1, total: 1, exact: true, fields: [] } }, // text-only case
    { fields: { correct: 1, total: 1, exact: true, fields: [] }, wer: 0.4, cer: 0.3 },
  ]);
  assert.equal(s.scoredAudio, 2);
  close(s.meanWer!, 0.3, 'mean WER');
  close(s.meanCer!, 0.2, 'mean CER');
});

test('the summary reports no error rate when nothing was transcribed', () => {
  const s = summarise([{ fields: { correct: 1, total: 1, exact: true, fields: [] } }]);
  assert.equal(s.scoredAudio, 0);
  assert.equal(s.meanWer, null);
  assert.equal(s.meanCer, null);
});
