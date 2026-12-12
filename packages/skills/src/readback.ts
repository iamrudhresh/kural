// The read-back: what the speaker hears before anything is saved, filled or sent.
// This is the consent step, so it is shaped by the user's own instructions:
// their language, their honorific, mixed or pure language, short or full.

import type { FieldSpec, Lang, Localised, Profile, Skill, Value } from './types.ts';

export const DEFAULT_PROFILE: Profile = {
  name: '',
  place: '',
  business: '',
  readbackLang: 'ta',
  honorific: 'respect',
  codeMix: true,
  length: 'full',
  names: [],
};

/** Indian digit grouping: 125000 -> 1,25,000. */
export function rupees(n: number): string {
  // A negative balance (paid more than owed) keeps its sign outside the grouping,
  // or "-500" would be grouped as "-,500".
  if (n < 0) return `-${rupees(-n)}`;
  const [whole, frac] = String(Math.round(n * 100) / 100).split('.');
  const last3 = whole.slice(-3);
  const rest = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `₹${rest ? `${rest},${last3}` : last3}${frac ? `.${frac.padEnd(2, '0')}` : ''}`;
}

const WEEKDAYS: Record<Lang, string[]> = {
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  ta: ['ஞாயிறு', 'திங்கள்', 'செவ்வாய்', 'புதன்', 'வியாழன்', 'வெள்ளி', 'சனி'],
  hi: ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'],
};
const MIX_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function sayDate(isoDate: string, lang: Lang, codeMix = false): string {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoDate;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const names = codeMix && lang !== 'en' ? MIX_WEEKDAYS : WEEKDAYS[lang];
  return `${names[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`;
}

export function pick(text: Localised | undefined, lang: Lang, codeMix = false): string {
  if (!text) return '';
  if (codeMix && lang !== 'en') {
    const mixed = text[`${lang}_mix` as 'ta_mix' | 'hi_mix'];
    if (mixed) return mixed;
  }
  return text[lang] ?? text.en;
}

/** One value as the speaker should hear it. */
export function sayValue(field: FieldSpec | undefined, value: Value, lang: Lang, codeMix = false): string {
  if (!field) return String(value);
  if (field.type === 'money' && typeof value === 'number') return rupees(value);
  if (field.type === 'date' && typeof value === 'string') return sayDate(value, lang, codeMix);
  if (field.type === 'phone') return String(value).replace(/(\d{5})(\d{5})/, '$1 $2');
  if (field.type === 'choice') {
    const o = field.options?.find((x) => x.value === value);
    return o ? pick(o.label, lang, codeMix) : String(value);
  }
  return String(value);
}

// The closing question, by language and honorific. Code-mixed forms are how
// people actually say it: "Save pannalaama?", "Save kar doon?".
const CONFIRM: Record<string, string> = {
  'en.respect': 'Shall I save it?',
  'en.friendly': 'Save it?',
  'ta.respect': 'சேமிக்கலாமா?',
  'ta.friendly': 'சேமிக்கவா?',
  'ta.mix.respect': 'Save pannalaama?',
  'ta.mix.friendly': 'Save pannava?',
  'hi.respect': 'क्या मैं इसे सेव कर दूँ?',
  'hi.friendly': 'सेव कर दूँ?',
  'hi.mix.respect': 'Save kar doon, ji?',
  'hi.mix.friendly': 'Save kar doon?',
};

// A form on someone else's page is filled, not saved: Flow keeps no copy of it.
const CONFIRM_FILL: Record<string, string> = {
  en: 'Shall I fill the form?',
  ta: 'படிவத்தில் நிரப்பலாமா?',
  'ta.mix': 'Form-la fill pannalaama?',
  hi: 'क्या फ़ॉर्म में भर दूँ?',
  'hi.mix': 'Form fill kar doon?',
};

export function confirmQuestion(profile: Profile, act: 'save' | 'fill' = 'save'): string {
  const mix = profile.codeMix && profile.readbackLang !== 'en' ? '.mix' : '';
  if (act === 'fill') return CONFIRM_FILL[`${profile.readbackLang}${mix}`] ?? CONFIRM_FILL[profile.readbackLang] ?? CONFIRM_FILL.en;
  return CONFIRM[`${profile.readbackLang}${mix}.${profile.honorific}`] ?? CONFIRM['en.respect'];
}

/** Picks the template for the profile: ta_mix before ta before en. */
export function template(skill: Skill, profile: Profile): { text: string; lang: Lang } {
  const lang = profile.readbackLang;
  const tries: [string, Lang][] = [];
  if (profile.codeMix && lang !== 'en') tries.push([`${lang}_mix`, lang]);
  tries.push([lang, lang], ['en', 'en']);
  for (const [key, l] of tries) {
    const t = skill.readback[key];
    if (t) return { text: t, lang: l };
  }
  // No template (a form built from the open page): say each filled field by its label.
  return { text: skill.fields.map((f) => `[${pick(f.label, 'en')}: {${f.key}}.]`).join(' '), lang: 'en' };
}

/**
 * Fills "{key}" placeholders. A "[...]" group is dropped when any value inside it
 * is missing, and all groups are dropped when the profile asks for short read-backs.
 * Required fields are never inside a group in our skills, so short still says what matters.
 */
export function fill(tpl: string, skill: Skill, values: Record<string, Value>, lang: Lang, profile: Profile): string {
  const byKey = new Map(skill.fields.map((f) => [f.key, f]));
  const one = (s: string) =>
    s.replace(/\{([a-z_][a-z0-9_]*)\}/g, (_m, k: string) =>
      values[k] === undefined ? '' : sayValue(byKey.get(k), values[k], lang, profile.codeMix));
  const out = tpl.replace(/\[([^\]]*)\]/g, (_m, inner: string) => {
    if (profile.length === 'short') return '';
    const keys = [...inner.matchAll(/\{([a-z_][a-z0-9_]*)\}/g)].map((x) => x[1]);
    return keys.every((k) => values[k] !== undefined && values[k] !== '') ? one(inner) : '';
  });
  return one(out).replace(/\s+([,.?])/g, '$1').replace(/\s{2,}/g, ' ').replace(/^[,.\s]+/, '').trim();
}

export function readBack(skill: Skill, values: Record<string, Value>, profile: Profile): { text: string; lang: Lang } {
  const { text, lang } = template(skill, profile);
  const page = skill.meta.engine === 'page';
  // Every box of a page form is an optional group; "short" would drop them all and
  // read back nothing. Each box the person filled is read back, whatever the length.
  const body = fill(text, skill, values, lang, page ? { ...profile, length: 'full' } : profile);
  const greet = profile.name && profile.length === 'full' ? `${profile.name}, ` : '';
  const said = `${greet}${body} ${confirmQuestion({ ...profile, readbackLang: lang }, page ? 'fill' : 'save')}`.trim();
  return { text: said.charAt(0).toUpperCase() + said.slice(1), lang };
}

/** The question for the first missing field, in the speaker's language. */
export function askFor(field: FieldSpec, profile: Profile): string {
  return pick(field.ask, profile.readbackLang) || `${pick(field.label, profile.readbackLang)}?`;
}
