// The generic extractor: one spoken sentence -> the fields a skill asks for.
//
// Rule-based on purpose, like Kural Saatchi's parser. Money, quantities and
// dates come only from here, never from a model: the amount a shopkeeper hears
// read back must be the amount that gets saved, on every device, offline.
// An AI step may later fill *words* (a name, a description) that rules missed;
// see src/lib/flow/ai.ts, which is not allowed to touch numbers.

import { matchKnownMaistry, tokenize } from '@kural/core';
import type { Extraction, FieldSpec, Skill, Value } from './types.ts';

type Tok = { w: string } | { n: number; soft: boolean; w: string };
const isNum = (t: Tok): t is { n: number; soft: boolean; w: string } => 'n' in t;

// Colloquial spellings that the shared number parser does not know yet.
// Kept here rather than in @kural/core so the wage parser's accuracy set is untouched.
const SPOKEN: [RegExp, string][] = [
  [/\b(rupaye|rupaiye|rupay|rupai|rupiya|rubai|roobai|rs\.)/gi, 'rupees'],
  [/ரூபா\b|ரூவா/g, 'rupees'],
  [/முன்னூத்தி|முந்நூத்தி/g, 'முந்நூற்றி'],
  [/இருநூத்தி|எறநூத்தி/g, 'இருநூற்றி'],
  [/நூத்தி/g, 'நூற்றி'],
  [/நாப்பது/g, 'நாற்பது'],
  [/அம்பது/g, 'ஐம்பது'],
  [/\b(munnooti|munnoothi)\b/gi, 'munnooti'],
  [/\b(irunoothi|irunooththi)\b/gi, 'irunooti'],
  [/\bnaappathu\b/gi, 'naapathu'],
];

/** Unit words: a number next to one of these is a quantity, never money. */
export const UNIT_WORDS = [
  'kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'g', 'gram', 'grams', 'litre', 'litres', 'liter', 'liters', 'l', 'ml',
  'packet', 'packets', 'pack', 'dozen', 'piece', 'pieces', 'pcs', 'bag', 'bags', 'bottle', 'bottles', 'box', 'boxes',
  'கிலோ', 'லிட்டர்', 'பாக்கெட்', 'டஜன்', 'மூட்டை', 'किलो', 'लीटर', 'पैकेट', 'दर्जन', 'बोरी',
  'days', 'day', 'naal', 'naalaa', 'din', 'दिन', 'நாள்', 'நாளா', 'years', 'year', 'vayasu', 'saal', 'साल', 'வயசு', 'வயது',
  'hours', 'hour', 'mani', 'ghante', 'घंटे', 'மணி',
];
const UNIT_SET = new Set(UNIT_WORDS);

// Words that never belong in a free-text remainder or a name.
const FILLER = new Set([
  'and', 'the', 'a', 'an', 'of', 'for', 'to', 'with', 'on', 'in', 'at', 'is', 'was', 'he', 'she', 'it', 'his', 'her',
  'my', 'i', 'me', 'please', 'ok', 'okay', 'so', 'um', 'uh', 'today', 'rupees', 'rs', 'also', 'then', 'will', 'by',
  'aur', 'ne', 'ko', 'ka', 'ki', 'ke', 'hai', 'tha', 'se', 'aaj', 'bhi', 'ji', 'और', 'ने', 'को', 'का', 'की', 'के', 'है', 'आज',
  'how', 'much', 'many', 'does', 'did', 'do', 'what', 'who', 'when', 'where', 'has', 'have', 'had', 'are', 'be',
  'this', 'that', 'there', 'here', 'from', 'up', 'out', 'him', 'them', 'they', 'we', 'you', 'your', 'our', 'not',
  'akka', 'anna', 'thambi', 'amma', 'appa', 'bhai', 'bhaiya', 'didi', 'behen', 'sir', 'madam', 'aunty', 'uncle',
  'அக்கா', 'அண்ணா', 'தம்பி', 'भाई', 'दीदी',
  'oru', 'inniki', 'innaikku', 'ippo', 'appo', 'enna', 'அப்புறம்', 'இன்னைக்கு', 'இன்று', 'ஒரு',
]);

