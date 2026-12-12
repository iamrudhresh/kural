// One turn of the platform: channel -> instructions -> skill -> connectors -> proof.
// Pure: no storage, no network. The app performs the connector actions after the
// speaker says yes; this only decides what would happen and explains why.

import { parse } from '@kural/core';
import { CHANNELS, connector } from './catalog.ts';
import { extract } from './extract.ts';
import { ruleOf } from './gst.ts';
import { extractPage, pageSkill, type PageField } from './page.ts';
import { askFor, pick, readBack } from './readback.ts';
import { route, type Route, type RouteContext } from './router.ts';
import type { Extraction, Lang, Profile, Skill, SkillMeta, TraceStep, Value } from './types.ts';

export interface RunInput {
  text: string;
  installed: SkillMeta[];
  /** Loads a skill's body on demand. Called at most once per turn. */
  load: (id: string) => Skill;
  profile: Profile;
  channel: string;
  context?: Omit<RouteContext, 'pageFields'> & { pageFields?: PageField[] };
  names?: string[];
  now?: Date;
  /**
   * App connectors the user has connected. Built-in connectors always run; an app
   * runs only if the skill names it and the user connected it. Unset (the stateless
   * API): the apps that are on by default.
   */
  connected?: string[];
}

/** ready: read back, waiting for yes. query: a question the app answers from its records. */
export type RunStatus = 'ready' | 'query' | 'ask' | 'choose' | 'none';

export interface RunResult {
  status: RunStatus;
  skill: SkillMeta | null;
  route: Route;
  values: Record<string, Value>;
  sources: Record<string, string>;
  /** What the speaker hears: the read-back, or a question. */
  say: string;
  sayLang: Lang;
  /** For the 'kural' engine: what Kural Saatchi understood, to hand the sentence over. */
  kural?: { intent: string };
  connectors: string[];
  trace: TraceStep[];
  /** Progressive disclosure, made visible: how much was read to answer. */
  loaded: { headers: number; bodies: string[] };
}

const NONE: Record<Lang, string> = {
  en: 'I did not catch which task this is. Say it again, or pick a skill.',
  ta: 'இது எந்த வேலை என்று புரியவில்லை. மீண்டும் சொல்லுங்கள், அல்லது ஒரு skill-ஐ தேர்ந்தெடுங்கள்.',
  hi: 'समझ नहीं आया कि यह कौन सा काम है। फिर से बोलिए, या कोई skill चुनिए।',
};
/** A rupee amount in any of the ways people say or write it. */
const MONEY = /₹|\brs\.?(?=\s|\d|$)|\brupe(?:es?|e)\b|\brupay[ae]?\b|ரூபாய்|ரூ\.|रुपय[ेा]|रुपए|रु\./i;

const CHOOSE: Record<Lang, string> = {
  en: 'This could be more than one task. Which one?',
  ta: 'இது ஒன்றுக்கு மேற்பட்ட வேலையாக இருக்கலாம். எது?',
  hi: 'यह एक से ज़्यादा काम हो सकता है। कौन सा?',
};

function kuralValues(text: string, names: string[]): { values: Record<string, Value>; intent: string } {
  const r = parse(text, { maistries: names });
  const values: Record<string, Value> = {};
  if (r.day !== null) values.day = r.day === 1 ? 'full' : r.day === 0.5 ? 'half' : 'none';
  if (r.advance) values.advance = r.advance;
  if (r.overtime_hours) values.overtime = r.overtime_hours;
  if (r.rate) values.rate = r.rate;
  if (r.maistry) values.maistry = r.maistry;
  if (r.site) values.site = r.site;
  return { values, intent: r.intent };
}

/**
 * Fills a skill's computed fields (tax, totals) from the heard ones, by code-reviewed
 * rule. Only once nothing is missing: a half-heard invoice gets a question, not a total.
 */
export function computeFields(skill: Skill, extraction: Extraction): void {
  if (extraction.missing.length) return;
  const outputs = new Map<string, Record<string, number> | null>();
  for (const f of skill.fields.filter((x) => x.from === 'computed' && x.rule)) {
    const r = ruleOf(f.rule as string);
    if (!r) continue;
    if (!outputs.has(r.name)) outputs.set(r.name, r.rule.run(extraction.values));
    const v = outputs.get(r.name)?.[r.output];
    if (v === undefined) continue;
    extraction.values[f.key] = v;
    extraction.sources[f.key] = r.rule.why(extraction.values);
  }
}

