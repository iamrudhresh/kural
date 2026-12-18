// Kural Saatchi — rule-based understanding of what a worker says.
// Needs no API key or outside service. Handles Tamil (script and romanised),
// Hindi (Devanagari and romanised) and English mixed in one sentence.

import type { ParseResult, Warning } from './types.ts';

type Token = string | number | { soft: number; word: string };

// ---------- Normalisation ----------

export function normalise(text: unknown): string {
  return String(text || '')
    .toLowerCase()
    .replace(/[₹,।.!?"“”'‘’]/g, ' ')
    .replace(/\brs\b|\brupees?\b|ரூபாய்|ரூ\b|रुपये|रुपए|रुपया/g, ' rupees ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---------- Number words ----------
// Spoken amounts arrive as digits ("200"), English words ("two hundred"),
// Tamil ("irunooru", "இருநூறு") or Hindi ("do sau", "दो सौ").

const UNITS: Record<string, number> = {
  // English
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  // Tamil romanised
  onnu: 1, oru: 1, rendu: 2, irandu: 2, moonu: 3, munu: 3, naalu: 4, nalu: 4, anju: 5, ainthu: 5,
  aaru: 6, ezhu: 7, elu: 7, ettu: 8, onbadhu: 9, pathu: 10, paththu: 10,
  // Tamil script
  'ஒன்று': 1, 'ஒன்னு': 1, 'ஒரு': 1, 'இரண்டு': 2, 'ரெண்டு': 2, 'மூன்று': 3, 'மூணு': 3, 'நான்கு': 4, 'நாலு': 4,
  'ஐந்து': 5, 'அஞ்சு': 5, 'ஆறு': 6, 'ஏழு': 7, 'எட்டு': 8, 'ஒன்பது': 9, 'பத்து': 10,
  // Hindi romanised
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, che: 6, saat: 7, aath: 8, nau: 9, das: 10,
  pachas: 50, pachaas: 50,
  // Hindi script
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'पचास': 50,
};

// Whole words that already mean a full amount.
const AMOUNTS: Record<string, number> = {
  // Tamil hundreds (romanised + script)
  nooru: 100, irunooru: 200, munnooru: 300, naanooru: 400, ainooru: 500, arunooru: 600,
  ezhunooru: 700, ennooru: 800, tholaayiram: 900, aayiram: 1000, rendaayiram: 2000, moovaayiram: 3000,
  naalaayiram: 4000, anjaayiram: 5000, pathaayiram: 10000,
  // Speech recognition spells the long vowel inconsistently: aayiram / ayiram.
  ayiram: 1000, tholayiram: 900, rendayiram: 2000, moovayiram: 3000,
  naalayiram: 4000, anjayiram: 5000, pathayiram: 10000,
  'நூறு': 100, 'இருநூறு': 200, 'முன்னூறு': 300, 'நானூறு': 400, 'ஐநூறு': 500, 'அறுநூறு': 600,
  'எழுநூறு': 700, 'எண்ணூறு': 800, 'தொள்ளாயிரம்': 900, 'ஆயிரம்': 1000, 'இரண்டாயிரம்': 2000, 'ரெண்டாயிரம்': 2000,
  'மூவாயிரம்': 3000, 'நாலாயிரம்': 4000, 'ஐயாயிரம்': 5000, 'அஞ்சாயிரம்': 5000, 'பத்தாயிரம்': 10000,
  // Tamil sandhi forms, used when a tens word follows: "irunooti ambathu" = 250
  nooti: 100, irunooti: 200, munnooti: 300, naanooti: 400, ainooti: 500,
  arunooti: 600, ezhunooti: 700, ennooti: 800,
  'நூற்றி': 100, 'இருநூற்றி': 200, 'முந்நூற்றி': 300, 'நாநூற்றி': 400, 'ஐநூற்றி': 500,
  'அறுநூற்றி': 600, 'எழுநூற்றி': 700, 'எண்ணூற்றி': 800,
  // Half
  half: 0.5, aadha: 0.5, 'आधा': 0.5, arai: 0.5, 'அரை': 0.5,
};

// Multiples of ten. Kept apart from UNITS so "ambathu" counts as a real
// amount on its own, and so hundreds can add a tens word after them.
const TENS: Record<string, number> = {
  // English
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  // Tamil romanised
  irupathu: 20, irubathu: 20, muppathu: 30, muppadhu: 30, naapathu: 40, narpathu: 40, nappathu: 40,
  ambathu: 50, ambadhu: 50, aimbathu: 50, aruvathu: 60, arupathu: 60, ezhuvathu: 70, elupathu: 70,
  embathu: 80, enbathu: 80, thonnooru: 90, thonnuru: 90,
  // Tamil script
  'இருபது': 20, 'முப்பது': 30, 'நாற்பது': 40, 'ஐம்பது': 50, 'அம்பது': 50, 'அறுபது': 60,
  'எழுபது': 70, 'எண்பது': 80, 'தொண்ணூறு': 90,
  // Hindi romanised
  bees: 20, tees: 30, chalis: 40, chaalis: 40, pachas: 50, pachaas: 50, saath: 60, sattar: 70,
  assi: 80, nabbe: 90,
  // Hindi script
  'बीस': 20, 'तीस': 30, 'चालीस': 40, 'पचास': 50, 'साठ': 60, 'सत्तर': 70, 'अस्सी': 80, 'नब्बे': 90,
};

// Hindi counts amounts in quarters and halves: "sadhe saat sau" is 750.
// Keys and words are compared in NFC, because ढ़ arrives in two encodings.
const nfcMap = (o: Record<string, number>) => new Map(Object.entries(o).map(([k, v]) => [k.normalize('NFC'), v]));
const FIXED_FRACTIONS = nfcMap({ dedh: 1.5, 'डेढ़': 1.5, dhai: 2.5, dhaai: 2.5, 'ढाई': 2.5 });
const SHIFTS = nfcMap({
  sava: 0.25, sawa: 0.25, 'सवा': 0.25, sadhe: 0.5, saadhe: 0.5, 'साढ़े': 0.5, paune: -0.25, pauna: -0.25, 'पौने': -0.25,
});

/** An amount like "dedh sau" or "paune aath sau" starting at i, if there is one.
 *  Only counts before hundred or thousand: on its own it is not money. */
function fraction(raw: string[], i: number): { n: number; next: number } | null {
  const word = raw[i].normalize('NFC');
  const fixed = FIXED_FRACTIONS.get(word);
  if (fixed !== undefined && MULTIPLIERS[raw[i + 1]]) return { n: fixed * MULTIPLIERS[raw[i + 1]], next: i + 2 };
  const shift = SHIFTS.get(word);
  if (shift === undefined) return null;
  const unit = UNITS[raw[i + 1]];
  const j = unit === undefined ? i + 1 : i + 2;
  const multiplier = MULTIPLIERS[raw[j]];
  return multiplier ? { n: ((unit ?? 1) + shift) * multiplier, next: j + 1 } : null;
}

const MULTIPLIERS: Record<string, number> = {
  hundred: 100, sau: 100, 'सौ': 100,
  thousand: 1000, hazaar: 1000, hazar: 1000, 'हज़ार': 1000, 'हजार': 1000,
};

// Turns a sentence into tokens where number phrases become numbers.
export function tokenize(text: string): Token[] {
  const raw = normalise(text).split(' ').filter(Boolean);
  const out: Token[] = [];
  let i = 0;
  while (i < raw.length) {
    const w = raw[i];
    const part = fraction(raw, i);
    if (part) { out.push(part.n); i = part.next; continue; }
    if (/^\d+(\.\d+)?$/.test(w)) {
      let n = parseFloat(w);
      if (MULTIPLIERS[raw[i + 1]]) { n *= MULTIPLIERS[raw[i + 1]]; i++; }
      out.push(n); i++; continue;
    }
    if (AMOUNTS[w] !== undefined) {
      let n = AMOUNTS[w];
      let j = i + 1;
      // "irunooti ambathu" = 250, "ainooti muppathu anju" = 535
      if (n >= 100 && TENS[raw[j]] !== undefined) {
        n += TENS[raw[j]]; j++;
        if (UNITS[raw[j]] !== undefined && UNITS[raw[j]] < 10) { n += UNITS[raw[j]]; j++; }
      }
      out.push(n); i = j; continue;
    }
    if (TENS[w] !== undefined) {
      let n = TENS[w];
      let j = i + 1;
      if (UNITS[raw[j]] !== undefined && UNITS[raw[j]] < 10) { n += UNITS[raw[j]]; j++; }
      out.push(n); i = j; continue;
    }
    if (UNITS[w] !== undefined) {
      let n = UNITS[w];
      let j = i + 1;
      // "two hundred", "do sau", "teen hazaar", "two thousand five hundred"
      while (j < raw.length) {
        if (MULTIPLIERS[raw[j]]) { n *= MULTIPLIERS[raw[j]]; j++; continue; }
        if (n >= 100 && UNITS[raw[j]] !== undefined && MULTIPLIERS[raw[j + 1]]) {
          n += UNITS[raw[j]] * MULTIPLIERS[raw[j + 1]]; j += 2; continue;
        }
        if (n >= 100 && raw[j] === 'and') { j++; continue; }
        if (n >= 100 && UNITS[raw[j]] !== undefined) { n += UNITS[raw[j]]; j++; continue; }
        break;
      }
      // A bare unit word ("do", "one") only counts as a number if it is
      // near an amount/hour cue; keep it as a number but flag it soft.
      out.push(j > i + 1 ? n : { soft: n, word: w });
      i = j; continue;
    }
    out.push(w); i++;
  }
  return out;
}

const isNum = (t: Token): t is number => typeof t === 'number';
const numVal = (t: Token): number | null => (typeof t === 'number' ? t : typeof t === 'object' ? t.soft : null);

// ---------- Keyword lists ----------

const KW = {
  newJob: ['new work', 'new job', 'puthu velai', 'pudhu velai', 'புது வேலை', 'புதுவேலை', 'புதிய வேலை', 'naya kaam', 'नया काम', 'नई नौकरी'],
  maistry: ['maistry', 'maistri', 'mestri', 'mesthiri', 'mestiri', 'contractor', 'thekedar', 'thekedaar',
    'மேஸ்திரி', 'மேஸ்த்ரி', 'மேஸ்திரி', 'கான்ட்ராக்டர்', 'ठेकेदार', 'मिस्त्री'],
  site: ['site', 'சைட்', 'साइट'],
  perDay: ['a day', 'per day', 'daily', 'oru naalaikku', 'naalaikku', 'நாளைக்கு', 'நாளுக்கு', 'roj', 'roz', 'रोज', 'रोज़', 'प्रति दिन', 'दिन का', 'din ka'],
  fullDay: ['full day', 'fullday', 'muzhu naal', 'muzhunaal', 'muzhu nal', 'muzhunal', 'mulu naal', 'mulunaal', 'muzhu naalum', 'முழு நாள்', 'முழுநாள்', 'ஃபுல் டே', 'புல் டே', 'फुल डे', 'पूरा दिन', 'poora din', 'pura din'],
  halfDay: ['half day', 'halfday', 'arai naal', 'arainaal', 'arai nal', 'arainal', 'அரை நாள்', 'அரைநாள்', 'பாதி நாள்', 'பாதிநாள்', 'paadhi naal', 'paathi naal', 'pathi naal', 'ஹாஃப் டே', 'ஹாப் டே', 'हाफ डे', 'आधा दिन', 'aadha din'],
  noWork: ['no work', 'didn\'t work', 'did not work', 'velai illa', 'velai illai', 'வேலை இல்லை', 'வேலை இல்ல', 'லீவு', 'काम नहीं', 'kaam nahi', 'chhutti', 'छुट्टी', 'leave'],
  overtime: ['overtime', 'over time', 'ot', 'ஓவர்டைம்', 'ஓவர் டைம்', 'ஓடி', 'ओवरटाइम', 'ओवर टाइम', 'extra time', 'extra hours'],
  hours: ['hours', 'hour', 'hrs', 'mani', 'mani neram', 'மணி', 'மணி நேரம்', 'ghante', 'ghanta', 'घंटे', 'घंटा'],
  advance: ['advance', 'adv', 'அட்வான்ஸ்', 'அட்வான்', 'एडवांस', 'ऐडवांस', 'kharchi', 'खर्ची', 'batta', 'பேட்டா'],
  paid: ['paid me', 'got', 'received', 'gave me', 'kuduthaar', 'kuduthar', 'koduthaar', 'vaanginen', 'vangunen',
    'கொடுத்தார்', 'குடுத்தார்', 'வாங்கினேன்', 'வாங்குனேன்', 'मिला', 'मिले', 'दिया', 'दिए', 'liya', 'लिया', 'mila', 'diya'],
  balance: ['how much', 'owe', 'balance', 'evvalavu', 'evlo', 'எவ்வளவு', 'எவ்ளோ', 'பாக்கி', 'baaki', 'baki', 'kitna', 'kitne', 'कितना', 'कितने', 'बाकी', 'बकाया'],
  statement: ['account', 'statement', 'hisaab', 'hisab', 'kanakku', 'கணக்கு', 'हिसाब', 'report'],
  undo: ['delete', 'undo', 'cancel', 'remove', 'wrong entry', 'azhi', 'அழி', 'அழிச்சிடு', 'நீக்கு', 'हटाओ', 'हटा दो', 'मिटा', 'galat'],
  yes: ['yes', 'yeah', 'correct', 'right', 'ok', 'okay', 'aama', 'aamaa', 'aam', 'aamanga', 'aamaanga', 'seri', 'sari', 'saringa', 'ஆமா', 'ஆமாம்', 'ஆம்', 'ஆமாங்க', 'சரி', 'சரிங்க', 'எஸ்', 'ஓகே', 'ஓக்கே', 'கரெக்ட்',
    'haan', 'ha', 'han', 'theek hai', 'thik hai', 'हाँ', 'हां', 'हा', 'ठीक है', 'सही'],
  no: ['no', 'nope', 'wrong', 'illa', 'illai', 'venda', 'இல்லை', 'இல்ல', 'வேண்டாம்', 'nahi', 'nahin', 'नहीं', 'नही', 'गलत'],
  yesterday: ['yesterday', 'nethu', 'nethru', 'nethikki', 'nethiki', 'நேற்று', 'நேத்து', 'நேத்திக்கி', 'நேர்று', 'நேத்திக்கு', 'நேத்தைக்கு', 'netru', 'nettru', 'nethikku', 'kal', 'कल'],
};

// ---------- Negation ----------
// A worker who says he took no advance must not have one recorded against him.
// English puts the "not" on either side ("no overtime", "advance not taken");
// Tamil and Hindi put it after the word it cancels ("advance nahi liya").

const NEG = ['no', 'not', 'didn', 'dont', 'never', 'without',
  'nahi', 'nahin', 'illa', 'illai', 'இல்ல', 'இல்லை', 'नहीं', 'नही', 'बिना'];

// Tamil negative verbs carry the "not" inside the verb itself.
const NEG_VERB = ['vaangala', 'vaangalai', 'vangala', 'vangalai', 'vaangikala', 'vaangikkala',
  'kudukkala', 'kudukala', 'kodukkala', 'tharala', 'tharalai',
  'வாங்கல', 'வாங்கலை', 'வாங்கலாம்', 'vaangalaam', 'வாங்கிக்கல', 'கொடுக்கல', 'கொடுக்கலை', 'தரல', 'தரலை'];

// "velai illai" / "kaam nahi" already means the day off: that negator belongs
// to the work, so it must not travel on and cancel an advance said afterwards.
const WORK_WORDS = ['work', 'worked', 'velai', 'வேலை', 'kaam', 'काम', 'duty', 'job'];

type NegGroup = 'ot' | 'money';

const single = (list: string[]) => list.filter((k) => !k.includes(' '));

/** Which parts of the sentence were cancelled: overtime, money, or neither. */
function negatedGroups(tokens: Token[]): Set<NegGroup> {
  const ot = single(KW.overtime);
  const money = single([...KW.advance, ...KW.paid]);
  const out = new Set<NegGroup>();

  const groupOf = (i: number): NegGroup | null => {
    const t = tokens[i];
    if (typeof t !== 'string') return null;
    // Speech recognition writes "overtime" as two words in Tamil.
    if (ot.includes(t) || KW.overtime.includes(`${String(tokens[i - 1])} ${t}`)) return 'ot';
    if (money.includes(t)) return 'money';
    return null;
  };
  // Attach the negator to the nearest thing it could be cancelling, looking
  // behind it first: that is where Tamil and Hindi put the negated word.
  const attach = (i: number, back: number, forward: number) => {
    for (let d = 1; d <= back; d++) {
      const g = groupOf(i - d);
      if (g) { out.add(g); return; }
    }
    for (let d = 1; d <= forward; d++) {
      const g = groupOf(i + d);
      if (g) { out.add(g); return; }
    }
  };

  tokens.forEach((t, i) => {
    if (typeof t !== 'string') return;
    const prev = tokens[i - 1];
    if (typeof prev === 'string' && WORK_WORDS.includes(prev)) return;
    if (NEG_VERB.includes(t)) attach(i, 4, 1);
    else if (NEG.includes(t)) attach(i, 2, 4);
  });
  return out;
}

function has(text: string, list: string[]) {
  return list.some((k) => {
    const re = new RegExp('(^|\\s)' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\s|$)');
    return re.test(text);
  });
}

// Index of the first token that matches any keyword in a list (single-word keywords only).
function findIndex(tokens: Token[], list: string[]) {
  const singles = single(list);
  return tokens.findIndex((t) => typeof t === 'string' && singles.includes(t));
}

// Nearest number to a keyword position, looking a few tokens either side.
function numberNear(tokens: Token[], idx: number, range = 4, preferAfter = false): number | null {
  if (idx < 0) return null;
  const order: number[] = [];
  for (let d = 1; d <= range; d++) {
    if (preferAfter) order.push(idx + d, idx - d); else order.push(idx - d, idx + d);
  }
  for (const k of order) {
    if (k >= 0 && k < tokens.length && numVal(tokens[k]) !== null) return numVal(tokens[k]);
  }
  return null;
}

function hardNumbers(tokens: Token[]): number[] {
  return tokens.filter(isNum);
}

const ORIGINAL_WORD = /[஀-௿ऀ-ॿ]+|[a-z]+/g;

// Name: the word right after "maistry"/"contractor", or right before it.
function extractMaistry(text: string) {
  const words: string[] = text.match(ORIGINAL_WORD) || [];
  const skip = new Set(['new', 'work', 'job', 'the', 'is', 'name', 'site', 'rupees', 'a', 'day', 'my', 'puthu', 'velai', 'naya', 'kaam']);
  for (let i = 0; i < words.length; i++) {
    if (KW.maistry.includes(words[i])) {
      const next = words[i + 1];
      if (next && !skip.has(next) && !KW.site.includes(next)) return capitalise(next);
      const prev = words[i - 1];
      if (prev && !skip.has(prev)) return capitalise(prev);
    }
  }
  return null;
}

// Site: up to two words before "site".
function extractSite(text: string) {
  const words: string[] = text.match(ORIGINAL_WORD) || [];
  const i = words.findIndex((w) => KW.site.includes(w));
  if (i <= 0) return null;
  const stop = new Set(['maistry', 'contractor', 'mesthiri', 'thekedar', ...KW.maistry]);
  const parts: string[] = [];
  for (let k = i - 1; k >= 0 && parts.length < 2; k--) {
    if (stop.has(words[k]) || /^\d/.test(words[k])) break;
    if (k > 0 && stop.has(words[k - 1])) break; // that word is the maistry's name
    parts.unshift(words[k]);
  }
  return parts.length ? parts.map(capitalise).join(' ') : null;
}

function capitalise(w: string) {
  return /^[a-z]/.test(w) ? w[0].toUpperCase() + w.slice(1) : w;
}

// ---------- Main parse ----------

/**
 * Turns one spoken sentence into a structured intent.
 * @param {string} transcript
 * @param {{maistries?: string[]}} context known maistry names, for "Did you mean...?"
 */
export function parse(transcript: string, context: { maistries?: string[] } = {}): ParseResult {
  const text = normalise(transcript);
  const tokens = tokenize(transcript);
  const result: ParseResult = {
    intent: 'unknown', maistry: null, site: null, rate: null,
    day: null, day_offset: 0, overtime_hours: 0, advance: 0, transcript: String(transcript || ''),
  };
  if (!text) return result;
  if (has(text, KW.yesterday)) result.day_offset = -1;
  const cancelled = negatedGroups(tokens);

  const words = text.split(' ');
  const shortReply = words.length <= 3;

  // Yes / no only make sense as short replies.
  if (shortReply && has(text, KW.no) && !has(text, KW.noWork)) return { ...result, intent: 'no' };
  if (shortReply && has(text, KW.yes)) {
    const n = hardNumbers(tokens)[0];
    return { ...result, intent: 'yes', rate: n || null };
  }

  if (has(text, KW.undo)) return { ...result, intent: 'undo' };
  if (has(text, KW.statement) && !has(text, KW.fullDay)) return { ...result, intent: 'statement' };

  const mentionsMaistry = has(text, KW.maistry);
  if (has(text, KW.newJob) || (mentionsMaistry && has(text, KW.perDay))) {
    // Rates are hard numbers of 100 or more; "oru naalaikku" (one day) is not a rate.
    const hard = tokens.map((t) => (isNum(t) && t >= 100 ? t : 'x'));
    const perDayIdx = findIndex(tokens, KW.perDay.filter((k) => !k.includes(' ')));
    let rate = numberNear(hard.map((t) => (t === 'x' ? 'x' : t)), perDayIdx, 3);
    if (rate === null) {
      const nums = hardNumbers(tokens).filter((n) => n >= 100);
      rate = nums.length ? Math.max(...nums) : null;
    }
    return { ...result, intent: 'new_job', maistry: extractMaistry(text), site: extractSite(text), rate };
  }

  if (has(text, KW.balance)) {
    return { ...result, intent: 'balance', maistry: matchKnownMaistry(text, context.maistries) };
  }

  // Daily entry: day type, overtime and money taken.
  let day: number | null = null;
  if (has(text, KW.fullDay)) day = 1;
  else if (has(text, KW.halfDay)) day = 0.5;
  else if (has(text, KW.noWork)) day = 0;

  let overtime = 0;
  if (has(text, KW.overtime) && !cancelled.has('ot')) {
    const otIdx = findIndex(tokens, KW.overtime);
    const hrIdx = findIndex(tokens, KW.hours);
    let h = numberNear(tokens, hrIdx >= 0 ? hrIdx : otIdx, 3);
    if (h === null || h > 12) h = numberNear(tokens, otIdx, 4);
    overtime = h !== null && h <= 12 ? h : 1;
  }

  let advance = 0;
  const mentionsMoney = (has(text, KW.advance) || has(text, KW.paid)) && !cancelled.has('money');
  if (mentionsMoney) {
    const advIdx = findIndex(tokens, [...KW.advance, ...KW.paid]);
    let amt = numberNear(tokens, advIdx, 4, true);
    if (amt === null || amt <= 12) {
      const big = hardNumbers(tokens).filter((n) => n > 12);
      amt = big.length ? big[big.length - 1] : null;
    }
    advance = amt || 0;
  }

  if (day !== null || overtime || advance) {
    // Money only, no day mentioned = a payment, not a work day.
    const intent = day === null && !overtime ? ('payment' as const) : ('daily_entry' as const);
    return { ...result, intent, day, overtime_hours: overtime, advance };
  }

  return result;
}

// Closest known maistry name by sound, for "Did you mean Murugan?"
export function matchKnownMaistry(text: string, names: string[] = []): string | null {
  if (!names || !names.length) return null;
  const words: string[] = (text.match(ORIGINAL_WORD) || []).filter((w) => w.length > 2);
  let best: string | null = null;
  let bestScore = 0;
  for (const name of names) {
    const target = soundKey(name);
    for (const w of words) {
      const s = similarity(soundKey(w), target);
      if (s > bestScore) { bestScore = s; best = name; }
    }
  }
  return bestScore >= 0.6 ? best : null;
}

// Rough phonetic key for romanised Indian names: Murugan ~ Murukan ~ Muruhan.
export function soundKey(w: string) {
  return String(w).toLowerCase()
    .replace(/[^a-z]/g, '')
    .replace(/(.)\1+/g, '$1')
    .replace(/[kgh]/g, 'k')
    .replace(/[td]h?/g, 't')
    .replace(/[bp]h?/g, 'p')
    .replace(/[szc]h?/g, 's')
    .replace(/[aeiou]+/g, (m) => m[0]);
}

function similarity(a: string, b: string) {
  if (!a || !b) return 0;
  const d = levenshtein(a, b);
  return 1 - d / Math.max(a.length, b.length);
}

function levenshtein(a: string, b: string) {
  const m = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) m[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return m[a.length][b.length];
}

// ---------- The maistry's confirmation ----------

export type RateCheck = 'matches' | 'differs' | 'unheard';

/**
 * Did the words in the maistry's clip state the agreed daily rate?
 *
 * This reads words, never the voice: it says nothing about who was speaking.
 * Anything doubtful - no figure, or the right figure with a "not" - is 'unheard',
 * so a recording only counts as confirmation when it plainly says the rate.
 */
export function checkSpokenRate(transcript: string, rate: number): RateCheck {
  const tokens = tokenize(transcript);
  const figures = tokens.map(numVal).filter((n): n is number => n !== null && n >= 100);
  if (!figures.length) return 'unheard';
  if (figures.some((n) => n !== rate)) return 'differs';
  return tokens.some((t) => typeof t === 'string' && NEG.includes(t)) ? 'unheard' : 'matches';
}

// ---------- Sanity checks ----------

export function warnings(
  entry: Pick<ParseResult, 'intent' | 'day' | 'rate' | 'overtime_hours' | 'advance'>,
  job: { rate: number } | null,
  due?: number,
): Warning[] {
  const w: Warning[] = [];
  if (entry.intent === 'new_job' && entry.rate !== null && (entry.rate < 300 || entry.rate > 2000)) w.push('rate_unusual');
  if (entry.intent === 'new_job' && entry.rate === null) w.push('rate_missing');
  if (entry.overtime_hours > 6) w.push('overtime_high');
  if (entry.advance && typeof due === 'number' && entry.advance > due + (job ? job.rate : 0)) w.push('advance_exceeds_due');
  if (entry.intent === 'daily_entry' && entry.day === null) w.push('day_missing');
  return w;
}
