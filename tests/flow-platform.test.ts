import assert from 'node:assert';
import test from 'node:test';
import { createPlatform } from '../src/lib/flow/platform.ts';
import { commit, exportCsv, kuralHandoffUrl } from '../src/lib/flow/actions.ts';
import { loadFlow, memoryKV, saveFlow, emptyFlowData } from '../src/lib/flow/store.ts';

const NOW = new Date(2026, 11, 13, 10).getTime();

function phone() {
  const kv = memoryKV();
  const spoken: string[] = [];
  const p = createPlatform({ kv, speak: (t) => { spoken.push(t); }, now: () => NOW });
  p.setProfile({ readbackLang: 'en', codeMix: false });
  return { p, kv, spoken };
}

test('platform: say, hear the read-back, say yes, and the khata has the line', () => {
  const { p, kv, spoken } = phone();
  const t = p.say('Murugan took 2 kg rice and oil, 340 rupees, pays Friday');
  assert.strictEqual(t?.phase, 'readback');
  assert.match(spoken.at(-1) ?? '', /Murugan took on credit ₹340/);
  assert.strictEqual(p.getState().data.khata.length, 0, 'nothing is saved before yes');
  const done = p.say('aamaa');
  assert.strictEqual(done?.phase, 'saved');
  assert.strictEqual(p.getState().data.khata.length, 1);
  assert.strictEqual(p.getState().data.khata[0].amount, 340);
  assert.strictEqual(loadFlow(kv).khata.length, 1, 'kept on the device');
  assert.match(done?.say ?? '', /owes ₹340/);
  assert.ok(done?.effects.some((e) => e.type === 'share' && e.url.startsWith('https://wa.me/?text=')));
});

test('platform: no means nothing is saved', () => {
  const { p } = phone();
  p.say('Selvi kadan 300 rupees');
  const t = p.say('illa');
  assert.strictEqual(t?.phase, 'idle');
  assert.strictEqual(p.getState().data.khata.length, 0);
});

test('platform: a missing amount is asked for, and the answer completes the same entry', () => {
  const { p } = phone();
  const ask = p.say('Murugan took rice');
  assert.strictEqual(ask?.phase, 'asking');
  assert.match(ask?.say ?? '', /How much/);
  const rb = p.say('340 rupees');
  assert.strictEqual(rb?.phase, 'readback');
  assert.strictEqual(rb?.result.skill?.id, 'khata');
  assert.strictEqual(rb?.result.values.customer, 'Murugan');
  assert.strictEqual(rb?.result.values.amount, 340);
});

test('platform: "how much does he owe" answers from the book and writes nothing', () => {
  const { p } = phone();
  p.say('Murugan took 340 rupees'); p.say('yes');
  p.say('Murukan 100 rupees kuduthaan'); p.say('yes');
  const before = p.getState().data.khata.length;
  const q = p.say('How much does Murugan owe?');
  assert.strictEqual(q?.phase, 'answered');
  assert.strictEqual(q?.say, 'Murugan owes ₹240.');
  assert.strictEqual(p.getState().data.khata.length, before);
});

test('platform: a skill that is not installed is not used until it is installed from the store', () => {
  const { p } = phone();
  const before = p.say('No water in ward 12 for 3 days');
  assert.notStrictEqual(before?.result.skill?.id, 'civic-grievance');
  p.install('civic-grievance');
  const after = p.say('No water in ward 12 for 3 days');
  assert.strictEqual(after?.result.skill?.id, 'civic-grievance');
  p.say('yes');
  assert.strictEqual(p.getState().data.records.length, 1);
  assert.strictEqual(p.getState().data.records[0].values.ward, 12);
  p.uninstall('civic-grievance');
  assert.ok(!p.getState().data.installed.includes('civic-grievance'));
});