export function describeProfile(p: Profile): string {
  const lang = { ta: 'Tamil', hi: 'Hindi', en: 'English' }[p.readbackLang];
  const parts = [
    `read-back in ${lang}${p.codeMix && p.readbackLang !== 'en' ? ' mixed with English' : ''}`,
    p.honorific === 'respect' ? 'respectful (neenga / aap)' : 'friendly (nee / tum)',
    p.length === 'short' ? 'short' : 'full sentences',
  ];
  if (p.name) parts.push(`calls you ${p.name}`);
  if (p.names.length) parts.push(`${p.names.length} names it spells your way`);
  return parts.join(', ');
}

export function runTurn(input: RunInput): RunResult {
  const { text, installed, profile } = input;
  const names = [...new Set([...(input.names ?? []), ...profile.names])];
  const lang = profile.readbackLang;
  const channel = CHANNELS.find((c) => c.id === input.channel);
  const trace: TraceStep[] = [
    {
      layer: 'channel',
      title: channel?.name ?? input.channel,
      detail: `Heard: "${text.trim()}"${input.context?.url ? ` on ${input.context.url}` : ''}`,
    },
    { layer: 'instructions', title: 'Your instructions', detail: describeProfile(profile) },
  ];
  const context: RouteContext = { ...input.context, pageFields: input.context?.pageFields?.length };
  const r = route(text, installed, context);
  const base = {
    route: r, values: {}, sources: {}, connectors: [] as string[], sayLang: lang,
    loaded: { headers: installed.length, bodies: [] as string[] },
  };

  // No trigger word, but money was said ("Ravi 2 kilo dal 260 rupees"): rather than give up,
  // offer the installed shop skills that write money down, and let the person pick. Nothing
  // is guessed: the pick is theirs, and the read-back and yes still follow.
  if (!r.chosen && !r.candidates.length && MONEY.test(text)) {
    // Everyday tasks first: a GST invoice is normally asked for by name ("GST bill").
    const offer = installed
      .filter((m) => m.track === 'small-business' && m.engine === 'fields')
      .sort((a, b) => Number(a.id === 'gst-invoice') - Number(b.id === 'gst-invoice'));
    if (offer.length) {
      r.candidates = offer.map((meta) => ({ meta, score: 0, reasons: ['a rupee amount was said'] }));
      r.ambiguous = true;
    }
  }

  if (!r.chosen) {
    const ambiguous = r.ambiguous;
    const byMoney = ambiguous && r.candidates.every((c) => c.score === 0);
    trace.push(byMoney ? {
      layer: 'skill',
      title: 'Money was said, but not which task',
      detail: `Read the ${installed.length} installed skill headers; no trigger word was said, but a rupee amount was. Asking which: ${r.candidates.slice(0, 3).map((c) => c.meta.name).join(' / ')}. No skill body was loaded, nothing was guessed.`,
    } : {
      layer: 'skill',
      title: ambiguous ? 'Two skills fit equally' : 'No skill matched',
      detail: `Read the ${installed.length} installed skill headers; ${ambiguous
        ? `tied: ${r.candidates.slice(0, 2).map((c) => c.meta.name).join(' / ')}`
        : 'none of their trigger words were said'}. No skill body was loaded.`,
    });
    return { ...base, status: ambiguous ? 'choose' : 'none', skill: null, say: (ambiguous ? CHOOSE : NONE)[lang], trace };
  }

  const meta = r.chosen.meta;
  let skill: Skill;
  let extraction: Extraction;
  let kural: RunResult['kural'];
  if (meta.engine === 'page') {
    skill = pageSkill(input.context?.pageFields ?? [], meta);
    extraction = extractPage(skill, text, { names, now: input.now });
  } else {
    skill = input.load(meta.id);
    if (meta.engine === 'kural') {
      const k = kuralValues(text, names);
      kural = { intent: k.intent };
      const missing = k.intent === 'unknown' ? skill.fields.filter((f) => f.required) : [];
      extraction = { values: k.values, sources: Object.fromEntries(Object.keys(k.values).map((x) => [x, "Kural Saatchi's wage parser"])), missing };
    } else {
      extraction = extract(skill, text, { names, now: input.now });
      computeFields(skill, extraction);
    }
  }
  base.loaded.bodies.push(meta.id);
  trace.push({
    layer: 'skill',
    title: `${meta.name} · ${meta.pack}`,
    detail: `Chosen because ${r.chosen.reasons.join('; ')}. Loaded its body (${skill.fields.length} fields); the other ${installed.length - 1} skills stayed as headers.`,
  });

  const connectors = meta.connectors.filter((id) => {
    const c = connector(id);
    if (!c || c.status !== 'built') return false;
    if (c.kind === 'built-in') return true;
    return input.connected ? input.connected.includes(id) : !!c.defaultOn;
  });
  const notConnected = meta.connectors
    .filter((id) => !connectors.includes(id) && connector(id)?.kind === 'app')
    .map((id) => connector(id)?.name ?? id);
  const query = skill.fields.some((f) =>
    f.type === 'choice' && f.options?.some((o) => o.query && o.value === extraction.values[f.key]));
  if (query && !extraction.missing.length) {
    trace.push({
      layer: 'connector',
      title: connectors.map((id) => connector(id)?.name ?? id).join(', ') || 'Nowhere yet',
      detail: 'A question, not a record: answered from what is already saved. Nothing new is written.',
    });
    trace.push({ layer: 'proof', title: 'Nothing to confirm', detail: 'Questions change nothing, so no read-back is needed.' });
    return {
      ...base, status: 'query', skill: meta, values: extraction.values, sources: extraction.sources,
      say: '', sayLang: lang, kural, connectors, trace,
    };
  }
  const say = extraction.missing.length
    ? askFor(extraction.missing[0], profile)
    : readBack(skill, extraction.values, profile);
  const sayText = typeof say === 'string' ? say : say.text;
  const sayLang = typeof say === 'string' ? lang : say.lang;
  const status: RunStatus = extraction.missing.length ? 'ask' : 'ready';

  trace.push({
    layer: 'connector',
    title: connectors.map((id) => connector(id)?.name ?? id).join(', ') || 'Nowhere yet',
    detail: status === 'ready'
      ? `Only after your yes.${notConnected.length ? ` Not connected: ${notConnected.join(', ')}.` : ''}`
      : `Waiting for ${pick(extraction.missing[0].label, 'en').toLowerCase()} before anything runs.`,
  });
  trace.push({
    layer: 'proof',
    title: meta.proof === 'seal' ? 'Read back, yes, then sealed' : 'Read back, then yes',
    detail: status === 'ready'
      ? `Nothing happens until you hear "${sayText}" and say yes.${meta.proof === 'seal' ? ' Then the record is signed on this phone and chained.' : ''}`
      : 'Asking a question first; nothing is saved.',
  });

  return {
    ...base,
    status,
    skill: meta,
    values: extraction.values,
    sources: extraction.sources,
    say: sayText,
    sayLang,
    kural,
    connectors,
    trace,
  };
}

