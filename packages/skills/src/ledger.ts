// Khata arithmetic. Pure: storage lives in the app (src/lib/flow/store.ts).
//
// Entries are appended, never edited, for the same reason as Kural Saatchi's
// wage record: a correction is a new line that both sides can see.

import { soundKey } from '@kural/core';
import { rupees } from './readback.ts';

export interface KhataEntry {
  id: string;
  at: number;
  customer: string;
  /** 'credit' = took goods on credit (owes more); 'payment' = paid back (owes less). */
  kind: 'credit' | 'payment';
  amount: number;
  items?: string;
  due?: string;
  /** The words that were read back and confirmed. */
  heard: string;
}

/** Same customer said two ways: "Murugan", "Murukan", "murugan". */
export function sameCustomer(a: string, b: string): boolean {
  if (a.trim().toLowerCase() === b.trim().toLowerCase()) return true;
  const ka = soundKey(a);
  return ka.length > 2 && ka === soundKey(b);
}

export interface Balance {
  customer: string;
  credit: number;
  paid: number;
  due: number;
  last: number;
  nextDue?: string;
}

export function balances(entries: KhataEntry[]): Balance[] {
  const out: Balance[] = [];
  for (const e of [...entries].sort((x, y) => x.at - y.at)) {
    let b = out.find((x) => sameCustomer(x.customer, e.customer));
    if (!b) {
      b = { customer: e.customer, credit: 0, paid: 0, due: 0, last: e.at };
      out.push(b);
    }
    if (e.kind === 'credit') b.credit += e.amount;
    else b.paid += e.amount;
    b.due = Math.round((b.credit - b.paid) * 100) / 100;
    b.last = e.at;
    if (e.due) b.nextDue = e.due;
  }
  return out.sort((x, y) => y.due - x.due);
}

export function balanceOf(entries: KhataEntry[], customer: string): Balance | null {
  return balances(entries).find((b) => sameCustomer(b.customer, customer)) ?? null;
}

export function customers(entries: KhataEntry[]): string[] {
  return balances(entries).map((b) => b.customer);
}

export interface BillLine { item: string; amount?: number }

/** The GST part of a bill, worked out by rule (gst.ts) and read back before it was saved. */
export interface BillInvoice {
  /** Consecutive within the financial year: "2026-27/0001". */
  no: string;
  rate: number;
  basis: 'inclusive' | 'exclusive';
  supply: 'intra' | 'inter';
  taxable: number;
  tax: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  /** The shop's GSTIN at the time, only if it passed its check character. */
  gstin?: string;
}

export interface Bill {
  no: number;
  at: number;
  customer?: string;
  items: string;
  /** What the customer pays; for a GST bill, the total including tax. */
  amount: number;
  mode: string;
  heard: string;
  invoice?: BillInvoice;
}

function invoiceText(bill: Bill, inv: BillInvoice, shop: string): string {
  const half = inv.rate / 2;
  const lines = [
    shop,
    inv.gstin ? `GSTIN: ${inv.gstin}` : '',
    inv.gstin ? `Tax invoice ${inv.no}` : `Bill ${inv.no} (GST worked out; no GSTIN set, so not a tax invoice)`,
    `Date: ${new Date(bill.at).toLocaleDateString('en-IN')}`,
    bill.customer ? `To: ${bill.customer}` : '',
    bill.items,
    `Taxable value: ${rupees(inv.taxable)}`,
    inv.igst !== undefined ? `IGST ${inv.rate}%: ${rupees(inv.igst)}` : '',
    inv.cgst !== undefined ? `CGST ${half}%: ${rupees(inv.cgst)}` : '',
    inv.sgst !== undefined ? `SGST ${half}%: ${rupees(inv.sgst)}` : '',
    `Total: ${rupees(bill.amount)} (${bill.mode})`,
    'Thank you!',
  ];
  return lines.filter(Boolean).join('\n');
}

/** WhatsApp text for a bill or a gentle reminder; the user presses send themselves. */
export function billText(bill: Bill, shop: string): string {
  if (bill.invoice) return invoiceText(bill, bill.invoice, shop);
  const head = shop ? `${shop}\n` : '';
  const who = bill.customer ? `To: ${bill.customer}\n` : '';
  return `${head}Bill #${bill.no}\n${who}${bill.items}\nTotal: ₹${bill.amount} (${bill.mode})\nThank you!`;
}

export function reminderText(b: Balance, shop: string): string {
  const from = shop ? ` - ${shop}` : '';
  return `Vanakkam ${b.customer}, a gentle reminder: ₹${b.due} is pending in the khata${from}. Thank you!`;
}

export function toCsv(rows: Record<string, string | number | undefined>[]): string {
  if (!rows.length) return '';
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const cell = (v: string | number | undefined) => {
    const s = v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n');
}