const DAY_WORDS: { offset?: number; weekday?: number; words: string[] }[] = [
  { offset: 0, words: ['today', 'tonight', 'inniki', 'innaikku', 'indru', 'inru', 'aaj', 'இன்று', 'இன்னைக்கு', 'आज'] },
  { offset: 1, words: ['tomorrow', 'naalai', 'naale', 'naliku', 'naalaikku', 'நாளை', 'நாளைக்கு'] },
  { offset: -1, words: ['yesterday', 'netru', 'nethu', 'nethiku', 'நேற்று', 'நேத்து'] },
  { weekday: 1, words: ['monday', 'thingal', 'திங்கள்', 'somvar', 'सोमवार'] },
  { weekday: 2, words: ['tuesday', 'sevvai', 'செவ்வாய்', 'mangalvar', 'मंगलवार'] },
  { weekday: 3, words: ['wednesday', 'budhan', 'puthan', 'புதன்', 'budhvar', 'बुधवार'] },
  { weekday: 4, words: ['thursday', 'vyazhan', 'viyazhan', 'வியாழன்', 'guruvar', 'गुरुवार'] },
  { weekday: 5, words: ['friday', 'velli', 'வெள்ளி', 'shukravar', 'sukravar', 'शुक्रवार'] },
  { weekday: 6, words: ['saturday', 'sani', 'சனி', 'shanivar', 'शनिवार'] },
  { weekday: 0, words: ['sunday', 'nyayiru', 'gnayiru', 'ஞாயிறு', 'ravivar', 'रविवार'] },
];

export function prepare(text: string): string {
  let t = String(text || '');
  // Written amounts as Wispr Flow types them: "₹11,800", "1,34,500 rupees", "18%", "2.5 lakh".
  // Without this, "1,340" reaches the number parser as 1 and 340, and 340 gets saved.
  t = t.replace(/₹\s*(\d[\d,]*(?:\.\d+)?)/g, '$1 rupees');
  t = t.replace(/(?<=\d),(?=\d{2,3}(?!\d))/g, '');
  t = t.replace(/(\d+(?:\.\d+)?)\s*(?:lakhs?|laakh|lac|லட்சம்|लाख)(?![\p{L}\p{M}])/giu,
    (_m, n: string) => String(Math.round(Number(n) * 100000)));
  t = t.replace(/(\d)\s*%/g, '$1 percent');
  for (const [re, to] of SPOKEN) t = t.replace(re, to);
  return t;
}

function toks(text: string): Tok[] {
  return tokenize(text).map((t) => {
    if (typeof t === 'number') return { n: t, soft: false, w: String(t) };
    if (typeof t === 'string') return { w: t };
    return { n: t.soft, soft: true, w: t.word };
  });
}

/** Does this token match the cue? Whole word, or a prefix for longer cues (Tamil suffixes: "vellikizhamai"). */
export function cueMatches(token: string, cue: string): boolean {
  const c = cue.toLowerCase().normalize('NFC');
  const t = token.normalize('NFC');
  if (t === c) return true;
  return [...c].length >= 4 && t.startsWith(c);
}

/** Index of the first token range matching any cue (cues may be several words). */
function findCue(tokens: Tok[], cues: string[], used: Set<number>): { at: number; len: number } | null {
  let best: { at: number; len: number } | null = null;
  for (const cue of cues) {
    const parts = cue.toLowerCase().split(/\s+/).filter(Boolean);
    for (let i = 0; i + parts.length <= tokens.length; i++) {
      if (best && i >= best.at) break;
      let ok = true;
      for (let k = 0; k < parts.length; k++) {
        if (used.has(i + k) || !cueMatches(tokens[i + k].w, parts[k])) { ok = false; break; }
      }
      if (ok) { best = { at: i, len: parts.length }; break; }
    }
  }
  return best;
}

const isRupee = (t: Tok | undefined) => !!t && !isNum(t) && (t.w === 'rupees' || t.w === '₹');
const isUnit = (t: Tok | undefined, units: Set<string> = UNIT_SET) =>
  !!t && !isNum(t) && [...units].some((u) => cueMatches(t.w, u));

