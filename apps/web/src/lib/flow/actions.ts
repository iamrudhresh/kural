// What happens after "yes": the connectors run. Pure, so the same code is tested
// and shipped. Effects that touch the outside world (open WhatsApp, fill a form,
// hand over to Kural Saatchi) are returned for the UI to perform, never performed here.

import { balanceOf, billText, calendarUrl, customers, gmailUrl, invoiceNumber, payLine, reminderText, rupees, toCsv, upiUrl, validGstin, validVpa } from '@kural/skills';
import type { Balance, Bill, BillInvoice, KhataEntry, SheetRow, Profile, RunResult, Value } from '@kural/skills';
import type { FlowData, FlowRecord } from './store.ts';

export type Effect =
  /** A link the user opens: WhatsApp, Gmail, Google Calendar. `app` picks the logo. */
  | { type: 'share'; url: string; label: string; app?: string }
  /** A UPI payment request, shown as a QR for the customer to scan. */
  | { type: 'qr'; text: string; label: string; app: 'upi' }
  /** One row for the user's own Google Sheet, or a team webhook; the UI posts it. */
  | { type: 'post'; url: string; row: SheetRow; app: 'google-sheets' | 'webhook'; name?: string }
  | { type: 'fill'; values: Record<string, Value> }
  | { type: 'handoff'; url: string }
  | { type: 'download'; filename: string; text: string };

export interface Committed {
  data: FlowData;
  /** Spoken and shown after saving. */
  message: string;
  effects: Effect[];
}

