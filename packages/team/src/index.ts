// What a Flow for Business team shares through the cloud, and the one check on it.
//
// The rule this package exists to keep: settings sync, the books do not. A team
// config holds which skills are on, which apps are connected, the read-back
// instructions and custom webhooks. It never holds a khata entry, a bill, an
// amount or a customer's name. The API, the admin panel and the phone all
// validate with cleanConfigPatch() so none of them can store something the
// others would refuse.

import { CONNECTORS, DEFAULT_PROFILE, checkSkill, libraryMetas, validSheetUrl, validVpa } from '@kural/skills';
import type { Lang, Profile } from '@kural/skills';

export type Role = 'owner' | 'staff';

export interface Team {
  id: string;
  name: string;
  createdAt: string;
}

export interface Member {
  id: string;
  teamId: string;
  name: string;
  role: Role;
  joinedAt: string;
  lastSeenAt?: string | null;
}

export interface Invite {
  code: string;
  role: Role;
  expiresAt: string;
}

/** A connector the admin adds: a URL that gets each confirmed entry from the chosen skills. */
export interface Webhook {
  id: string;
  name: string;
  url: string;
  skills: string[];
}

export interface ConnectorSetting {
  on: boolean;
  vpa?: string;
  url?: string;
}

export interface TeamConfig {
  /** Skill id -> on for the team. Missing means the phone's own choice. */
  skills: Record<string, boolean>;
  /** Skill files the admin published to the team. Each passed its own examples. */
  customSkills: string[];
  /** App connector id -> setting. */
  connectors: Record<string, ConnectorSetting>;
  webhooks: Webhook[];
  /** Read-back instructions and the shop's details, shared by everyone in the team. */
  profile: Profile;
}

export interface SyncPayload {
  team: Team;
  member: Member;
  config: TeamConfig;
  version: number;
  updatedAt: string;
}

export interface UsageRow {
  day: string;
  skill: string;
  memberId: string;
  memberName: string;
  count: number;
}

export const LIMITS = { customSkills: 20, webhooks: 10, skillText: 20_000, name: 40 } as const;

const LANGS: readonly Lang[] = ['ta', 'hi', 'en'];
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** A profile from untrusted input: every field bounded, unknown fields dropped. */
export function cleanProfile(v: unknown): Profile {
  const p = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  const gstin = str(p.gstin, 15);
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
    ...(gstin ? { gstin } : {}),
  };
}

export function emptyConfig(): TeamConfig {
  return { skills: {}, customSkills: [], connectors: {}, webhooks: [], profile: { ...DEFAULT_PROFILE } };
}

export function cleanName(v: unknown): string {
  return str(v, LIMITS.name).replace(/\s+/g, ' ');
}

/** Only https, and never a private or local address: the phone posts entries here. */
export function validWebhookUrl(v: string): boolean {
  try {
    const u = new URL(v);
    if (u.protocol !== 'https:' || u.username || u.password) return false;
    const h = u.hostname.toLowerCase();
    return !(h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || /^(\d+\.){3}\d+$/.test(h) || h.includes(':'));
  } catch {
    return false;
  }
}

type Result = { ok: true; config: TeamConfig } | { ok: false; error: string };

/**
 * Applies a partial change to a team config and checks all of it. Any part left
 * out of the patch keeps its current value. Returns the first problem in words a
 * shop owner can act on.
 */