function iso(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function skipped(f: FieldSpec, values: Record<string, Value>) {
  return Object.entries(f.skipIf ?? {}).some(([k, v]) => String(values[k]) === v);
}

export interface ExtractOptions {
  /** Names this user has said before (profile, ledger), for consistent spelling. */
  names?: string[];
  now?: Date;
}

/** Strips the case endings people add to names: Muruganukku, Murugankitta, Ramesh ko. */
export function bareName(word: string): string {
  return word
    .replace(/(ukku|kku|kitta|kitte|oda|odu|ode|ku)$/i, (m, _s, idx: number) => (idx >= 4 ? '' : m))
    .replace(/(க்கு|கிட்ட|ஓட|ுக்கு)$/, '');
}

function capitalise(w: string) {
  return /^[a-z]/.test(w) ? w[0].toUpperCase() + w.slice(1) : w;
}

/** Original-text words, in order, for names (which lose their capitals in the tokens). */
function originalWords(text: string): string[] {
  return (text.match(/[\p{L}\p{M}]+/gu) || []);
}

export function extract(whole: Skill, text: string, options: ExtractOptions = {}): Extraction {
  // Computed fields are never heard; run.ts works them out after the rest are present.
  const skill: Skill = { ...whole, fields: whole.fields.filter((f) => f.from !== 'computed') };
  const now = options.now ?? new Date();
  const values: Record<string, Value> = {};
  const sources: Record<string, string> = {};
  let working = prepare(text);

  // 1. Phone numbers come first, from the raw text, before the number parser
  //    splits "98412 34567" into two amounts.
  for (const f of skill.fields.filter((x) => x.type === 'phone')) {
    const m = working.match(/(?:\+?91[\s-]*)?([6-9](?:[\s-]*\d){9})(?!\d)/);
    if (m) {
      values[f.key] = m[1].replace(/\D/g, '');
      sources[f.key] = 'ten-digit mobile number';
      working = working.replace(m[0], ' ');
    }
  }

  const tokens = toks(working);
  const used = new Set<number>();

  // 2. Choices: the option whose cue word is said earliest wins.
  for (const f of skill.fields.filter((x) => x.type === 'choice')) {
    let pick: { value: string; at: number; len: number } | null = null;
    for (const o of f.options ?? []) {
      const hit = findCue(tokens, o.words, used);
      if (hit && (!pick || hit.at < pick.at)) pick = { value: o.value, ...hit };
    }
    if (pick) {
      values[f.key] = pick.value;
      sources[f.key] = `heard "${tokens.slice(pick.at, pick.at + pick.len).map((t) => t.w).join(' ')}"`;
      for (let k = 0; k < pick.len; k++) used.add(pick.at + k);
    }
  }

  // 3. Numbers with their own units: "2 kg", "3 days", "age 62 years".
  for (const f of skill.fields.filter((x) => (x.type === 'quantity' || x.type === 'number') && x.units?.length)) {
    const units = new Set(f.units);
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (!isNum(t) || used.has(i)) continue;
      const after = isUnit(tokens[i + 1], units) ? i + 1 : -1;
      const before = after < 0 && isUnit(tokens[i - 1], units) && !used.has(i - 1) ? i - 1 : -1;
      const at = after >= 0 ? after : before;
      if (at < 0) continue;
      values[f.key] = t.n;
      sources[f.key] = `"${t.w} ${tokens[at].w}"`;
      used.add(i); used.add(at);
      break;
    }
  }

  // 4. Money: the amount said next to "rupees" first; otherwise the largest
  //    plain number that is not a quantity. Soft words ("oru", "do") never count.
  for (const f of skill.fields.filter((x) => x.type === 'money')) {
    const free = tokens
      .map((t, i) => ({ t, i }))
      .filter(({ t, i }) => isNum(t) && !t.soft && !used.has(i) && !isUnit(tokens[i + 1]));
    let pick = free.find(({ i }) => isRupee(tokens[i + 1]) || isRupee(tokens[i - 1]));
    let why = 'said with "rupees"';
    if (!pick && free.length) {
      pick = free.reduce((a, b) => ((b.t as { n: number }).n > (a.t as { n: number }).n ? b : a));
      why = 'largest amount said';
    }
    if (pick && isNum(pick.t)) {
      values[f.key] = pick.t.n;
      sources[f.key] = `${why}: ${pick.t.n}`;
      used.add(pick.i);
      if (isRupee(tokens[pick.i + 1])) used.add(pick.i + 1);
      if (isRupee(tokens[pick.i - 1])) used.add(pick.i - 1);
    }
  }
  tokens.forEach((t, i) => { if (isRupee(t)) used.add(i); });

  // 5. Plain numbers with no unit: an answer to a quiz, an age said alone.
  for (const f of skill.fields.filter((x) => x.type === 'number' && values[x.key] === undefined)) {
    const i = tokens.findIndex((t, k) => isNum(t) && !used.has(k));
    if (i >= 0) {
      const t = tokens[i] as { n: number; w: string };
      values[f.key] = t.n;
      sources[f.key] = `number "${t.w}"`;
      used.add(i);
    }
  }

  // 6. Dates: today, tomorrow, a weekday. A weekday means the next one to come.
  for (const f of skill.fields.filter((x) => x.type === 'date')) {
    for (const d of DAY_WORDS) {
      const hit = findCue(tokens, d.words, used);
      if (!hit) continue;
      const when = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      if (d.offset !== undefined) when.setDate(when.getDate() + d.offset);
      else {
        const ahead = ((d.weekday ?? 0) - when.getDay() + 7) % 7 || 7;
        when.setDate(when.getDate() + ahead);
      }
      values[f.key] = iso(when);
      sources[f.key] = `heard "${tokens[hit.at].w}"`;
      used.add(hit.at);
      break;
    }
  }

  // 7. People: a name this user has said before, else the first capitalised
  //    word that is not a cue word, else a name in Tamil or Devanagari said first.
  // Every word of every cue, so "how much" also rules out "How" as a name.
  const cueWords = new Set<string>();
  const addCue = (w: string) => w.toLowerCase().split(/\s+/).filter((x) => x.length > 1).forEach((x) => cueWords.add(x));
  for (const f of skill.fields) {
    for (const o of f.options ?? []) o.words.forEach(addCue);
    (f.units ?? []).forEach(addCue);
    (f.aliases ?? []).forEach(addCue);
  }
  const aliasWords = skill.fields.flatMap((f) => f.aliases ?? []).map((a) => a.toLowerCase());
  const notAName = (w: string) => {
    const l = w.toLowerCase();
    if (FILLER.has(l) || UNIT_SET.has(l) || l === 'rupees') return true;
    if ([...cueWords].some((c) => cueMatches(l, c))) return true;
    if (DAY_WORDS.some((d) => d.words.some((c) => cueMatches(l, c)))) return true;
    return toks(w).some(isNum);
  };
  for (const f of skill.fields.filter((x) => x.type === 'person')) {
    const known = matchKnownMaistry(working, options.names ?? []);
    let name: string | null = known;
    let why = 'a name you have used before';
    if (!name) {
      const words = originalWords(working);
      const latin = words.find((w, i) => /^[A-Z][a-z]{2,}/.test(w) && !notAName(bareName(w)) && (i > 0 || !notAName(w)));
      if (latin) { name = bareName(latin); why = 'capitalised name'; }
      else if (words[0] && /[஀-௿ऀ-ॿ]/.test(words[0]) && !notAName(words[0])) {
        name = bareName(words[0]); why = 'name said first';
      }
    }
    if (name) {
      values[f.key] = capitalise(name);
      sources[f.key] = why;
      const key = name.toLowerCase();
      tokens.forEach((t, i) => { if (!isNum(t) && bareName(t.w) === bareName(key)) used.add(i); });
    }
  }

  // 8. Free text: the whole sentence, or whatever no other field used.
  for (const f of skill.fields.filter((x) => x.type === 'text')) {
    let out: string;
    if (f.from === 'remainder') {
      out = tokens
        .filter((t, i) => !used.has(i) && (isNum(t) || (!FILLER.has(t.w) && !aliasWords.some((a) => cueMatches(t.w, a)) && !cueWords.has(t.w))))
        .map((t) => t.w)
        .join(' ')
        .trim();
    } else {
      out = String(text || '').replace(/\s+/g, ' ').trim();
    }
    if (out) {
      values[f.key] = out.length > 300 ? `${out.slice(0, 297)}...` : capitalise(out);
      sources[f.key] = f.from === 'remainder' ? 'words no other field used' : 'what was said';
    }
  }

  // 9. Defaults, limits, and what is still missing.
  for (const f of skill.fields) {
    if (values[f.key] === undefined && f.default !== undefined) {
      values[f.key] = f.default;
      sources[f.key] = 'default';
    }
    const v = values[f.key];
    if (typeof v === 'number' && ((f.min !== undefined && v < f.min) || (f.max !== undefined && v > f.max))) {
      delete values[f.key];
      sources[f.key] = `heard ${v}, outside ${f.min ?? '-'} to ${f.max ?? '-'}; asking again`;
    }
  }
  const missing = skill.fields.filter((f) => f.required && values[f.key] === undefined && !skipped(f, values));
  for (const f of skill.fields) if (skipped(f, values)) delete values[f.key];
  return { values, sources, missing };
}
