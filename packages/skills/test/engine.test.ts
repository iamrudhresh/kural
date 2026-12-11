import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  DEFAULT_PROFILE, LIBRARY, YamlError, SkillError, answer, balanceOf, balances, billText, bodiesLoaded,
  extract, extractPage, guessType, libraryMetas, loadLibrarySkill, loadSkill, pageSkill, parseYaml,
  readBack, readSkillMeta, route, runTurn, rupees, sameCustomer, spokenSegments, toCsv, CONNECTORS, CHANNELS,
} from '../src/index.ts';
import type { KhataEntry, PageField, Profile } from '../src/index.ts';
import { render } from '../scripts/build-library.ts';

const here = dirname(fileURLToPath(import.meta.url));
const NOW = new Date(2026, 11, 13); // Sunday 13 Dec 2026, finale day
const profile = (p: Partial<Profile> = {}): Profile => ({ ...DEFAULT_PROFILE, readbackLang: 'en', ...p });
const turn = (text: string, p: Partial<Profile> = {}, context = {}) =>
  runTurn({ text, installed: libraryMetas(), load: loadLibrarySkill, profile: profile(p), channel: 'web', context, now: NOW });

// ---------- The YAML subset ----------

test('yaml: maps, lists, inline lists and maps, quotes, numbers', () => {
  const y = parseYaml([
    'id: khata',
    'n: 12',
    'ok: true',
    'tags: [a, "b, c", d]',
    'label: {en: "Hi, there", ta: வணக்கம்}',
    'nested:',
    '  deeper: 1',
    'items:',
    '  - plain',
    '  - key: x',
    '    other: [1, 2]',
    "note: patient's words",
  ].join('\n'));
  assert.deepStrictEqual(y, {
    id: 'khata', n: 12, ok: true, tags: ['a', 'b, c', 'd'], label: { en: 'Hi, there', ta: 'வணக்கம்' },
    nested: { deeper: 1 }, items: ['plain', { key: 'x', other: [1, 2] }], note: "patient's words",
  });
});