// Yes and no, as people say them. Checked on short replies only.
const YES = ['yes', 'yeah', 'yep', 'ok', 'okay', 'save', 'correct', 'right', 'sure', 'aama', 'aamaa', 'aam', 'seri', 'sari',
  'haan', 'ha', 'han', 'ji', 'theek', 'thik', 'bilkul', 'ஆமா', 'ஆமாம்', 'சரி', 'ஓகே', 'हाँ', 'हां', 'जी', 'ठीक',
  // Spoken Tamil adds a polite -ங்க, and recognisers write it both ways.
  'aamaanga', 'aamanga', 'seringa', 'saringa', 'ஆம்', 'ஆமாங்க', 'சரிங்க', 'हा'];
const NO = ['no', 'nope', 'wrong', 'cancel', 'illa', 'illai', 'venam', 'vendam', 'nahi', 'nahin', 'mat', 'galat',
  'இல்லை', 'இல்ல', 'வேண்டாம்', 'नहीं', 'ना', 'गलत', 'illanga', 'vendaanga', 'இல்லங்க', 'வேண்டாங்க'];

export function answer(text: string): 'yes' | 'no' | null {
  const words = String(text || '').toLowerCase().replace(/[.,!?।]/g, ' ').split(/\s+/).filter(Boolean);
  if (!words.length || words.length > 4) return null;
  if (words.some((w) => NO.includes(w))) return 'no';
  if (words.some((w) => YES.includes(w))) return 'yes';
  return null;
}
