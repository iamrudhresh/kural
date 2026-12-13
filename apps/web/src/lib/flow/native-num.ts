// Amounts in the reader's own script: Tamil digits (௩௪௦) or Devanagari digits (३४०),
// grouped the Indian way (1,00,000). Shown beside the Latin figure, never instead of it,
// so a shopkeeper who reads only Tamil numerals and a customer who reads only 0-9 both can.

const SYSTEM: Record<string, { nu: string; sign: string } | undefined> = {
  ta: { nu: 'tamldec', sign: 'ரூ.' },
  hi: { nu: 'deva', sign: 'रु.' },
};

/** The amount in the language's own digits, or null when the language writes 0-9 anyway. */
export function nativeRupees(n: number, lang: string): string | null {
  const s = SYSTEM[lang.slice(0, 2)];
  if (!s || !Number.isFinite(n)) return null;
  const abs = Math.abs(n);
  const digits = new Intl.NumberFormat(`${lang.slice(0, 2)}-IN-u-nu-${s.nu}`, { maximumFractionDigits: 2 }).format(abs);
  return `${n < 0 ? '−' : ''}${s.sign} ${digits}`;
}
