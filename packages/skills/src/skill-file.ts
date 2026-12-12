// Reading a .skill.md file: frontmatter first, body only on demand.

import { parseYaml, type YamlValue } from './yaml.ts';
import { RULES, ruleOf } from './gst.ts';
import type {
  ChoiceOption, FieldSpec, FieldType, Lang, Localised, Skill, SkillExample, SkillMeta, Track,
} from './types.ts';
import { TRACKS } from './types.ts';

export class SkillError extends Error {}

const FIELD_TYPES: readonly FieldType[] = ['person', 'money', 'quantity', 'number', 'choice', 'date', 'phone', 'text'];
const LANGS: readonly Lang[] = ['ta', 'hi', 'en'];

/** Splits a skill file into its frontmatter text and its Markdown body. */
export function splitSkillFile(text: string): { front: string; body: string } {
  const src = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const m = src.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new SkillError('A skill file starts with a --- frontmatter block');
  return { front: m[1], body: m[2] };
}

type Obj = { [key: string]: YamlValue };
const isObj = (v: YamlValue | undefined): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

function str(o: Obj, key: string, where: string, fallback?: string): string {
  const v = o[key];
  if (v === undefined || v === null) {
    if (fallback !== undefined) return fallback;
    throw new SkillError(`${where}: "${key}" is required`);
  }
  if (typeof v !== 'string' && typeof v !== 'number') throw new SkillError(`${where}: "${key}" must be text`);
  return String(v);
}

function list(o: Obj, key: string, where: string): string[] {
  const v = o[key];
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new SkillError(`${where}: "${key}" must be a list`);
  return v.map((x) => String(x));
}

function localised(v: YamlValue | undefined, where: string): Localised {
  if (typeof v === 'string') return { en: v };
  if (!isObj(v) || typeof v.en !== 'string') throw new SkillError(`${where}: needs at least an "en" text`);
  const out: Localised = { en: v.en };
  if (typeof v.ta === 'string') out.ta = v.ta;
  if (typeof v.hi === 'string') out.hi = v.hi;
  if (typeof v.ta_mix === 'string') out.ta_mix = v.ta_mix;
  if (typeof v.hi_mix === 'string') out.hi_mix = v.hi_mix;
  return out;
}

/** The always-loaded half. Cheap, and enough for the store and the router. */
export function readSkillMeta(text: string, builtin = true): SkillMeta {
  const { front } = splitSkillFile(text);
  const y = parseYaml(front);
  if (!isObj(y)) throw new SkillError('Frontmatter must be a map of keys');
  const id = str(y, 'id', 'skill');
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) throw new SkillError(`skill id "${id}" must be lowercase words joined by -`);
  const where = `skill ${id}`;
  const track = str(y, 'track', where) as Track;
  if (!TRACKS.includes(track)) throw new SkillError(`${where}: track must be one of ${TRACKS.join(', ')}`);
  const languages = list(y, 'languages', where) as Lang[];
  if (!languages.length || languages.some((l) => !LANGS.includes(l))) throw new SkillError(`${where}: languages must list ta, hi or en`);
  const triggers = isObj(y.triggers) ? y.triggers : {};
  const proof = str(y, 'proof', where, 'confirm');
  if (proof !== 'confirm' && proof !== 'seal') throw new SkillError(`${where}: proof must be confirm or seal`);
  const engine = str(y, 'engine', where, 'fields');
  if (engine !== 'fields' && engine !== 'kural' && engine !== 'page') throw new SkillError(`${where}: engine must be fields, kural or page`);
  return {
    id,
    name: str(y, 'name', where),
    pack: str(y, 'pack', where),
    track,
    version: str(y, 'version', where),
    author: str(y, 'author', where),
    description: str(y, 'description', where),
    languages,
    triggers: { phrases: list(triggers, 'phrases', where), strong: list(triggers, 'strong', where), urls: list(triggers, 'urls', where) },
    connectors: list(y, 'connectors', where),
    permissions: list(y, 'permissions', where),
    proof,
    engine,
    builtin,
  };
}

/** Pulls the fenced ```yaml <name> blocks out of the Markdown body. */
function blocks(body: string): { named: Record<string, string>; prose: string } {
  const named: Record<string, string> = {};
  const prose = body.replace(/```ya?ml\s+([a-z]+)\n([\s\S]*?)```/g, (_all, name: string, content: string) => {
    if (named[name] !== undefined) throw new SkillError(`Two "${name}" blocks`);
    named[name] = content;
    return '';
  });
  return { named, prose: prose.replace(/\n{3,}/g, '\n\n').trim() };
}

