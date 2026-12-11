// The connectors and channels the platform knows. "built" means it works in this
// build; "coming" is shown in the store as roadmap and is never callable.

import type { ChannelMeta, ConnectorMeta } from './types.ts';

export const CONNECTORS: ConnectorMeta[] = [
  {
    id: 'ledger',
    name: 'Khata book',
    description: 'Keeps credit and payments per customer on this phone, and answers "how much does he owe?".',
    permissions: ['Saves entries on this device only'],
    status: 'built',
  },
  {
    id: 'bill',
    name: 'Bill maker',
    description: 'Turns a sale into a numbered bill you can print or share.',
    permissions: ['Saves bills on this device only'],
    status: 'built',
  },
  {
    id: 'whatsapp-share',
    name: 'Share on WhatsApp',
    description: 'Opens WhatsApp with the bill or reminder written out. You press send; nothing is sent for you.',
    permissions: ['Opens WhatsApp with text you have heard read back'],
    status: 'built',
  },
  {
    id: 'fill-form',
    name: 'Form filler',
    description: 'Types the confirmed values into the boxes of the form that is open.',
    permissions: ['Fills fields on the page you are on, only after you say yes'],
    status: 'built',
  },
  {
    id: 'seal',
    name: 'Evidence seal',
    description: "Kural Saatchi's seal: signed on your phone with a key nobody can copy, chained, and time-stamped.",
    permissions: ['Creates a signing key on this phone that cannot be exported'],
    status: 'built',
  },
  {
    id: 'csv-export',
    name: 'Spreadsheet export',
    description: 'Downloads your records as a CSV file that opens in Excel or Google Sheets.',
    permissions: ['Downloads a file to this device'],
    status: 'built',
  },
  {
    id: 'google-sheets',
    name: 'Google Sheets',
    description: 'Appends each confirmed record as a row in a sheet you choose.',
    permissions: ['Writes to one Google Sheet you pick'],
    status: 'coming',
  },
  {
    id: 'upi-request',
    name: 'UPI payment request',
    description: 'Sends a collect request for an amount you have confirmed.',
    permissions: ['Creates a payment request; never moves money'],
    status: 'coming',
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
