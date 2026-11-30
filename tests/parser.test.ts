import assert from 'node:assert';
import test from 'node:test';
import { totals } from '../src/lib/ledger.ts';
import { matchKnownMaistry, parse } from '../src/lib/parser.ts';
import type { Entry } from '../src/lib/types.ts';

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
