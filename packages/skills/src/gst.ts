// GST arithmetic, by rule. Like every amount in Flow, tax is never set by a model:
// the rate is a word the speaker said and heard read back, and the split is fixed
// arithmetic in paise, so the same sentence gives the same invoice on every phone.
//
// Rates are the slabs after the GST rate rationalisation of 22 September 2025:
// nil, 5% and 18%, 40% for a short list of goods, and 3% for gold and silver.
// 12% and 28% no longer exist; a skill that hears them asks for the rate again.

import type { Value } from './types.ts';

export const GST_RATES = [0, 3, 5, 18, 40] as const;

export interface GstInput {
  /** The amount said, in rupees. */
  amount: number;
  /** Percent, one of GST_RATES. */
  rate: number;
  /** 'inclusive' = the amount already contains GST (MRP-style); 'exclusive' = GST is added on top. */
  basis: 'inclusive' | 'exclusive';
  /** 'intra' = within the state (CGST + SGST, half each); 'inter' = to another state (IGST). */
  supply: 'intra' | 'inter';
}

export interface GstSplit {
  taxable: number;
  tax: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  total: number;
}

const paise = (rupees: number) => Math.round(rupees * 100);
const rupeesOf = (p: number) => p / 100;

export function gstSplit(input: GstInput): GstSplit {
  const rate = input.rate;
  let taxableP: number;
  let totalP: number;
  if (input.basis === 'inclusive') {
    totalP = paise(input.amount);
    taxableP = Math.round((totalP * 100) / (100 + rate));
  } else {
    taxableP = paise(input.amount);
    totalP = taxableP + Math.round((taxableP * rate) / 100);
  }
  const taxP = totalP - taxableP;
  const out: GstSplit = { taxable: rupeesOf(taxableP), tax: rupeesOf(taxP), total: rupeesOf(totalP) };
  if (input.supply === 'inter') out.igst = rupeesOf(taxP);
  else {
    // An odd paisa goes to SGST, so CGST + SGST always equals the tax exactly.
    const c = Math.floor(taxP / 2);
    out.cgst = rupeesOf(c);
    out.sgst = rupeesOf(taxP - c);
  }
  return out;
}

const GSTIN_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** A GSTIN's shape and its check character (the 15th), per the GSTN mod-36 scheme. */
export function validGstin(raw: string): boolean {
  const g = String(raw || '').trim().toUpperCase();
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const p = GSTIN_CHARS.indexOf(g[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return GSTIN_CHARS[(36 - (sum % 36)) % 36] === g[14];
}

/** Indian financial year of a moment, e.g. "2026-27" for 13 Dec 2026. */
export function financialYear(at: number | Date): string {
  const d = new Date(at);
  const start = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/** GST invoice numbers run consecutively within a financial year: "2026-27/0001" (16 characters at most). */
export function invoiceNumber(previous: { invoice?: { no: string } }[], at: number): string {
  const fy = financialYear(at);
  const n = previous.filter((b) => b.invoice?.no.startsWith(`${fy}/`)).length + 1;
  return `${fy}/${String(n).padStart(4, '0')}`;
}

// ---------- Computed fields ----------
//
// A skill field with `from: computed` and `rule: gst.total` is never heard; it is
// worked out from fields that were, after they are all present, and then read back
// like any other value. Rules are code reviewed here, not written in skill files.

export interface Rule {
  /** Fields the rule reads; a skill using it must declare them. */
  needs: string[];
  outputs: string[];
  run: (values: Record<string, Value>) => Record<string, number> | null;
  /** Shown in the trace beside each computed value. */
  why: (values: Record<string, Value>) => string;
}

export const RULES: Record<string, Rule> = {
  gst: {
    needs: ['amount', 'rate'],
    outputs: ['taxable', 'tax', 'cgst', 'sgst', 'igst', 'total'],
    run: (v) => {
      const amount = Number(v.amount);
      const rate = Number(v.rate);
      if (!Number.isFinite(amount) || !(GST_RATES as readonly number[]).includes(rate)) return null;
      const split = gstSplit({
        amount, rate,
        basis: v.basis === 'exclusive' ? 'exclusive' : 'inclusive',
        supply: v.supply === 'inter' ? 'inter' : 'intra',
      });
      return Object.fromEntries(Object.entries(split).filter(([, x]) => x !== undefined)) as Record<string, number>;
    },
    why: (v) => `GST rule: ${v.rate}% ${v.basis === 'exclusive' ? 'added to' : 'inside'} ${v.amount}, ${v.supply === 'inter' ? 'IGST' : 'CGST + SGST'}`,
  },
};

/** "gst.total" -> the rule and its output, or null when either is unknown. */
export function ruleOf(ref: string): { rule: Rule; name: string; output: string } | null {
  const [name, output] = String(ref).split('.');
  const rule = RULES[name];
  return rule && rule.outputs.includes(output) ? { rule, name, output } : null;
}
