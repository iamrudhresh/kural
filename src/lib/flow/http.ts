// The Flow API is called from other origins: the Chrome side panel today, other
// channels (WhatsApp, a phone line) later. It holds no user data and no secrets,
// so it is open to any origin; every route is stateless.

import {
  CHANNELS, CONNECTORS, DEFAULT_INSTALLED, DEFAULT_PROFILE, answer, libraryFile, libraryMetas, loadLibrarySkill, runTurn,
} from '@kural/skills';
import type { Lang, PageField, Profile } from '@kural/skills';

export const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { ...CORS, 'Cache-Control': 'no-store' } });
}

export function preflight() {
  return new Response(null, { status: 204, headers: CORS });
}

/** Level 1: every skill's header, its digest, and the connector and channel catalogue. */
export function catalogue() {
  const metas = libraryMetas();
  return {
    skills: metas.map((m) => ({ ...m, sha256: libraryFile(m.id)?.sha256 })),
    defaultInstalled: DEFAULT_INSTALLED,
    connectors: CONNECTORS,
    channels: CHANNELS,
  };
}

/** Level 2: one skill's full body, and its file as written. */
export function skillDetail(id: string) {
  const meta = libraryMetas().find((m) => m.id === id);
  if (!meta) return null;
  const file = libraryFile(id);
  return { skill: loadLibrarySkill(id), file: file?.file, sha256: file?.sha256, text: file?.text };
}

const LANGS: Lang[] = ['ta', 'hi', 'en'];
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

function profileFrom(v: unknown): Profile {
  const p = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  return {
    ...DEFAULT_PROFILE,
    name: str(p.name, 40),
    place: str(p.place, 60),
    business: str(p.business, 60),
    readbackLang: LANGS.includes(p.readbackLang as Lang) ? (p.readbackLang as Lang) : DEFAULT_PROFILE.readbackLang,
    honorific: p.honorific === 'friendly' ? 'friendly' : 'respect',
    codeMix: p.codeMix === undefined ? DEFAULT_PROFILE.codeMix : p.codeMix === true,
    length: p.length === 'short' ? 'short' : 'full',
    names: Array.isArray(p.names) ? p.names.slice(0, 200).map((n) => str(n, 40)).filter(Boolean) : [],
    ...(str(p.gstin, 15) ? { gstin: str(p.gstin, 15) } : {}),
  };
}

function fieldsFrom(v: unknown): PageField[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v.slice(0, 40).map((f, i) => {
    const o = f && typeof f === 'object' ? (f as Record<string, unknown>) : {};
    const field: PageField = { ref: str(o.ref, 80) || `f${i}`, label: str(o.label, 120), kind: str(o.kind, 20) || 'text' };
    if (Array.isArray(o.options)) field.options = o.options.slice(0, 60).map((x) => str(x, 80));
    if (o.required === true) field.required = true;
    return field;
  });
}

/** One stateless turn. The caller keeps the read-back and performs the connectors after yes. */
export function turn(body: Record<string, unknown>) {
  const text = str(body.text, 500).trim();
  if (!text) return { error: 'Send {"text": "..."}' } as const;
  if (body.reply === true) return { answer: answer(text) };
  const ids = Array.isArray(body.installed) ? new Set(body.installed.map(String)) : new Set(DEFAULT_INSTALLED);
  const installed = libraryMetas().filter((m) => ids.has(m.id));
  return runTurn({
    text,
    installed,
    load: loadLibrarySkill,
    profile: profileFrom(body.profile),
    channel: str(body.channel, 20) || 'web',
    context: { url: str(body.url, 500) || undefined, pageFields: fieldsFrom(body.pageFields), pinned: str(body.pinned, 60) || undefined },
    names: Array.isArray(body.names) ? body.names.slice(0, 200).map((n) => str(n, 40)) : [],
  });
}
