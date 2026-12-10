import assert from 'node:assert';
import test from 'node:test';
import { checkSpokenRate, parse } from '@kural/core';

test('the maistry saying the agreed figure matches', () => {
  for (const said of ['yes 800 rupees a day', 'aama ennooru rupees', 'हाँ आठ सौ', 'ஆமா 800 ரூபாய்'])
    assert.equal(checkSpokenRate(said, 800), 'matches', said);
});

test('a different figure, or two figures, differs', () => {
  assert.equal(checkSpokenRate('600 rupees', 800), 'differs');
  assert.equal(checkSpokenRate('800 illa 600 thaan', 800), 'differs');
});

test('no figure, a refusal or silence is unheard, never a match', () => {
  for (const said of ['aama seri', '', 'hello testing', '800 illa', 'आठ सौ नहीं'])
    assert.equal(checkSpokenRate(said, 800), 'unheard', said);
});

test('Hindi half and quarter amounts are the amounts workers mean', () => {
  const cases: [string, number][] = [
    ['dedh sau', 150], ['डेढ़ सौ', 150], ['dhai sau', 250], ['ढाई सौ', 250],
    ['sadhe paanch sau', 550], ['साढ़े सात सौ', 750], ['sava sau', 125], ['सवा पांच सौ', 525],
    ['paune aath sau', 775], ['dedh hazaar', 1500], ['ढाई हज़ार', 2500],
  ];
  for (const [said, amount] of cases)
    assert.equal(parse(`${said} advance liya`).advance, amount, said);
});