const id = (now: number) => `${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** Names the extractor should spell consistently: the profile's list plus every customer in the book. */
export function knownNames(data: FlowData): string[] {
  return [...new Set([...data.profile.names, ...customers(data.khata)])];
}

export function whatsapp(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** The shop's UPI ID, if UPI is connected with a valid one. */
function upiOf(data: FlowData): string | null {
  const vpa = data.connections.upi?.vpa ?? '';
  return validVpa(vpa) ? vpa : null;
}

function upiQr(data: FlowData, amount: number, note: string): Effect | null {
  const vpa = upiOf(data);
  if (!vpa || amount <= 0) return null;
  return { type: 'qr', app: 'upi', label: `Scan to pay ${rupees(amount)}`, text: upiUrl({ vpa, name: data.profile.business || data.profile.name || 'Shop', amount, note }) };
}

/** A reminder, with the UPI ID written in when UPI is connected. */
function reminderFor(data: FlowData, b: Balance): string {
  const vpa = upiOf(data);
  return reminderText(b, data.profile.business) + (vpa ? `\n${payLine(vpa, b.due)}` : '');
}

const SAVED: Record<string, string> = {
  en: 'Saved.',
  ta: 'சேமித்துவிட்டேன்.',
  hi: 'सेव कर दिया।',
};

/** The sentence a wage entry is handed to Kural Saatchi with. */
export function kuralHandoffUrl(heard: string): string {
  return `/?say=${encodeURIComponent(heard)}&from=flow`;
}

export function commit(data: FlowData, result: RunResult, heard: string, now = Date.now()): Committed {
  if (result.status !== 'ready' || !result.skill) throw new Error('Only a read-back that was confirmed can be committed');
  const skill = result.skill;
  const v = result.values;
  const lang = data.profile.readbackLang;
  const effects: Effect[] = [];
  let next: FlowData = { ...data };
  let message = SAVED[lang] ?? SAVED.en;
  let summary = result.say;

  if (skill.engine === 'kural') {
    // The wage record is Kural Saatchi's: it reads back, signs and seals it there.
    effects.push({ type: 'handoff', url: kuralHandoffUrl(heard) });
    message = lang === 'ta' ? 'குரல் சாட்சியில் முத்திரையிட அனுப்புகிறேன்.' : lang === 'hi' ? 'कुरल साक्षी में सील करने भेज रहा हूँ।' : 'Sending it to Kural Saatchi to seal.';
    summary = `Wage entry handed to Kural Saatchi: ${heard}`;
  } else if (result.connectors.includes('ledger')) {
    const e: KhataEntry = {
      id: id(now), at: now,
      customer: String(v.customer),
      kind: v.kind === 'payment' ? 'payment' : 'credit',
      amount: Number(v.amount),
      heard,
    };
    if (v.items !== undefined) e.items = String(v.items);
    if (v.due !== undefined) e.due = String(v.due);
    next = { ...next, khata: [...next.khata, e] };
    const b = balanceOf(next.khata, e.customer);
    if (b) {
      message += lang === 'ta' ? ` ${b.customer} பாக்கி ${rupees(b.due)}.` : lang === 'hi' ? ` ${b.customer} का बाकी ${rupees(b.due)}।` : ` ${b.customer} now owes ${rupees(b.due)}.`;
      if (b.due > 0 && result.connectors.includes('whatsapp-share')) {
        effects.push({ type: 'share', app: 'whatsapp-share', url: whatsapp(reminderFor(data, b)), label: 'Send reminder on WhatsApp' });
      }
      if (b.due > 0 && result.connectors.includes('upi')) {
        const qr = upiQr(data, b.due, `Khata ${b.customer}`);
        if (qr) effects.push(qr);
      }
    }
    summary = `${e.customer}: ${e.kind === 'credit' ? '+' : '-'}${rupees(e.amount)}`;
  } else if (result.connectors.includes('bill')) {
    // A GST bill saves the total and the split exactly as they were read back:
    // the computed values came from the same rule (gst.ts) before the yes.
    const gst = v.rate !== undefined && typeof v.total === 'number' && typeof v.taxable === 'number';
    const bill: Bill = {
      no: next.bills.length + 1, at: now,
      items: String(v.items ?? ''),
      amount: gst ? Number(v.total) : Number(v.amount),
      mode: String(v.mode ?? 'cash'),
      heard,
    };
    if (v.customer !== undefined) bill.customer = String(v.customer);
    if (gst) {
      const invoice: BillInvoice = {
        no: invoiceNumber(next.bills, now),
        rate: Number(v.rate),
        basis: v.basis === 'exclusive' ? 'exclusive' : 'inclusive',
        supply: v.supply === 'inter' ? 'inter' : 'intra',
        taxable: Number(v.taxable),
        tax: Number(v.tax),
      };
      for (const k of ['cgst', 'sgst', 'igst'] as const) if (typeof v[k] === 'number') invoice[k] = v[k] as number;
      const gstin = (data.profile.gstin ?? '').trim().toUpperCase();
      if (validGstin(gstin)) invoice.gstin = gstin;
      bill.invoice = invoice;
    }
    next = { ...next, bills: [...next.bills, bill] };
    message += bill.invoice ? ` Invoice ${bill.invoice.no}.` : ` Bill #${bill.no}.`;
    const vpa = upiOf(data);
    const text = billText(bill, data.profile.business) + (vpa && bill.mode !== 'credit' && result.connectors.includes('upi') ? `\n${payLine(vpa, bill.amount)}` : '');
    const what = bill.invoice ? `Invoice ${bill.invoice.no}` : `Bill #${bill.no}`;
    if (result.connectors.includes('whatsapp-share')) {
      effects.push({ type: 'share', app: 'whatsapp-share', url: whatsapp(text), label: bill.invoice ? 'Send invoice on WhatsApp' : 'Send bill on WhatsApp' });
    }
    // A credit sale is paid later, into the khata; a QR now would ask for money not due.
    if (result.connectors.includes('upi') && bill.mode !== 'credit') {
      const qr = upiQr(data, bill.amount, what);
      if (qr) effects.push(qr);
    }
    if (result.connectors.includes('gmail')) {
      const shop = data.profile.business || 'your shop';
      effects.push({ type: 'share', app: 'gmail', url: gmailUrl({ subject: `${what} from ${shop}`, body: text }), label: 'Email it with Gmail' });
    }
    summary = bill.invoice
      ? `Invoice ${bill.invoice.no}: ${rupees(bill.amount)} incl. GST ${rupees(bill.invoice.tax)}`
      : `Bill #${bill.no}: ${rupees(bill.amount)} ${bill.mode}`;
  } else if (skill.engine === 'page') {
    // The form belongs to the page it is on. Flow fills it and keeps no copy of what was typed.
    message = result.sayLang === 'ta' ? 'நிரப்பிவிட்டேன். சரிபார்த்து நீங்களே Submit அழுத்துங்கள்.' : result.sayLang === 'hi' ? 'भर दिया। जाँचकर Submit खुद दबाइए।' : 'Filled. Check it, then press Submit yourself.';
    summary = `Filled a form (${Object.keys(v).length} boxes), kept no copy`;
  } else {
    const r: FlowRecord = { id: id(now), at: now, skill: skill.id, values: v, heard, readback: result.say };
    next = { ...next, records: [...next.records, r] };
  }

  if (result.connectors.includes('fill-form')) effects.push({ type: 'fill', values: v });
  // A due date or a ready date goes on the calendar in one tap.
  const date = Object.values(v).find((x): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x));
  if (date && result.connectors.includes('google-calendar')) {
    effects.push({ type: 'share', app: 'google-calendar', url: calendarUrl({ title: v.customer === undefined ? skill.name : `${String(v.customer)} · ${skill.name}`, date, details: `${summary}\nSaid: ${heard}` }), label: 'Add to Google Calendar' });
  }
  // One row describes the entry for every place that takes rows: the user's sheet
  // and any webhook the team admin added for this skill.
  const row: SheetRow = {
    date: new Date(now).toISOString(), skill: skill.name,
    customer: v.customer === undefined ? '' : String(v.customer),
    amount: typeof v.total === 'number' ? v.total : typeof v.amount === 'number' ? v.amount : '',
    details: summary, heard,
  };
  const sheet = data.connections['google-sheets']?.url;
  if (sheet && result.connectors.includes('google-sheets') && skill.engine === 'fields') {
    effects.push({ type: 'post', app: 'google-sheets', url: sheet, row });
  }
  for (const w of data.webhooks) {
    if (w.skills.includes(skill.id)) effects.push({ type: 'post', app: 'webhook', url: w.url, row, name: w.name });
  }
  next = { ...next, activity: [{ at: now, skill: skill.id, summary }, ...next.activity].slice(0, 50) };
  return { data: next, message, effects };
}

