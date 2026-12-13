// The connectors and channels the platform knows. "built" means it works in this
// build; "coming" is shown in the store as roadmap and is never callable.

import type { ChannelMeta, ConnectorMeta } from './types.ts';

export const CONNECTORS: ConnectorMeta[] = [
  // ---------- Built into Flow: always on, keep everything on this phone ----------
  {
    id: 'ledger', kind: 'built-in', by: 'Kural Saatchi',
    name: 'Khata book',
    description: 'Keeps credit and payments per customer on this phone, and answers "how much does he owe?".',
    permissions: ['Saves entries on this device only'],
    status: 'built',
  },
  {
    id: 'bill', kind: 'built-in', by: 'Kural Saatchi',
    name: 'Bills and GST invoices',
    description: 'Turns a sale into a numbered bill, or a GST invoice numbered by financial year.',
    permissions: ['Saves bills on this device only'],
    status: 'built',
  },
  {
    id: 'fill-form', kind: 'built-in', by: 'Kural Saatchi',
    name: 'Form filler',
    description: 'Types the confirmed values into the boxes of the form that is open. Never presses Submit.',
    permissions: ['Fills fields on the page you are on, only after you say yes'],
    status: 'built',
  },
  {
    id: 'seal', kind: 'built-in', by: 'Kural Saatchi',
    name: 'Evidence seal',
    description: "Kural Saatchi's seal: signed on your phone with a key nobody can copy, chained, and time-stamped.",
    permissions: ['Creates a signing key on this phone that cannot be exported'],
    status: 'built',
  },
  // ---------- Apps the shop already uses: connected on the Connectors page ----------
  {
    id: 'whatsapp-share', kind: 'app', by: 'Meta', defaultOn: true,
    name: 'WhatsApp',
    description: 'Opens WhatsApp with the bill, invoice or payment reminder written out. You pick the chat and press send.',
    permissions: ['Opens WhatsApp with text you have heard read back', 'Never sends anything by itself'],
    status: 'built',
  },
  {
    id: 'upi', kind: 'app', by: 'NPCI', setup: 'upi',
    name: 'UPI',
    description: 'Shows a scan-to-pay QR for the bill or the amount due, and adds your UPI ID to reminders. Works with Google Pay, PhonePe, Paytm and BHIM.',
    permissions: ['Shows a payment request for an amount you confirmed', 'Cannot move money; the customer approves in their own app'],
    status: 'built',
  },
  {
    id: 'google-sheets', kind: 'app', by: 'Google', setup: 'sheet',
    name: 'Google Sheets',
    description: 'Adds every confirmed entry as a new row in a sheet you own, through a small script in that sheet.',
    permissions: ['Sends each confirmed entry to the one sheet you connect', 'Reads nothing from your Google account'],
    status: 'built',
  },
  {
    id: 'google-calendar', kind: 'app', by: 'Google',
    name: 'Google Calendar',
    description: 'Puts a due date or ready date on your calendar, with the amount and the customer, in one tap.',
    permissions: ['Opens Google Calendar with the event filled in; you press Save'],
    status: 'built',
  },
  {
    id: 'gmail', kind: 'app', by: 'Google',
    name: 'Gmail',
    description: 'Opens a Gmail draft with the bill or invoice written out, for customers who want it by email.',
    permissions: ['Opens a draft in Gmail; you choose who it goes to and press send'],
    status: 'built',
  },
  {
    id: 'tally', kind: 'app', by: 'Tally Solutions',
    name: 'Tally',
    description: 'Exports bills and GST invoices as sales vouchers that TallyPrime imports, with CGST, SGST and IGST on their own ledgers.',
    permissions: ['Downloads an XML file to this device for you to import'],
    status: 'built',
  },
  {
    id: 'csv-export', kind: 'app', by: 'Kural Saatchi', defaultOn: true,
    name: 'Excel and CSV',
    description: 'Downloads every record as a CSV file that opens in Excel, Google Sheets or any accounting tool.',
    permissions: ['Downloads a file to this device'],
    status: 'built',
  },
];

export const CHANNELS: ChannelMeta[] = [
  {
    id: 'web',
    name: 'This app',
    description: 'Speak with Wispr Flow (or the mic) into the Flow box on any phone or laptop.',
    status: 'built',
  },
  {
    id: 'side-panel',
    name: 'Chrome side panel',
    description: 'A panel beside any website: it reads the form on the page and fills it after your yes.',
    status: 'built',
  },
  {
    id: 'android',
    name: 'Android, beside the Flow bubble',
    description: "Wispr Flow's floating button already types into any app; skills would add the structure.",
    status: 'coming',
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp voice note',
    description: 'Send a voice note to a number; get the read-back as a reply, answer yes.',
    status: 'coming',
  },
  {
    id: 'phone-call',
    name: 'Phone call',
    description: 'For keypad phones: call, speak, hear the read-back, press 1 for yes.',
    status: 'coming',
  },
];

export function connector(id: string): ConnectorMeta | undefined {
  return CONNECTORS.find((c) => c.id === id);
}