test('yaml: refuses tabs, duplicate keys and unbalanced brackets, with a line number', () => {
  assert.throws(() => parseYaml('a:\n\tb: 1'), YamlError);
  assert.throws(() => parseYaml('a: 1\na: 2'), /Duplicate key "a" \(line 2\)/);
  assert.throws(() => parseYaml('a: [1, 2'), /Unclosed \[/);
  assert.throws(() => parseYaml('a: {x: 1'), /Unclosed \{/);
});

// ---------- Skill files ----------

const minimal = (front: string, body = '```yaml fields\n- key: amount\n  type: money\n```\n') =>
  `---\n${front}\n---\n${body}`;
const FRONT = 'id: t\nname: T\npack: P\ntrack: civic\nversion: 1\nauthor: me\ndescription: d\nlanguages: [en]';

test('skill file: a minimal skill loads; bad ones fail with a reason a skill author can act on', () => {
  assert.strictEqual(loadSkill(minimal(FRONT)).fields[0].type, 'money');
  assert.throws(() => loadSkill('no frontmatter'), SkillError);
  assert.throws(() => readSkillMeta(minimal(FRONT.replace('track: civic', 'track: mining'))), /track must be one of/);
  assert.throws(() => readSkillMeta(minimal(FRONT.replace('id: t', 'id: Bad Id'))), /lowercase/);
  assert.throws(() => loadSkill(minimal(FRONT, '```yaml fields\n- key: a\n  type: colour\n```\n')), /type must be one of/);
  assert.throws(() => loadSkill(minimal(FRONT, '```yaml fields\n- key: a\n  type: choice\n```\n')), /needs options/);
  assert.throws(
    () => loadSkill(minimal(FRONT, '```yaml fields\n- key: a\n  type: money\n```\n```yaml readback\nen: "{b}"\n```\n')),
    /unknown field "b"/,
  );
  assert.throws(() => loadSkill(minimal(FRONT, 'no fields block')), /needs a ```yaml fields block/);
});

test('library: every shipped skill loads, one track each at least, ids unique', () => {
  const metas = libraryMetas();
  assert.strictEqual(new Set(metas.map((m) => m.id)).size, metas.length);
  for (const t of ['small-business', 'civic', 'healthcare', 'education', 'everyday']) {
    assert.ok(metas.some((m) => m.track === t), `no skill for ${t}`);
  }
  assert.ok(metas.filter((m) => m.track === 'small-business').length >= 3, 'small business is the deep track');
  for (const m of metas) assert.doesNotThrow(() => loadLibrarySkill(m.id), m.id);
});

test('library: the generated bundle matches the .skill.md files and their digests', () => {
  // Normalised, so a Windows checkout with CRLF endings is not mistaken for a stale bundle.
  const file = readFileSync(join(here, '..', 'src', 'library.generated.ts'), 'utf8').replace(/\r\n/g, '\n');
  assert.strictEqual(file, render(), 'library.generated.ts is stale: run `npm run skills`');
  for (const f of LIBRARY) {
    assert.strictEqual(createHash('sha256').update(f.text, 'utf8').digest('hex'), f.sha256, f.file);
  }
});

test('library: every connector a skill names exists in the catalogue', () => {
  const known = new Set(CONNECTORS.map((c) => c.id));
  for (const m of libraryMetas()) for (const c of m.connectors) assert.ok(known.has(c), `${m.id} names ${c}`);
  assert.ok(CHANNELS.some((c) => c.status === 'built') && CHANNELS.some((c) => c.status === 'coming'));
});

// Each skill carries its own examples. A skill does not ship unless they pass,
// routed from the full library exactly as a user's sentence would be.
for (const meta of libraryMetas().filter((m) => m.engine !== 'page')) {
  test(`skill ${meta.id}: its own examples route to it and extract what they promise`, () => {
    const skill = loadLibrarySkill(meta.id);
    assert.ok(skill.examples.length >= 2, `${meta.id} needs at least two examples`);
    for (const ex of skill.examples) {
      const r = turn(ex.say, { readbackLang: ex.lang ?? 'en' });
      assert.strictEqual(r.skill?.id, meta.id, `"${ex.say}" routed to ${r.skill?.id ?? 'nothing'}`);
      for (const [k, v] of Object.entries(ex.expect)) {
        assert.strictEqual(r.values[k], v === null ? undefined : v, `"${ex.say}": ${k}`);
      }
    }
  });
}

// ---------- Extraction rules that protect money ----------

test('money: never a quantity, never a soft word, the amount said with rupees wins', () => {
  const khata = loadLibrarySkill('khata');
  assert.strictEqual(extract(khata, 'Murugan took 2 kg rice 340', { now: NOW }).values.amount, 340);
  assert.strictEqual(extract(khata, 'Murugan took oru kilo, 90 rupees', { now: NOW }).values.amount, 90);
  assert.strictEqual(extract(khata, 'Murugan took rice', { now: NOW }).values.amount, undefined);
  assert.strictEqual(extract(khata, 'Murugan 50 rupees for 3 packets', { now: NOW }).values.amount, 50);
  assert.strictEqual(extract(khata, 'Murugan took do sau rupees', { now: NOW }).values.amount, 200);
});

test('money: out-of-range amounts are not kept; the skill asks again', () => {
  const r = turn('Murugan took 50000000 rupees');
  assert.strictEqual(r.values.amount, undefined);
  assert.strictEqual(r.status, 'ask');
  assert.match(r.say, /How much/);
});

test('phone and dates: spaced mobile numbers, weekdays mean the next one', () => {
  const civic = loadLibrarySkill('civic-grievance');
  assert.strictEqual(extract(civic, 'water problem, call +91 98412-34567', { now: NOW }).values.phone, '9841234567');
  const khata = loadLibrarySkill('khata');
  assert.strictEqual(extract(khata, 'Murugan took 100 pays tomorrow', { now: NOW }).values.due, '2026-12-14');
  assert.strictEqual(extract(khata, 'Murugan took 100 vellikizhamai', { now: NOW }).values.due, '2026-12-18');
  assert.strictEqual(extract(khata, 'Murugan took 100 pays Sunday', { now: NOW }).values.due, '2026-12-20');
});

test('names: a name used before is spelled the same way; question words are never names', () => {
  const khata = loadLibrarySkill('khata');
  assert.strictEqual(extract(khata, 'murukan took 100', { names: ['Murugan'], now: NOW }).values.customer, 'Murugan');
  assert.strictEqual(extract(khata, 'How much does Selvi owe', { now: NOW }).values.customer, 'Selvi');
  assert.strictEqual(extract(khata, 'Muruganukku 200 kadan', { now: NOW }).values.customer, 'Murugan');
});

// ---------- Routing and progressive loading ----------

test('routing: reads headers only; loads exactly one body, the chosen one', () => {
  const before = bodiesLoaded().ids.length;
  const r = turn('Selvi kadan munnooru rupees');
  assert.strictEqual(r.skill?.id, 'khata');
  assert.deepStrictEqual(r.loaded.bodies, ['khata']);
  assert.strictEqual(r.loaded.headers, libraryMetas().length);
  assert.ok(bodiesLoaded().ids.length <= before + 1);
});

test('routing: a known page wins; a pinned skill always wins; nothing said means ask', () => {
  const metas = libraryMetas();
  assert.strictEqual(route('water', metas, { url: 'https://city.gov.in/grievance/new' }).chosen?.meta.id, 'civic-grievance');
  assert.strictEqual(route('anything', metas, { pinned: 'spoken-quiz' }).chosen?.meta.id, 'spoken-quiz');
  const none = turn('hello there');
  assert.strictEqual(none.status, 'none');
  assert.deepStrictEqual(none.loaded.bodies, []);
});

test('routing: a skill that is not installed is never chosen', () => {
  const installed = libraryMetas().filter((m) => m.id !== 'civic-grievance');
  const r = runTurn({ text: 'no water in ward 12', installed, load: loadLibrarySkill, profile: profile(), channel: 'web', now: NOW });
  assert.notStrictEqual(r.skill?.id, 'civic-grievance');
});

test('routing: a sale on credit is a bill, not a khata line', () => {
  assert.strictEqual(turn('Ek kilo dal becha, 260 rupaye, Suresh ko, udhaar').skill?.id, 'sale-bill');
  assert.strictEqual(turn('Suresh udhaar 260 rupaye').skill?.id, 'khata');
});

// ---------- Read-back shaped by instructions ----------

test('rupees: Indian grouping', () => {
  assert.strictEqual(rupees(340), '₹340');
  assert.strictEqual(rupees(125000), '₹1,25,000');
  assert.strictEqual(rupees(10000000), '₹1,00,00,000');
  assert.strictEqual(rupees(99.5), '₹99.50');
});

test('instructions: language, honorific, code-mix, length and name all change what is heard', () => {
  const khata = loadLibrarySkill('khata');
  const values = { customer: 'Murugan', kind: 'credit', amount: 340, items: 'rice' };
  const ta = readBack(khata, values, profile({ readbackLang: 'ta', codeMix: false })).text;
  assert.match(ta, /முருகன்|Murugan/);
  assert.match(ta, /கடனாக வாங்கினார்/);
  assert.match(ta, /சேமிக்கலாமா\?$/);
  const taMix = readBack(khata, values, profile({ readbackLang: 'ta', codeMix: true, honorific: 'friendly' })).text;
  assert.match(taMix, /credit-la vaanginaar/);
  assert.match(taMix, /Save pannava\?$/);
  const short = readBack(khata, values, profile({ length: 'short' })).text;
  assert.ok(!short.includes('rice'), 'short drops optional parts');
  assert.match(short, /₹340/);
  const named = readBack(khata, values, profile({ name: 'Anbu' })).text;
  assert.match(named, /^Anbu, /);
  const hi = readBack(khata, values, profile({ readbackLang: 'hi', codeMix: false })).text;
  assert.match(hi, /उधार लिए/);
});

// ---------- Turns, trace and proof ----------

test('a turn walks all five layers in order and waits for yes', () => {
  const r = turn('Murugan took 2 kg rice and oil, 340 rupees, pays Friday');
  assert.strictEqual(r.status, 'ready');
  assert.deepStrictEqual(r.trace.map((s) => s.layer), ['channel', 'instructions', 'skill', 'connector', 'proof']);
  assert.match(r.say, /Shall I save it\?$/);
  assert.deepStrictEqual(r.connectors, ['ledger', 'whatsapp-share', 'csv-export']);
});

test('a question is answered, never saved and never read back for consent', () => {
  const r = turn('how much does Murugan owe');
  assert.strictEqual(r.status, 'query');
  assert.strictEqual(r.values.amount, undefined);
  assert.strictEqual(r.say, '');
});

test('the wage skill uses Kural Saatchi\'s parser and asks for the seal', () => {
  const r = turn('full day, 200 advance');
  assert.strictEqual(r.skill?.id, 'wage-witness');
  assert.strictEqual(r.kural?.intent, 'daily_entry');
  assert.strictEqual(r.skill?.proof, 'seal');
  assert.match(r.trace[4].detail, /signed on this phone/);
});

test('yes and no as people say them, only in short replies', () => {
  for (const y of ['yes', 'Aamaa', 'seri', 'haan ji', 'ok save', 'சரி', 'हाँ']) assert.strictEqual(answer(y), 'yes', y);
  for (const n of ['no', 'illa', 'venam', 'nahi', 'வேண்டாம்', 'नहीं']) assert.strictEqual(answer(n), 'no', n);
  assert.strictEqual(answer('yes he took 500 rupees on credit yesterday'), null);
  assert.strictEqual(answer(''), null);
});

// ---------- Khata arithmetic ----------

const entry = (customer: string, kind: KhataEntry['kind'], amount: number, at: number): KhataEntry =>
  ({ id: `${at}`, at, customer, kind, amount, heard: '' });

test('khata: balances by customer, matched by sound, most owed first', () => {
  const book = [entry('Murugan', 'credit', 340, 1), entry('Murukan', 'credit', 160, 2), entry('Murugan', 'payment', 200, 3),
    entry('Selvi', 'credit', 900, 4)];
  const all = balances(book);
  assert.deepStrictEqual(all.map((b) => [b.customer, b.due]), [['Selvi', 900], ['Murugan', 300]]);
  assert.strictEqual(balanceOf(book, 'murugan')?.due, 300);
  assert.ok(sameCustomer('Lakshmi', 'lakshmi'));
  assert.ok(!sameCustomer('Ravi', 'Raju'));
});

test('csv and bill text: commas and quotes are escaped; the bill says the total', () => {
  assert.strictEqual(toCsv([{ a: 'x, y', b: 'say "hi"' }]), 'a,b\n"x, y","say ""hi"""');
  assert.match(billText({ no: 7, at: 0, items: 'rice', amount: 380, mode: 'UPI', heard: '' }, 'Anbu Stores'), /Bill #7[\s\S]*₹380/);
});

// ---------- Any open form ----------

const FORM: PageField[] = [
  { ref: 'name', label: 'Full name *', kind: 'text', required: true },
  { ref: 'mobile', label: 'Mobile number', kind: 'tel', required: true },
  { ref: 'age', label: 'Age', kind: 'number' },
  { ref: 'scheme', label: 'Pension scheme', kind: 'select', options: ['Old age pension', 'Widow pension', 'Disability pension'] },
  { ref: 'address', label: 'Address', kind: 'textarea' },
];

test('page form: types guessed from inputs and labels', () => {
  assert.deepStrictEqual(FORM.map(guessType), ['person', 'phone', 'number', 'choice', 'text']);
});

test('page form: spoken box names split the sentence; each box gets its own part', () => {
  const skill = pageSkill(FORM, libraryMetas().find((m) => m.id === 'any-form')!);
  const said = 'name Kannan Pillai, mobile 98412 34567, age 71, scheme old age pension, address 4 Gandhi Street Madurai';
  assert.deepStrictEqual(spokenSegments(said, skill).f0, 'Kannan Pillai');
  const r = extractPage(skill, said, { now: NOW });
  assert.strictEqual(r.values.f0, 'Kannan Pillai');
  assert.strictEqual(r.values.f1, '9841234567');
  assert.strictEqual(r.values.f2, 71);
  assert.strictEqual(r.values.f3, 'Old age pension');
  assert.strictEqual(r.values.f4, '4 Gandhi Street Madurai');
  assert.deepStrictEqual(r.missing, []);
});

test('page form: the any-form skill is used when an open form matches no other skill', () => {
  const r = turn('name Kannan, mobile 9841234567', {}, { pageFields: FORM });
  assert.strictEqual(r.skill?.id, 'any-form');
  assert.strictEqual(r.status, 'ready');
  assert.match(r.say, /Full name: Kannan\./);
  assert.match(r.say, /Shall I fill the form\?$/);
  const short = turn('name Kannan, mobile 9841234567', { length: 'short' }, { pageFields: FORM });
  assert.match(short.say, /Full name: Kannan\. Mobile number: 98412 34567\. Shall/, 'short never empties a form read-back');
});

// ---------- Skill Studio ----------

test('studio: the starter skill parses, routes among the library and passes its own examples', async () => {
  const { checkSkill, STUDIO_TEMPLATE } = await import('../src/index.ts');
  const r = checkSkill(STUDIO_TEMPLATE, libraryMetas(), NOW);
  assert.ok(r.ok);
  assert.ok(r.allPass, JSON.stringify(r.examples));
  assert.deepStrictEqual(r.warnings, []);
});

test('studio: errors name the line; built-in ids are refused; failing examples are reported field by field', async () => {
  const { checkSkill, STUDIO_TEMPLATE } = await import('../src/index.ts');
  const tab = checkSkill(STUDIO_TEMPLATE.replace('name: Tailor order', 'name: Tailor order\n\tbad: 1'));
  assert.ok(!tab.ok && tab.line === 3, JSON.stringify(tab));
  const clash = checkSkill(STUDIO_TEMPLATE.replace('id: tailor-order', 'id: khata'));
  assert.ok(!clash.ok && /built-in/.test(clash.error));
  const wrong = checkSkill(STUDIO_TEMPLATE.replace('amount: 450}', 'amount: 999}'));
  assert.ok(wrong.ok && !wrong.allPass);
  assert.deepStrictEqual(wrong.examples[0].wrong, [{ key: 'amount', expected: 999, got: 450 }]);
});
