// The skill library that ships with the app, and the two levels of loading.
//
// Level 1, headers: every skill's frontmatter, parsed once. This is all the store
// and the router ever read.
// Level 2, bodies: the fields, read-back and examples, parsed the first time the
// router chooses that skill, then cached.

import { LIBRARY } from './library.generated.ts';
import { loadSkill, readSkillMeta } from './skill-file.ts';
import type { Skill, SkillMeta, Track } from './types.ts';

/** Installed on a new phone: the Small Business pack plus the any-form skill. */
export const DEFAULT_INSTALLED = ['khata', 'sale-bill', 'gst-invoice', 'wage-witness', 'any-form'];

let headers: SkillMeta[] | null = null;
const bodies = new Map<string, Skill>();
let bodyLoads = 0;

export function libraryMetas(): SkillMeta[] {
  if (!headers) headers = LIBRARY.map((f) => readSkillMeta(f.text, true));
  return headers;
}

export function libraryFile(id: string) {
  const i = libraryMetas().findIndex((m) => m.id === id);
  return i >= 0 ? LIBRARY[i] : undefined;
}

export function loadLibrarySkill(id: string): Skill {
  const cached = bodies.get(id);
  if (cached) return cached;
  const file = libraryFile(id);
  if (!file) throw new Error(`No skill "${id}" in the library`);
  const skill = loadSkill(file.text, true);
  bodies.set(id, skill);
  bodyLoads++;
  return skill;
}

/** For the trace and for tests: how many bodies have been parsed so far. */
export function bodiesLoaded(): { count: number; ids: string[] } {
  return { count: bodyLoads, ids: [...bodies.keys()] };
}

export const TRACK_NAMES: Record<Track, { en: string; ta: string; hi: string; pack: string }> = {
  'small-business': { en: 'Small business', ta: 'சிறு வணிகம்', hi: 'छोटा व्यापार', pack: 'Flow for Small Business' },
  civic: { en: 'Civic services', ta: 'குடிமைச் சேவைகள்', hi: 'नागरिक सेवाएँ', pack: 'Flow for Civic' },
  healthcare: { en: 'Healthcare', ta: 'சுகாதாரம்', hi: 'स्वास्थ्य', pack: 'Flow for Health' },
  education: { en: 'Education', ta: 'கல்வி', hi: 'शिक्षा', pack: 'Flow for Education' },
  everyday: { en: 'Everyday access', ta: 'அன்றாட அணுகல்', hi: 'रोज़मर्रा की पहुँच', pack: 'Flow for Everyone' },
};