/** Answers a question skill ("how much does Murugan owe?") from the book. Writes nothing. */
export function answerQuery(data: FlowData, result: RunResult): { say: string; balance: Balance | null; effects: Effect[] } {
  const lang = data.profile.readbackLang;
  const who = result.values.customer !== undefined ? String(result.values.customer) : '';
  const b = who ? balanceOf(data.khata, who) : null;
  if (!who) {
    const total = data.khata.length ? customers(data.khata).length : 0;
    return { say: lang === 'ta' ? `கணக்கில் ${total} பேர்.` : lang === 'hi' ? `खाते में ${total} लोग हैं।` : `${total} customers in the khata.`, balance: null, effects: [] };
  }
  if (!b) {
    return {
      say: lang === 'ta' ? `${who} பெயரில் கணக்கு இல்லை.` : lang === 'hi' ? `${who} के नाम पर कोई खाता नहीं।` : `No khata for ${who} yet.`,
      balance: null, effects: [],
    };
  }
  const due = rupees(Math.abs(b.due));
  const say = b.due > 0
    ? (lang === 'ta' ? `${b.customer} பாக்கி ${due}.` : lang === 'hi' ? `${b.customer} का बाकी ${due} है।` : `${b.customer} owes ${due}.`)
    : b.due < 0
      ? (lang === 'ta' ? `${b.customer}-க்கு நீங்கள் ${due} தர வேண்டும்.` : lang === 'hi' ? `${b.customer} को आपको ${due} देने हैं।` : `You owe ${b.customer} ${due}.`)
      : (lang === 'ta' ? `${b.customer} கணக்கு சரியாக உள்ளது.` : lang === 'hi' ? `${b.customer} का हिसाब बराबर है।` : `${b.customer} is all settled.`);
  const effects: Effect[] = [];
  if (b.due > 0 && data.connections['whatsapp-share']) {
    effects.push({ type: 'share', app: 'whatsapp-share', url: whatsapp(reminderFor(data, b)), label: 'Send reminder on WhatsApp' });
  }
  const qr = b.due > 0 && data.connections.upi ? upiQr(data, b.due, `Khata ${b.customer}`) : null;
  if (qr) effects.push(qr);
  return { say, balance: b, effects };
}

export function exportCsv(data: FlowData): Effect {
  const rows = [
    ...data.khata.map((e) => ({ type: 'khata', date: new Date(e.at).toISOString(), customer: e.customer, kind: e.kind, amount: e.amount, items: e.items, due: e.due, heard: e.heard })),
    ...data.bills.map((b) => ({
      type: b.invoice ? 'gst invoice' : 'bill', date: new Date(b.at).toISOString(), customer: b.customer,
      kind: b.invoice ? `invoice ${b.invoice.no}` : `bill #${b.no}`, amount: b.amount, items: b.items, due: b.mode, heard: b.heard,
      gst_rate: b.invoice?.rate, taxable: b.invoice?.taxable, cgst: b.invoice?.cgst, sgst: b.invoice?.sgst, igst: b.invoice?.igst,
    })),
    ...data.records.map((r) => ({ type: r.skill, date: new Date(r.at).toISOString(), customer: '', kind: '', amount: '', items: JSON.stringify(r.values), due: '', heard: r.heard })),
  ];
  return { type: 'download', filename: 'flow-records.csv', text: toCsv(rows as Record<string, string | number | undefined>[]) };
}

/** A small, believable book for the demo: three customers, a week of entries. */
export function demoKhata(now = Date.now()): KhataEntry[] {
  const day = 86_400_000;
  const e = (d: number, customer: string, kind: KhataEntry['kind'], amount: number, items: string, heard: string): KhataEntry =>
    ({ id: `demo-${d}-${customer}`, at: now - d * day, customer, kind, amount, items, heard });
  return [
    e(6, 'Murugan', 'credit', 620, 'rice 5 kg, oil', 'Murugan took rice 5 kg and oil, 620 rupees'),
    e(5, 'Selvi', 'credit', 1150, 'monthly provisions', 'Selvi kadan 1150 rupees, monthly provisions'),
    e(4, 'Murugan', 'payment', 300, '', 'Murugan 300 rupees kuduthaan'),
    e(3, 'Lakshmi', 'credit', 480, 'sugar, dal, tea', 'Lakshmi akka udhaar 480 rupees, sugar dal tea'),
    e(2, 'Selvi', 'payment', 500, '', 'Selvi 500 rupees koduthaanga'),
    e(1, 'Murugan', 'credit', 210, 'milk, bread', 'Murugan took milk and bread 210 rupees'),
  ];
}

export type { Profile, FlowRecord };