export function cleanConfigPatch(patch: unknown, current: TeamConfig, now = new Date()): Result {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return { ok: false, error: 'Send the settings as an object.' };
  const p = patch as Record<string, unknown>;
  const next: TeamConfig = structuredClone(current);
  const library = libraryMetas();

  if (p.customSkills !== undefined) {
    if (!Array.isArray(p.customSkills) || p.customSkills.length > LIMITS.customSkills) return { ok: false, error: `Up to ${LIMITS.customSkills} custom skills.` };
    const texts: string[] = [];
    const ids = new Set<string>();
    for (const t of p.customSkills) {
      if (typeof t !== 'string' || t.length > LIMITS.skillText) return { ok: false, error: 'A skill file is too long.' };
      const check = checkSkill(t, library, now);
      if (!check.ok) return { ok: false, error: `A skill file has a problem: ${check.error}` };
      if (!check.allPass) return { ok: false, error: `"${check.skill.meta.name}" does not pass its own examples yet.` };
      const id = check.skill.meta.id;
      if (ids.has(id)) return { ok: false, error: `Two skill files use the id "${id}".` };
      ids.add(id);
      texts.push(t);
    }
    next.customSkills = texts;
  }

  const customIds = new Set(next.customSkills.map((t) => checkSkill(t, library, now)).flatMap((c) => (c.ok ? [c.skill.meta.id] : [])));
  const known = (id: string) => library.some((m) => m.id === id) || customIds.has(id);

  if (p.skills !== undefined) {
    if (!p.skills || typeof p.skills !== 'object' || Array.isArray(p.skills)) return { ok: false, error: 'skills must map a skill id to on or off.' };
    const skills: Record<string, boolean> = {};
    for (const [id, on] of Object.entries(p.skills as Record<string, unknown>)) {
      if (!known(id)) return { ok: false, error: `There is no skill called "${id}".` };
      if (typeof on !== 'boolean') return { ok: false, error: `Turn "${id}" on or off with true or false.` };
      skills[id] = on;
    }
    next.skills = skills;
  }
  // A custom skill that was removed cannot stay switched on.
  for (const id of Object.keys(next.skills)) if (!known(id)) delete next.skills[id];

  if (p.connectors !== undefined) {
    if (!p.connectors || typeof p.connectors !== 'object' || Array.isArray(p.connectors)) return { ok: false, error: 'connectors must map a connector id to its setting.' };
    const out: Record<string, ConnectorSetting> = {};
    for (const [id, raw] of Object.entries(p.connectors as Record<string, unknown>)) {
      const c = CONNECTORS.find((x) => x.id === id);
      if (!c || c.kind !== 'app') return { ok: false, error: `"${id}" is not an app connector.` };
      const s = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
      const setting: ConnectorSetting = { on: s.on === true };
      if (c.setup === 'upi' && setting.on) {
        const vpa = str(s.vpa, 100);
        if (!validVpa(vpa)) return { ok: false, error: 'UPI needs a UPI ID like name@bank.' };
        setting.vpa = vpa;
      }
      if (c.setup === 'sheet' && setting.on) {
        const url = str(s.url, 300);
        if (!validSheetUrl(url)) return { ok: false, error: 'Google Sheets needs the web app URL that ends in /exec.' };
        setting.url = url;
      }
      out[id] = setting;
    }
    next.connectors = out;
  }

  if (p.webhooks !== undefined) {
    if (!Array.isArray(p.webhooks) || p.webhooks.length > LIMITS.webhooks) return { ok: false, error: `Up to ${LIMITS.webhooks} custom connectors.` };
    const hooks: Webhook[] = [];
    for (const raw of p.webhooks) {
      const h = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
      const name = cleanName(h.name);
      const url = str(h.url, 500);
      const id = str(h.id, 40) || `hook-${hooks.length + 1}`;
      if (!name) return { ok: false, error: 'Give each custom connector a name.' };
      if (!validWebhookUrl(url)) return { ok: false, error: `"${name}" needs a public https URL.` };
      const skills = Array.isArray(h.skills) ? [...new Set(h.skills.filter((s): s is string => typeof s === 'string'))] : [];
      if (!skills.length) return { ok: false, error: `Pick at least one skill that sends to "${name}".` };
      const unknown = skills.find((s) => !known(s));
      if (unknown) return { ok: false, error: `"${name}" names a skill that does not exist: ${unknown}.` };
      if (hooks.some((x) => x.id === id)) return { ok: false, error: 'Two custom connectors share an id.' };
      hooks.push({ id, name, url, skills });
    }
    next.webhooks = hooks;
  }

  if (p.profile !== undefined) next.profile = cleanProfile(p.profile);
  return { ok: true, config: next };
}

/** Invite codes are read out loud and typed on a phone: no 0/O, 1/I/L. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function inviteCode(random: (n: number) => Uint8Array): string {
  const bytes = random(8);
  let s = '';
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length];
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}

export function normaliseCode(v: unknown): string {
  const s = str(v, 20).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4)}` : '';
}
