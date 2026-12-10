// Sentences as Sarvam actually writes them: Tamil script, "overtime" as two words.
import assert from 'node:assert';
import test from 'node:test';
import { checkSpokenRate, parse } from '@kural/core';

test('"no overtime" in Tamil script records none', () => {
  for (const said of ['இன்னைக்கு ஃபுல் டே வேலை, ஓவர் டைம் இல்ல.', 'இன்னைக்கு ஃபுல் டே வேலை ஓவர்டைம் இல்லை']) {
    assert.equal(parse(said).overtime_hours, 0, said);
    assert.equal(parse(said).day, 1, said);
  }
});

test('"no work" does not cancel the advance said after it', () => {
  const said = 'வேலை இல்லை, ஆனால் 200 அட்வான்ஸ் வாங்கினேன்.';
  assert.equal(parse(said).day, 0);
  assert.equal(parse(said).advance, 200);
});

test('"not 800" in Tamil script is not a confirmation of 800', () => {
  assert.equal(checkSpokenRate('800 ரூபாய் இல்ல', 800), 'unheard');
});

test('"வாங்கலாம்" (how "didn\'t take" is often written) records no advance', () => {
  // Neither "வாங்கல" nor "வாங்கலாம்" says money changed hands.
  const said = 'இன்னைக்கு ஃபுல் டே வேலை, 200 அட்வான்ஸ் வாங்கலாம்.';
  assert.equal(parse(said).advance, 0);
  assert.equal(parse(said).day, 1);
});
