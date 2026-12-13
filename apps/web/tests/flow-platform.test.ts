import assert from 'node:assert';
import test from 'node:test';
import { createPlatform } from '../src/lib/flow/platform.ts';
import { commit, exportCsv, kuralHandoffUrl } from '../src/lib/flow/actions.ts';
import { loadFlow, memoryKV, saveFlow, emptyFlowData } from '../src/lib/flow/store.ts';

// The shop skills are optional add-ons now (only the wage witness is on for a new phone).
// These tests cover them, so each test phone has them switched on.
const SHOP = ['khata', 'sale-bill', 'gst-invoice', 'wage-witness', 'any-form'];
function shopKV() {
  const kv = memoryKV();
  kv.setItem('flow.v1', JSON.stringify({ installed: SHOP }));
  return kv;
}

const NOW = new Date(2026, 11, 13, 10).getTime();

function phone() {
  const kv = shopKV();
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
  const kv = shopKV();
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

test('connectors: UPI, Gmail, Calendar and Sheets act only once connected, and WhatsApp can be turned off', () => {
  const { p } = phone();
  p.setProfile({ business: 'Anbu Stores' });
  assert.deepStrictEqual(Object.keys(p.getState().data.connections).sort(), ['csv-export', 'whatsapp-share']);
  assert.deepStrictEqual(p.connect('upi', { vpa: 'not a upi id' }).ok, false);
  assert.deepStrictEqual(p.connect('google-sheets', { url: 'https://evil.example/exec' }).ok, false);
  assert.ok(!p.getState().data.connections.upi, 'a refused setup leaves nothing half connected');

  assert.ok(p.connect('upi', { vpa: 'anbustores@okaxis' }).ok);
  assert.ok(p.connect('gmail').ok);
  assert.ok(p.connect('google-calendar').ok);
  assert.ok(p.connect('google-sheets', { url: 'https://script.google.com/macros/s/AKfycbx1234567890abcdefghij/exec' }).ok);

  p.say('Sold 5 kg sugar and 2 packets tea, 380 rupees, GPay');
  const bill = p.say('yes');
  const kinds = bill?.effects.map((e) => ('app' in e && e.app) || e.type);
  assert.deepStrictEqual(kinds, ['whatsapp-share', 'upi', 'gmail', 'google-sheets']);
  const qr = bill?.effects.find((e) => e.type === 'qr');
  assert.ok(qr && qr.type === 'qr' && qr.text.startsWith('upi://pay?pa=anbustores%40okaxis&pn=Anbu%20Stores&am=380.00&cu=INR'));
  const wa = bill?.effects.find((e) => e.type === 'share' && e.app === 'whatsapp-share');
  assert.ok(wa && wa.type === 'share');
  assert.match(decodeURIComponent(wa.url), /Pay ₹380 by UPI to anbustores@okaxis/);
  const row = bill?.effects.find((e) => e.type === 'post');
  assert.ok(row && row.type === 'post' && row.row.amount === 380 && row.row.skill === 'Quick bill');

  p.say('Murugan took rice, 340 rupees, pays Friday');
  const khata = p.say('yes');
  const cal = khata?.effects.find((e) => e.type === 'share' && e.app === 'google-calendar');
  assert.ok(cal && cal.type === 'share');
  assert.match(cal.url, /dates=20261218%2F20261219/);
  assert.ok(khata?.effects.some((e) => e.type === 'qr' && e.label === 'Scan to pay ₹340'));

  p.disconnect('whatsapp-share');
  p.say('Murugan took oil, 60 rupees'); const quiet = p.say('yes');
  assert.ok(!quiet?.effects.some((e) => e.type === 'share' && e.app === 'whatsapp-share'), 'disconnected means not offered');
  p.say('Sold dal 120 rupees on credit to Kannan'); const credit = p.say('yes');
  assert.ok(!credit?.effects.some((e) => e.type === 'qr'), 'no QR for a credit sale');
});

test('connectors: an old phone without connections keeps WhatsApp and CSV', () => {
  const kv = shopKV();
  kv.setItem('flow.v1', JSON.stringify({ installed: ['khata'], khata: [] }));
  assert.deepStrictEqual(Object.keys(loadFlow(kv).connections).sort(), ['csv-export', 'whatsapp-share']);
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
  const kv = shopKV();
  saveFlow(kv, { ...emptyFlowData(), installed: SHOP, custom: ['not a skill'] });
  const p = createPlatform({ kv, now: () => NOW });
  p.setProfile({ readbackLang: 'en' });
  assert.strictEqual(p.say('Selvi kadan 300 rupees')?.result.skill?.id, 'khata');
});

test('hands-free: spoken() waits for the read-back to finish, then a spoken Tamil yes saves', async () => {
  let finishSpeaking: () => void = () => {};
  const p = createPlatform({
    kv: shopKV(),
    speak: () => new Promise<void>((r) => { finishSpeaking = r; }),
    now: () => Date.parse('2026-12-13T10:00:00+05:30'),
  });
  const turn = p.say('Murugan 2 kilo arisi, 340 rupees, Friday tharuvaan');
  assert.equal(turn?.phase, 'readback');

  let done = false;
  const waiting = p.spoken().then(() => { done = true; });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(done, false, 'must not listen while the phone is still talking');
  finishSpeaking();
  await waiting;
  assert.equal(done, true);

  const saved = p.say('ஆமாங்க');
  assert.equal(saved?.phase, 'saved');
  assert.equal(p.getState().data.activity.length, 1);
});

test('hands-free: a voice that fails to speak never blocks listening', async () => {
  const p = createPlatform({ kv: shopKV(), speak: () => Promise.reject(new Error('no Tamil voice')), now: () => NOW });
  p.say('Murugan 2 kilo arisi, 340 rupees, Friday tharuvaan');
  await p.spoken(); // resolves, does not throw
});

test('off-script: money with no task word asks which task, and the pick then reads back', () => {
  const p = createPlatform({ kv: shopKV(), now: () => NOW });
  const asked = p.say('Ravi 2 kilo dal 260 rupees');
  assert.equal(asked?.phase, 'choose');
  const ids = asked!.result.route.candidates.map((c) => c.meta.id);
  assert.ok(ids.includes('khata') && ids.includes('sale-bill'), ids.join());
  assert.ok(!ids.includes('wage-witness'), 'a wage is never offered for a shop sentence');
  assert.notEqual(ids[0], 'gst-invoice', 'everyday tasks come first');
  const picked = p.say('Ravi 2 kilo dal 260 rupees', { pinned: 'khata' });
  assert.equal(picked?.phase, 'readback');
  assert.equal(picked?.result.values.amount, 260);
  // Without money it still says plainly that nothing matched.
  assert.equal(p.say('what is the weather today')?.phase, 'none');
});
