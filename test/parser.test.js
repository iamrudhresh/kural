'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { parse, matchKnownMaistry } = require('../src/parser');
const Ledger = require('../src/ledger');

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
  const entries = [];
  for (let i = 0; i < 19; i++) entries.push({ jobId: 'j1', day: 1, at: i, status: 'confirmed' });
  for (let i = 0; i < 4; i++) entries.push({ jobId: 'j1', day: null, advance: 1000, at: 100 + i, status: 'confirmed' });
  let t = Ledger.totals(job, entries);
  assert.deepEqual([t.days, t.earned, t.received, t.due], [19, 15200, 4000, 11200]);

  entries.push({ jobId: 'j1', day: 1, overtime_hours: 2, advance: 200, at: 200, status: 'confirmed' });
  t = Ledger.totals(job, entries);
  assert.deepEqual([t.days, t.earned, t.received, t.due], [20, 16200, 4200, 12000]);

  entries[entries.length - 1].status = 'replaced';
  assert.equal(Ledger.totals(job, entries).due, 11200);
});

// Judges and the demo video rely on these totals, whatever day the demo is loaded.
test('Load demo gives the same totals on every day of the week', () => {
  const app = require('node:fs').readFileSync(require.resolve('../public/app.js'), 'utf8');
  const source = app.slice(app.indexOf('function loadDemo()'), app.indexOf('// ---------- Small helpers'));
  for (let date = 1; date <= 7; date++) {
    class Today extends Date {
      constructor(...args) { if (args.length) super(...args); else super(2026, 11, date, 20); }
    }
    let id = 0;
    const S = { jobs: [], entries: [] };
    new Function('Date', 'Store', 'S', 'persist', 'render', `${source}; loadDemo();`)(
      Today, { id: () => `id${id++}` }, S, () => {}, () => {});
    const t = Ledger.totals(S.jobs[0], S.entries);
    assert.deepEqual([t.days, t.earned, t.received, t.due], [19, 15200, 4000, 11200], new Today().toDateString());
    assert.ok(S.entries.every((e) => e.at >= S.jobs[0].createdAt && e.at < new Today().setHours(0, 0, 0, 0)), 'entries sit between job start and yesterday');
  }
});

test('past entries are not described as today', () => {
  const src = require('node:fs').readFileSync(require.resolve('../public/i18n.js'), 'utf8');
  const I18N = new Function(`${src}; return I18N;`)();
  const entry = { overtime_hours: 2, advance: 200 };
  for (const [lang, today] of [['ta', 'இன்னைக்கு'], ['hi', 'आज']]) {
    const t = I18N[lang];
    assert.ok(t.entryParts(entry, t.day[1]).startsWith(today), `${lang} read-back says today`);
    assert.ok(!t.entryParts(entry, t.day[1], false).includes(today), `${lang} history does not`);
  }
});