test('platform: a bill gets a number and a WhatsApp link with its total', () => {
  const { p } = phone();
  p.setProfile({ business: 'Anbu Stores' });
  p.say('Sold 5 kg sugar and 2 packets tea, 380 rupees, GPay');
  const done = p.say('yes');
  const share = done?.effects.find((e) => e.type === 'share');
  assert.ok(share && share.type === 'share');
  assert.match(decodeURIComponent(share.url), /Anbu Stores[\s\S]*Bill #1[\s\S]*₹380 \(upi\)/);
  assert.strictEqual(p.getState().data.bills[0].no, 1);
});

test('platform: the wage skill is handed to Kural Saatchi, which seals it there', () => {
  const { p } = phone();
  p.say('full day, 200 advance');
  const done = p.say('yes');
  const handoff = done?.effects.find((e) => e.type === 'handoff');
  assert.ok(handoff && handoff.type === 'handoff');
  assert.strictEqual(handoff.url, kuralHandoffUrl('full day, 200 advance'));
  assert.strictEqual(p.getState().data.khata.length, 0, 'the wage record is not a khata line');
});

test('platform: an open form is filled only after yes', () => {
  const { p } = phone();
  const fields = [
    { ref: 'n', label: 'Name', kind: 'text', required: true },
    { ref: 'm', label: 'Mobile', kind: 'tel', required: true },
  ];
  const rb = p.say('name Kannan, mobile 98412 34567', { pageFields: fields });
  assert.strictEqual(rb?.result.skill?.id, 'any-form');
  assert.deepStrictEqual(rb?.effects, []);
  const done = p.say('seri');
  const fill = done?.effects.find((e) => e.type === 'fill');
  assert.ok(fill && fill.type === 'fill');
  assert.deepStrictEqual(fill.values, { f0: 'Kannan', f1: '9841234567' });
  assert.match(done?.say ?? '', /press Submit yourself/);
  assert.strictEqual(p.getState().data.records.length, 0, 'no copy of the form is kept');
});

test('platform: instructions change the read-back immediately', () => {
  const { p, spoken } = phone();
  p.setProfile({ readbackLang: 'ta', codeMix: true, honorific: 'friendly', name: 'Anbu' });
  p.say('Selvi kadan 300 rupees');
  assert.match(spoken.at(-1) ?? '', /^Anbu, Selvi ₹300 credit-la vaanginaar\. Save pannava\?$/);
});

test('actions: commit refuses anything that was not a confirmed read-back', () => {
  const { p } = phone();
  const t = p.say('Murugan took rice');
  assert.throws(() => commit(emptyFlowData(), t!.result, 'x'), /confirmed/);
});

test('store: a damaged saved copy does not lock the shop out', () => {
  const kv = memoryKV();
  kv.setItem('flow.v1', '{not json');
  assert.deepStrictEqual(loadFlow(kv).khata, []);
  saveFlow(kv, { ...emptyFlowData(), installed: ['khata'] });
  assert.deepStrictEqual(loadFlow(kv).installed, ['khata']);
});

test('platform: a GST bill is saved as a numbered invoice with the split that was read back', () => {
  const { p } = phone();
  p.setProfile({ business: 'Anbu Hardware' });
  const heard = p.say('GST bill for Selvi, 10 bags cement, 11,800 rupees, 18 percent');
  assert.match(heard?.say ?? '', /total ₹11,800/);
  const done = p.say('yes');
  const bill = p.getState().data.bills[0];
  assert.strictEqual(bill.amount, 11800);
  assert.deepStrictEqual(bill.invoice, { no: '2026-27/0001', rate: 18, basis: 'inclusive', supply: 'intra', taxable: 10000, tax: 1800, cgst: 900, sgst: 900 });
  const share = done?.effects.find((e) => e.type === 'share');
  assert.ok(share && share.type === 'share');
  const text = decodeURIComponent(share.url);
  assert.match(text, /not a tax invoice/, 'without a GSTIN it does not pretend to be a tax invoice');
  assert.match(text, /CGST 9%: ₹900[\s\S]*SGST 9%: ₹900[\s\S]*Total: ₹11,800/);

  p.setProfile({ gstin: '27AAPFU0939F1ZV' });
  p.say('Invoice 50 kg rice 2000 rupees plus GST 5% Kannan, GPay'); p.say('yes');
  const second = p.getState().data.bills[1];
  assert.strictEqual(second.invoice?.no, '2026-27/0002');
  assert.strictEqual(second.invoice?.gstin, '27AAPFU0939F1ZV');
  assert.strictEqual(second.amount, 2100);
  p.setProfile({ gstin: '27AAPFU0939F1ZX' });
  p.say('GST bill 18 percent 590 rupees soap'); p.say('yes');
  assert.strictEqual(p.getState().data.bills[2].invoice?.gstin, undefined, 'a GSTIN failing its check is never printed');
  const csv = exportCsv(p.getState().data);
  assert.ok(csv.type === 'download');
  assert.match(csv.text, /gst invoice/);
  assert.match(csv.text, /invoice 2026-27\/0001/);
});

test('csv export covers khata, bills and other records', () => {
  const { p } = phone();
  p.loadDemo();
  p.say('Sold rice 100 rupees cash'); p.say('yes');
  const csv = exportCsv(p.getState().data);
  assert.ok(csv.type === 'download');
  assert.match(csv.text, /^type,date,customer/);
  assert.match(csv.text, /khata/);
  assert.match(csv.text, /bill #1/);
});

test('studio: a skill written on the phone is installed only when its examples pass, then routes like any other', async () => {
  const { STUDIO_TEMPLATE } = await import('@kural/skills');
  const { p, kv } = phone();
  assert.strictEqual(p.addCustom(STUDIO_TEMPLATE.replace('amount: 450}', 'amount: 1}')).ok, false);
  assert.deepStrictEqual(p.getState().data.custom, []);
  assert.deepStrictEqual(p.addCustom(STUDIO_TEMPLATE), { ok: true });
  const t = p.say('Lakshmi blouse stitching, 450 rupees, ready Saturday');
  assert.strictEqual(t?.result.skill?.id, 'tailor-order');
  p.say('yes');
  assert.strictEqual(p.getState().data.records[0].values.amount, 450);
  assert.strictEqual(loadFlow(kv).custom.length, 1, 'kept on the phone');
  p.addCustom(STUDIO_TEMPLATE.replace('version: 0.1.0', 'version: 0.2.0'));
  assert.strictEqual(p.getState().data.custom.length, 1, 'a new version replaces the old');
  p.removeCustom('tailor-order');
  assert.deepStrictEqual(p.getState().data.custom, []);
  assert.ok(!p.getState().data.installed.includes('tailor-order'));
});

test('studio: a damaged stored skill is skipped and the built-ins keep working', () => {
  const kv = memoryKV();
  saveFlow(kv, { ...emptyFlowData(), custom: ['not a skill'] });
  const p = createPlatform({ kv, now: () => NOW });
  p.setProfile({ readbackLang: 'en' });
  assert.strictEqual(p.say('Selvi kadan 300 rupees')?.result.skill?.id, 'khata');
});
