// The Skill Studio: check a skill someone just wrote, the way the library's own
// skills are checked before they ship. A skill that fails its own examples is not
// installed. Pure: no storage, no network.

import { DEFAULT_PROFILE } from './readback.ts';
import { libraryMetas, loadLibrarySkill } from './registry.ts';
import { runTurn } from './run.ts';
import { SkillError, loadSkill } from './skill-file.ts';
import { YamlError } from './yaml.ts';
import type { Lang, Skill, SkillMeta, Value } from './types.ts';

export interface ExampleResult {
  say: string;
  lang: Lang;
  /** The skill the sentence routed to among everything installed, or null. */
  routedTo: string | null;
  readback: string;
  pass: boolean;
  /** Fields whose value differs from what the example expects. */
  wrong: { key: string; expected: string | number | null; got: Value | undefined }[];
}

export type StudioCheck =
  | { ok: false; error: string; line?: number }
  | { ok: true; skill: Skill; examples: ExampleResult[]; allPass: boolean; warnings: string[] };

/** Parses, validates, and runs the file's examples alongside the installed skills. */
export function checkSkill(text: string, others: SkillMeta[] = libraryMetas(), now = new Date()): StudioCheck {
  let skill: Skill;
  try {
    skill = loadSkill(text, false);
  } catch (e) {
    if (e instanceof YamlError || e instanceof SkillError) {
      const line = /line (\d+)/.exec(e.message)?.[1];
      return { ok: false, error: e.message, line: line ? Number(line) : undefined };
    }
    throw e;
  }
  const id = skill.meta.id;
  if (others.some((m) => m.id === id && m.builtin)) {
    return { ok: false, error: `"${id}" is already a built-in skill. Give yours another id.` };
  }
  const warnings: string[] = [];
  if (skill.examples.length < 2) warnings.push('Add at least two examples: they are how this skill is tested.');
  if (!skill.meta.triggers.phrases.length && !skill.meta.triggers.strong.length) warnings.push('No trigger phrases: Flow will only use this skill when it is pinned.');
  if (!skill.readback.en) warnings.push('No English read-back: people reading back in English will hear field names.');

  const installed = [...others.filter((m) => m.id !== id), skill.meta];
  const load = (sid: string) => (sid === id ? skill : loadLibrarySkill(sid));
  const examples = skill.examples.map((ex): ExampleResult => {
    const lang = ex.lang ?? 'en';
    const r = runTurn({ text: ex.say, installed, load, profile: { ...DEFAULT_PROFILE, readbackLang: lang }, channel: 'studio', now });
    const wrong = Object.entries(ex.expect)
      .filter(([k, v]) => (v === null ? r.values[k] !== undefined : r.values[k] !== v))
      .map(([key, expected]) => ({ key, expected, got: r.values[key] }));
    const routedTo = r.skill?.id ?? null;
    return { say: ex.say, lang, routedTo, readback: r.say, pass: routedTo === id && wrong.length === 0, wrong };
  });
  return { ok: true, skill, examples, allPass: examples.length > 0 && examples.every((e) => e.pass), warnings };
}

/** A small-business skill to start from: a tailor's order book. */
export const STUDIO_TEMPLATE = `---
id: tailor-order
name: Tailor order
pack: Flow for Small Business
track: small-business
version: 0.1.0
author: You
description: A tailor notes who ordered what, the price and the day it is ready, by voice.
languages: [ta, hi, en]
triggers:
  phrases: [stitch, stitching, tailor, thaika, thaikka, silai, silwana, blouse, kurta, ready]
  strong: [stitch, stitching, thaika, silai]
  urls: []
connectors: [whatsapp-share, csv-export]
permissions: [Keeps orders on this phone]
proof: confirm
engine: fields
---

# Tailor order

One sentence at the counter: the customer, the garment, the price and the day.

\`\`\`yaml fields
- key: customer
  type: person
  required: true
  label: {en: Customer, ta: வாடிக்கையாளர், hi: ग्राहक}
  ask: {en: "Whose order is it?", ta: "யாருடைய order?", hi: "किसका order है?"}
- key: garment
  type: choice
  required: true
  label: {en: Garment, ta: உடை, hi: कपड़ा}
  options:
    - value: blouse
      label: {en: blouse, ta: ரவிக்கை, hi: ब्लाउज़}
      words: [blouse, ravikkai, ரவிக்கை, ब्लाउज़]
    - value: kurta
      label: {en: kurta, ta: குர்தா, hi: कुर्ता}
      words: [kurta, churidar, salwar, कुर्ता]
    - value: shirt
      label: {en: shirt, ta: சட்டை, hi: कमीज़}
      words: [shirt, sattai, kameez, சட்டை, कमीज़]
- key: amount
  type: money
  required: true
  min: 1
  max: 100000
  label: {en: Price, ta: விலை, hi: दाम}
  ask: {en: "What is the price?", ta: "விலை எவ்வளவு?", hi: "कितने का है?"}
- key: ready
  type: date
  label: {en: Ready on, ta: தயார், hi: तैयार}
  aliases: [ready, tayaar, thayaar]
\`\`\`

\`\`\`yaml readback
en: "{customer}: {garment}, {amount}[, ready {ready}]."
ta: "{customer}: {garment}, {amount}[, {ready} தயார்]."
hi: "{customer}: {garment}, {amount}[, {ready} तक तैयार]."
\`\`\`

\`\`\`yaml examples
- say: "Lakshmi blouse stitching, 450 rupees, ready Saturday"
  expect: {customer: Lakshmi, garment: blouse, amount: 450}
- say: "Ramesh kurta silai 800 rupaye"
  lang: hi
  expect: {customer: Ramesh, garment: kurta, amount: 800}
\`\`\`
`;
