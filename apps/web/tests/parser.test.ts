import assert from 'node:assert';
import test from 'node:test';
import { totals } from '@kural/core';
import { matchKnownMaistry, parse } from '@kural/core';
import type { Entry } from '@kural/core';

test('new job in English', () => {
  const r = parse('New work. Maistry Murugan, Avinashi Road site, 800 rupees a day.');
  assert.equal(r.intent, 'new_job');
  assert.equal(r.maistry, 'Murugan');
  assert.equal(r.site, 'Avinashi Road');
  assert.equal(r.rate, 800);
});

test('new job in Tamil script', () => {
  const r = parse('புது வேலை மேஸ்திரி முருகன் ஒரு நாளைக்கு 800 ரூபாய்');
  assert.equal(r.intent, 'new_job');
  assert.equal(r.maistry, 'முருகன்');
  assert.equal(r.rate, 800);
});

test('new job in Hindi', () => {
  const r = parse('नया काम ठेकेदार रमेश रोज 750 रुपये');
  assert.equal(r.intent, 'new_job');
  assert.equal(r.maistry, 'रमेश');
  assert.equal(r.rate, 750);
});

test('daily entry in English', () => {
  const r = parse('Full day today, two hours overtime, took 200 advance.');
  assert.equal(r.intent, 'daily_entry');
  assert.equal(r.day, 1);
  assert.equal(r.overtime_hours, 2);
  assert.equal(r.advance, 200);
});

test('daily entry in romanised Tamil-English mix', () => {
  const r = parse('Innikku full day velai, rendu mani neram overtime, irunooru advance vaanginen');
  assert.equal(r.intent, 'daily_entry');
  assert.equal(r.day, 1);
  assert.equal(r.overtime_hours, 2);
  assert.equal(r.advance, 200);
});

test('daily entry in Tamil script with English loanwords', () => {
  const r = parse('இன்னைக்கு ஃபுல் டே வேலை ரெண்டு மணி நேரம் ஓவர்டைம் 200 அட்வான்ஸ் வாங்கினேன்');
  assert.equal(r.intent, 'daily_entry');
  assert.equal(r.day, 1);
  assert.equal(r.overtime_hours, 2);
  assert.equal(r.advance, 200);
});

test('daily entry in romanised Hindi', () => {
  const r = parse('Aaj full day kaam kiya, do ghante overtime, do sau advance liya');
  assert.equal(r.intent, 'daily_entry');
  assert.equal(r.day, 1);
  assert.equal(r.overtime_hours, 2);
  assert.equal(r.advance, 200);
});

test('daily entry in Devanagari', () => {
  const r = parse('आज फुल डे काम किया दो घंटे ओवरटाइम 200 एडवांस लिया');
  assert.equal(r.day, 1);
  assert.equal(r.overtime_hours, 2);
  assert.equal(r.advance, 200);
});

test('half day and no work', () => {
  assert.equal(parse('half day only').day, 0.5);
  assert.equal(parse('அரை நாள்').day, 0.5);
  assert.equal(parse('innaikku velai illai').day, 0);
});

test('payment without a work day', () => {
  const r = parse('Murugan gave me 5000 today');
  assert.equal(r.intent, 'payment');
  assert.equal(r.advance, 5000);
});

test('balance, statement, undo', () => {
  assert.equal(parse('How much does Murugan owe me?').intent, 'balance');
  assert.equal(parse('Murugan evvalavu baaki').intent, 'balance');
  assert.equal(parse('मेरा हिसाब दो').intent, 'statement');
  assert.equal(parse('give my account').intent, 'statement');
  assert.equal(parse('delete the last entry').intent, 'undo');
});

test('yes and no in three languages', () => {
  for (const y of ['yes', 'aama', 'சரி', 'haan', 'theek hai']) assert.equal(parse(y).intent, 'yes', y);
  for (const n of ['no', 'illa', 'இல்லை', 'nahi']) assert.equal(parse(n).intent, 'no', n);
});

test('maistry confirms the rate', () => {
  const r = parse('yes 800');
  assert.equal(r.intent, 'yes');
  assert.equal(r.rate, 800);
});

test('unknown speech stays unknown', () => {
  assert.equal(parse('the weather is nice').intent, 'unknown');
  assert.equal(parse('').intent, 'unknown');
});

test('misheard maistry name matches by sound', () => {
  assert.equal(matchKnownMaistry('how much does murukan owe', ['Murugan', 'Selvam']), 'Murugan');
  assert.equal(matchKnownMaistry('how much does selvan owe', ['Murugan', 'Selvam']), 'Selvam');
});

test('ledger maths matches the Activity 1 example', () => {
  const job = { id: 'j1', rate: 800 };
  const entries: Entry[] = [];
  for (let i = 0; i < 19; i++) entries.push({ id: `d${i}`, jobId: 'j1', day: 1, at: i, status: 'confirmed' });
  for (let i = 0; i < 4; i++) entries.push({ id: `a${i}`, jobId: 'j1', day: null, advance: 1000, at: 100 + i, status: 'confirmed' });
  let t = totals(job, entries);
  assert.deepEqual([t.days, t.earned, t.received, t.due], [19, 15200, 4000, 11200]);

  entries.push({ id: 'x', jobId: 'j1', day: 1, overtime_hours: 2, advance: 200, at: 200, status: 'confirmed' });
  t = totals(job, entries);
  assert.deepEqual([t.days, t.earned, t.received, t.due], [20, 16200, 4200, 12000]);

  entries[entries.length - 1].status = 'replaced';
  assert.equal(totals(job, entries).due, 11200);
});