function field(v: YamlValue, i: number, skillId: string): FieldSpec {
  const where = `skill ${skillId}, field ${i + 1}`;
  if (!isObj(v)) throw new SkillError(`${where}: must be a map`);
  const key = str(v, 'key', where);
  if (!/^[a-z_][a-z0-9_]*$/.test(key)) throw new SkillError(`${where}: key "${key}" must be snake_case`);
  const type = str(v, 'type', `${where} (${key})`) as FieldType;
  if (!FIELD_TYPES.includes(type)) throw new SkillError(`${where}: type must be one of ${FIELD_TYPES.join(', ')}`);
  const spec: FieldSpec = {
    key,
    type,
    label: localised(v.label ?? key, `${where} label`),
    required: v.required === true,
  };
  if (v.ask !== undefined) spec.ask = localised(v.ask, `${where} ask`);
  if (type === 'choice') {
    if (!Array.isArray(v.options) || !v.options.length) throw new SkillError(`${where}: a choice needs options`);
    spec.options = v.options.map((o, j): ChoiceOption => {
      if (!isObj(o)) throw new SkillError(`${where}: option ${j + 1} must be a map`);
      const value = str(o, 'value', `${where} option ${j + 1}`);
      const opt: ChoiceOption = { value, label: localised(o.label ?? value, `${where} option ${value}`), words: list(o, 'words', where) };
      if (o.query === true) opt.query = true;
      return opt;
    });
  }
  if (typeof v.default === 'string' || typeof v.default === 'number') spec.default = v.default;
  if (isObj(v.skip_if)) spec.skipIf = Object.fromEntries(Object.entries(v.skip_if).map(([k, x]) => [k, String(x)]));
  if (v.from === 'sentence' || v.from === 'remainder') spec.from = v.from;
  if (v.from === 'computed') {
    const ref = typeof v.rule === 'string' ? v.rule : '';
    if (!ruleOf(ref)) throw new SkillError(`${where}: a computed field needs a known rule (${Object.entries(RULES).map(([n, r]) => r.outputs.map((o) => `${n}.${o}`).join(', ')).join('; ')})`);
    if (type !== 'money' && type !== 'number') throw new SkillError(`${where}: a computed field must be money or number`);
    if (spec.required) throw new SkillError(`${where}: a computed field is never heard, so it cannot be required`);
    spec.from = 'computed';
    spec.rule = ref;
  }
  if (Array.isArray(v.units)) spec.units = v.units.map(String);
  if (typeof v.min === 'number') spec.min = v.min;
  if (typeof v.max === 'number') spec.max = v.max;
  if (Array.isArray(v.aliases)) spec.aliases = v.aliases.map(String);
  return spec;
}

/** The full skill. Called only once the router has chosen it. */
export function loadSkill(text: string, builtin = true): Skill {
  const meta = readSkillMeta(text, builtin);
  const { body } = splitSkillFile(text);
  const { named, prose } = blocks(body);
  const where = `skill ${meta.id}`;

  let fields: FieldSpec[] = [];
  if (named.fields !== undefined) {
    const y = parseYaml(named.fields);
    if (!Array.isArray(y)) throw new SkillError(`${where}: the fields block must be a list`);
    fields = y.map((f, i) => field(f, i, meta.id));
    const keys = new Set<string>();
    for (const f of fields) {
      if (keys.has(f.key)) throw new SkillError(`${where}: field "${f.key}" appears twice`);
      keys.add(f.key);
    }
    for (const f of fields.filter((x) => x.rule)) {
      const r = ruleOf(f.rule as string);
      const absent = r?.rule.needs.filter((k) => !keys.has(k)) ?? [];
      if (absent.length) throw new SkillError(`${where}: field "${f.key}" uses rule ${f.rule}, which needs field(s) ${absent.join(', ')}`);
    }
    for (const f of fields) {
      for (const k of Object.keys(f.skipIf ?? {})) {
        if (!keys.has(k)) throw new SkillError(`${where}: field "${f.key}" skips on unknown field "${k}"`);
      }
    }
  } else if (meta.engine === 'fields') {
    throw new SkillError(`${where}: needs a \`\`\`yaml fields block`);
  }

  let readback: Skill['readback'] = {};
  if (named.readback !== undefined) {
    const y = parseYaml(named.readback);
    if (!isObj(y) || typeof y.en !== 'string') throw new SkillError(`${where}: readback needs at least "en"`);
    readback = Object.fromEntries(Object.entries(y).map(([k, x]) => [k, String(x)]));
    const keys = new Set(fields.map((f) => f.key));
    for (const tpl of Object.values(readback)) {
      for (const [, k] of (tpl ?? '').matchAll(/\{([a-z_][a-z0-9_]*)\}/g)) {
        if (!keys.has(k) && meta.engine === 'fields') throw new SkillError(`${where}: readback uses unknown field "${k}"`);
      }
    }
  }

  let examples: SkillExample[] = [];
  if (named.examples !== undefined) {
    const y = parseYaml(named.examples);
    if (!Array.isArray(y)) throw new SkillError(`${where}: examples must be a list`);
    examples = y.map((e, i) => {
      if (!isObj(e) || typeof e.say !== 'string' || !isObj(e.expect)) {
        throw new SkillError(`${where}: example ${i + 1} needs "say" and "expect"`);
      }
      const expect: SkillExample['expect'] = {};
      for (const [k, x] of Object.entries(e.expect)) {
        expect[k] = typeof x === 'number' || typeof x === 'string' || x === null ? x : String(x);
      }
      const lang = typeof e.lang === 'string' && LANGS.includes(e.lang as Lang) ? (e.lang as Lang) : undefined;
      return lang ? { say: e.say, lang, expect } : { say: e.say, expect };
    });
  }

  return { meta, fields, readback, examples, notes: prose };
}
