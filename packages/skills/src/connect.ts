// What the app connectors send, as pure functions: a UPI payment link, a Google
// Calendar event, a Gmail draft, a Tally import file and a Google Sheets row.
// None of them sends anything. The app opens the link or posts the row only after
// the read-back and yes, and only for connectors the user has connected.

import { rupees } from './readback.ts';
import type { Bill } from './ledger.ts';

/** A UPI ID (VPA): name@bank. */
export function validVpa(raw: string): boolean {
  return /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/.test(String(raw || '').trim());
}

/**
 * The standard UPI deep link (NPCI linking specification). As a QR code, any UPI
 * app (Google Pay, PhonePe, Paytm, BHIM) opens it with the payee and amount filled.
 * It requests a payment; it cannot move money.
 */
export function upiUrl(p: { vpa: string; name: string; amount: number; note?: string }): string {
  const q = [
    `pa=${encodeURIComponent(p.vpa.trim())}`,
    `pn=${encodeURIComponent(p.name.trim() || 'Shop')}`,
    `am=${p.amount.toFixed(2)}`,
    'cu=INR',
  ];
  if (p.note) q.push(`tn=${encodeURIComponent(p.note.slice(0, 50))}`);
  return `upi://pay?${q.join('&')}`;
}

const compact = (iso: string) => iso.replace(/-/g, '');

/** A Google Calendar "add event" link for an all-day date (YYYY-MM-DD). */
export function calendarUrl(p: { title: string; date: string; details?: string }): string {
  const [y, m, d] = p.date.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  const q = new URLSearchParams({ action: 'TEMPLATE', text: p.title, dates: `${compact(p.date)}/${compact(next)}` });
  if (p.details) q.set('details', p.details);
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

/** A Gmail compose window with the subject and body written; the user presses send. */
export function gmailUrl(p: { to?: string; subject: string; body: string }): string {
  const q = new URLSearchParams({ view: 'cm', fs: '1', su: p.subject, body: p.body });
  if (p.to) q.set('to', p.to);
  return `https://mail.google.com/mail/?${q.toString()}`;
}

/** Only a deployed Apps Script web app is accepted as a Google Sheets destination. */
export function validSheetUrl(raw: string): boolean {
  return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}\/exec$/.test(String(raw || '').trim());
}

/** The Apps Script the user pastes into their own sheet. It appends one row per POST. */
export const SHEETS_SCRIPT = `function doPost(e) {
  var r = JSON.parse(e.postData.contents);
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  if (sheet.getLastRow() === 0) sheet.appendRow(['Date', 'Skill', 'Customer', 'Amount', 'Details', 'Heard']);
  sheet.appendRow([r.date, r.skill, r.customer, r.amount, r.details, r.heard]);
  return ContentService.createTextOutput('ok');
}`;

export interface SheetRow { date: string; skill: string; customer: string; amount: number | ''; details: string; heard: string }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const amt = (n: number) => n.toFixed(2);
const tallyDate = (at: number) => {
  const d = new Date(at);
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Sales vouchers in Tally's XML import format (Gateway of Tally > Import > Vouchers).
 * Debits are negative with ISDEEMEDPOSITIVE Yes, as Tally expects. Ledger names are
 * the common defaults; they must exist in the company, or be renamed, before import.
 */
export function tallyXml(bills: Bill[], ledgers = { cash: 'Cash', sales: 'Sales', cgst: 'Output CGST', sgst: 'Output SGST', igst: 'Output IGST' }): string {
  const entry = (ledger: string, amount: number, debit: boolean) => [
    '      <ALLLEDGERENTRIES.LIST>',
    `        <LEDGERNAME>${esc(ledger)}</LEDGERNAME>`,
    `        <ISDEEMEDPOSITIVE>${debit ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE>`,
    `        <AMOUNT>${debit ? '-' : ''}${amt(amount)}</AMOUNT>`,
    '      </ALLLEDGERENTRIES.LIST>',
  ].join('\n');
  const vouchers = bills.map((b) => {
    const party = b.mode === 'credit' && b.customer ? b.customer : ledgers.cash;
    const inv = b.invoice;
    const lines = [entry(party, b.amount, true), entry(ledgers.sales, inv ? inv.taxable : b.amount, false)];
    if (inv?.cgst) lines.push(entry(ledgers.cgst, inv.cgst, false));
    if (inv?.sgst) lines.push(entry(ledgers.sgst, inv.sgst, false));
    if (inv?.igst) lines.push(entry(ledgers.igst, inv.igst, false));
    return [
      '  <TALLYMESSAGE xmlns:UDF="TallyUDF">',
      '    <VOUCHER VCHTYPE="Sales" ACTION="Create">',
      `      <DATE>${tallyDate(b.at)}</DATE>`,
      '      <VOUCHERTYPENAME>Sales</VOUCHERTYPENAME>',
      `      <VOUCHERNUMBER>${esc(inv?.no ?? String(b.no))}</VOUCHERNUMBER>`,
      `      <PARTYLEDGERNAME>${esc(party)}</PARTYLEDGERNAME>`,
      `      <NARRATION>${esc(`${b.items} (${b.mode}). Said: ${b.heard}`)}</NARRATION>`,
      ...lines,
      '    </VOUCHER>',
      '  </TALLYMESSAGE>',
    ].join('\n');
  });
  return [
    '<ENVELOPE>',
    '<HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>',
    '<BODY><IMPORTDATA>',
    '<REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME></REQUESTDESC>',
    '<REQUESTDATA>',
    ...vouchers,
    '</REQUESTDATA>',
    '</IMPORTDATA></BODY>',
    '</ENVELOPE>',
    '',
  ].join('\n');
}

/** The WhatsApp/Gmail text for "please pay", with the UPI ID written out. */
export function payLine(vpa: string, amount: number): string {
  return `Pay ${rupees(amount)} by UPI to ${vpa.trim()}`;
}