// ---------- Negation, compound numbers and "yesterday" ----------
// A worker who says he took no advance must not have one recorded against him.

test('negated overtime is not recorded', () => {
  const a = parse('no overtime today full day');
  assert.equal(a.day, 1);
  assert.equal(a.overtime_hours, 0);

  const b = parse('आज पूरा दिन काम किया ओवरटाइम नहीं');
  assert.equal(b.day, 1);
  assert.equal(b.overtime_hours, 0);

  const c = parse('innikku full day velai, overtime illa');
  assert.equal(c.day, 1);
  assert.equal(c.overtime_hours, 0);
});

test('negated advance is not recorded in English', () => {
  const r = parse('Full day today, advance not taken, 800 rupees pending');
  assert.equal(r.intent, 'daily_entry');
  assert.equal(r.day, 1);
  assert.equal(r.advance, 0);
});

test('negated advance is not recorded in romanised Hindi', () => {
  const r = parse('aaj full day, 200 advance nahi liya');
  assert.equal(r.intent, 'daily_entry');
  assert.equal(r.day, 1);
  assert.equal(r.advance, 0);
});

test('negated advance is not recorded in romanised Tamil', () => {
  const r = parse('innikku full day velai, 200 advance vaangala');
  assert.equal(r.intent, 'daily_entry');
  assert.equal(r.day, 1);
  assert.equal(r.advance, 0);
});

test('a denied payment is never saved as money received', () => {
  const r = parse('I did not get 500 advance');
  assert.equal(r.advance, 0);
  assert.notEqual(r.intent, 'payment');
});

test('an advance that was taken is still recorded', () => {
  // The negation fix must not swallow ordinary advances.
  assert.equal(parse('full day today, took 200 advance').advance, 200);
  assert.equal(parse('aaj full day, 200 advance liya').advance, 200);
  assert.equal(parse('innikku full day, irunooru advance vaanginen').advance, 200);
  assert.equal(parse('full day, three hours overtime').overtime_hours, 3);
});

test('compound Tamil amounts add the hundreds and the tens', () => {
  assert.equal(parse('innikku full day, irunooti ambathu advance').advance, 250);
  assert.equal(parse('innikku full day, irunooru ambathu advance').advance, 250);
  assert.equal(parse('ainooti muppathu advance vaanginen').advance, 530);
  assert.equal(parse('full day, ambathu rupees advance').advance, 50);
});

test('yesterday is not saved as today', () => {
  const r = parse('yesterday full day');
  assert.equal(r.day, 1);
  assert.equal(r.day_offset, -1);

  assert.equal(parse('nethu full day velai').day_offset, -1);
  assert.equal(parse('कल फुल डे काम किया').day_offset, -1);
  assert.equal(parse('full day today').day_offset, 0);
});

test('a negated work day does not cancel an advance taken the same day', () => {
  // "No work, but I took a 200 advance" — the advance is still real.
  const r = parse('velai illai aana 200 advance vaanginen');
  assert.equal(r.day, 0);
  assert.equal(r.advance, 200);

  const h = parse('aaj kaam nahi kiya, 200 advance liya');
  assert.equal(h.day, 0);
  assert.equal(h.advance, 200);
});

test('short-vowel romanisations of Tamil thousands are understood', () => {
  // Speech recognition spells these inconsistently: aayiram / ayiram.
  assert.equal(parse('murugan ayiram rupaai kuduthaar').advance, 1000);
  assert.equal(parse('murugan aayiram rupaai kuduthaar').advance, 1000);
  assert.equal(parse('rendayiram advance vaanginen').advance, 2000);
});

// Sarvam writes "full day" and "half day" as one word (முழுநாள், அரைநாள்), not as typed.
test('a spoken Tamil day is understood when the transcript joins the words', () => {
  const full = parse('இன்னைக்கு முழுநாள் வேலை, 200 ரூபாய் அட்வான்ஸ் வாங்கினேன்.');
  assert.equal(full.intent, 'daily_entry');
  assert.equal(full.day, 1);
  assert.equal(full.advance, 200);
  const half = parse('இன்னைக்கு அரைநாள், 2 மணி நேரம் ஓவர் டைம்.');
  assert.equal(half.day, 0.5);
  assert.equal(half.overtime_hours, 2);
  const leave = parse('இன்னைக்கு லீவு');
  assert.equal(leave.intent, 'daily_entry');
  assert.equal(leave.day, 0);
});

test('yesterday, as the speech service spells it in Tamil, is not saved as today', () => {
  for (const said of ['நேர்று பாதி நாள் தான் வேலை', 'நேத்திக்கு பாதி நாள்', 'netru half day']) {
    const r = parse(said);
    assert.equal(r.day_offset, -1, said);
    assert.equal(r.day, 0.5, said);
  }
});
