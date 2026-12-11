// The 'page' engine: a skill built on the fly from the form that is open.
//
// Any web form becomes fillable by voice without anyone writing a skill for it.
// Each field's type is guessed from its input type and its label; the speaker can
// also name fields aloud ("name Murugan, phone 98412 34567, complaint ...") and the
// words after each spoken label go to that field.

import { tokenize } from '@kural/core';
import { cueMatches, extract, prepare, type ExtractOptions } from './extract.ts';
import type { Extraction, FieldSpec, FieldType, Skill, SkillMeta, Value } from './types.ts';

/** What a channel reports about one field of the open form. */
export interface PageField {
  /** A stable handle the channel uses to fill it back (element id, name or index). */
  ref: string;
  label: string;
  /** HTML input type, or 'select' / 'textarea' / 'radio'. */
  kind: string;
  options?: string[];
  required?: boolean;
}

const GUESS: [RegExp, FieldType][] = [
  [/phone|mobile|contact no|whatsapp|கைபேசி|தொலைபேசி|फ़ोन|फोन|मोबाइल/i, 'phone'],
  [/amount|rupees|₹|price|fee|cost|total|தொகை|रकम|राशि/i, 'money'],
  [/\bdate\b|when|since|தேதி|तारीख/i, 'date'],
  [/\bage\b|years|வயது|उम्र/i, 'number'],
  [/name|பெயர்|नाम/i, 'person'],
];

export function guessType(f: PageField): FieldType {
  if (f.kind === 'tel') return 'phone';
  if (f.kind === 'date') return 'date';
  if (f.kind === 'select' || f.kind === 'radio') return 'choice';
  for (const [re, type] of GUESS) if (re.test(f.label)) return f.kind === 'number' && type === 'person' ? 'number' : type;
  if (f.kind === 'number') return 'number';
  return 'text';
}

const GENERIC = new Set(['your', 'the', 'please', 'enter', 'of', 'select', 'choose', 'type', 'number', 'no', 'details', 'full']);

/** A label as a person would read it: "Full name *" -> "Full name". */
export function cleanLabel(label: string): string {
  return label.replace(/[*:]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Spoken handles for a label: "Mobile number" -> ["mobile number", "mobile"]. */
export function labelWords(label: string): string[] {
  const clean = cleanLabel(label).toLowerCase().replace(/[()?]/g, ' ').replace(/\s+/g, ' ').trim();
  const words = clean.split(' ').filter((w) => w.length > 1);
  const out = new Set<string>();
  if (words.length > 1) out.add(words.slice(-2).join(' '));
  for (const w of words) if (w.length > 2 && !GENERIC.has(w)) out.add(w);
  return [...out];
}

export function pageSkill(fields: PageField[], meta: SkillMeta): Skill {
  const specs: FieldSpec[] = fields.map((f, i) => {
    const type = guessType(f);
    const spec: FieldSpec = {
      key: `f${i}`,
      type,
      label: { en: cleanLabel(f.label) || `Field ${i + 1}` },
      required: Boolean(f.required),
      aliases: labelWords(f.label),
    };
    if (type === 'choice') {
      spec.options = (f.options ?? []).filter(Boolean).map((o) => ({
        value: o,
        label: { en: o },
        words: [o.toLowerCase(), ...o.toLowerCase().split(/\s+/).filter((w) => w.length > 3)],
      }));
      if (!spec.options.length) spec.type = 'text';
    }
    if (type === 'text') spec.from = 'remainder';
    return spec;
  });
  return { meta, fields: specs, readback: {}, examples: [], notes: 'Built from the open form.' };
}

/**
 * Splits "name Murugan phone 98412 34567 complaint water leak" at spoken labels.
 * Returns the words said after each label, keyed by field.
 */
export function spokenSegments(text: string, skill: Skill): Record<string, string> {
  const raw = prepare(text).split(/\s+/).filter(Boolean);
  const marks: { at: number; len: number; key: string }[] = [];
  for (const f of skill.fields) {
    for (const alias of f.aliases ?? []) {
      const parts = alias.split(' ');
      for (let i = 0; i + parts.length <= raw.length; i++) {
        const ok = parts.every((p, k) => cueMatches(raw[i + k].toLowerCase().replace(/[,.:;]/g, ''), p));
        if (ok && !marks.some((m) => m.key === f.key)) { marks.push({ at: i, len: parts.length, key: f.key }); break; }
      }
    }
  }
  marks.sort((a, b) => a.at - b.at);
  const out: Record<string, string> = {};
  marks.forEach((m, j) => {
    const end = j + 1 < marks.length ? marks[j + 1].at : raw.length;
    const said = raw.slice(m.at + m.len, end).join(' ').replace(/^[,.:;\s-]+|[,.;\s]+$/g, '');
    if (said) out[m.key] = said;
  });
  return out;
}

/** Extraction for an open form: spoken labels first, then the typed extractor for the rest. */
export function extractPage(skill: Skill, text: string, options: ExtractOptions = {}): Extraction {
  const segments = spokenSegments(text, skill);
  const values: Record<string, Value> = {};
  const sources: Record<string, string> = {};
  for (const f of skill.fields) {
    const said = segments[f.key];
    if (said === undefined) continue;
    // A name said right after its box name is the whole name, not just the first word.
    const one = f.type === 'person'
      ? { values: { [f.key]: said.split(' ').slice(0, 4).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') } }
      : extract({ ...skill, fields: [{ ...f, required: false, from: 'sentence' }] }, said, options);
    let v: Value | undefined = one.values[f.key];
    if (v === undefined && f.type === 'choice') {
      const word = tokenize(said).map(String)[0];
      const opt = f.options?.find((o) => o.value.toLowerCase().startsWith(word ?? ''));
      if (opt) v = opt.value;
    }
    if (v !== undefined) {
      values[f.key] = v;
      sources[f.key] = `said after "${(f.aliases ?? [])[0] ?? f.key}"`;
    }
  }
  // When the speaker named fields aloud, the words after each name belong to that box.
  // Boxes they did not name are only filled by words-not-numbers (a choice or a day),
  // and only from what is left: "mobile 98412 34567" must not also become the age.
  const named = Object.keys(segments).length > 0;
  const rest = skill.fields.filter((f) => values[f.key] === undefined && (!named || f.type === 'choice' || f.type === 'date'));
  let leftover = text;
  if (named) for (const said of Object.values(segments)) leftover = leftover.replace(said, ' ');
  if (rest.length && leftover.trim()) {
    const other = extract({ ...skill, fields: rest }, leftover, options);
    Object.assign(values, other.values);
    Object.assign(sources, other.sources);
  }
  const missing = skill.fields.filter((f) => f.required && values[f.key] === undefined);
  return { values, sources, missing };
}
