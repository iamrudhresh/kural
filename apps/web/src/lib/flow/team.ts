// A device in a team: how the team settings map onto this phone, and the calls
// to the team API. Settings go both ways; the books never leave the phone.

import { CONNECTORS, libraryMetas, loadSkill } from '@kural/skills';
import type { Member, Role, SyncPayload, TeamConfig } from '@kural/team';
import type { FlowData, TeamLink } from './store.ts';

export const TEAM_API = process.env.NEXT_PUBLIC_TEAM_API_URL || 'http://localhost:4000';
export const ADMIN_URL = process.env.NEXT_PUBLIC_ADMIN_URL || 'http://localhost:3002';

const idOf = (text: string) => {
  try {
    return loadSkill(text, false).meta.id;
  } catch {
    return null;
  }
};

/** Applies what the team pulled. The khata, bills, records and activity are left exactly as they were. */
export function applyTeam(data: FlowData, p: SyncPayload, api: string, token: string, now: number): FlowData {
  const c = p.config;
  // Team skill files replace this phone's copy of the same skill; the phone's own other skills stay.
  const teamIds = new Set(c.customSkills.map(idOf).filter(Boolean));
  const custom = [...data.custom.filter((t) => !teamIds.has(idOf(t))), ...c.customSkills];

  let installed = [...data.installed];
  for (const [id, on] of Object.entries(c.skills)) {
    installed = installed.filter((x) => x !== id);
    if (on) installed.push(id);
  }

  const connections = { ...data.connections };
  for (const [id, s] of Object.entries(c.connectors)) {
    if (s.on) connections[id] = { at: connections[id]?.at ?? now, ...(s.vpa ? { vpa: s.vpa } : {}), ...(s.url ? { url: s.url } : {}) };
    else delete connections[id];
  }

  const team: TeamLink = {
    api, token,
    teamId: p.team.id, teamName: p.team.name,
    memberId: p.member.id, memberName: p.member.name, role: p.member.role,
    version: p.version, syncedAt: now,
  };
  return { ...data, installed, custom, connections, profile: { ...c.profile }, webhooks: c.webhooks, team };
}

/** This phone's settings, in the shape the team keeps. Used when an owner changes something here. */
export function configOf(data: FlowData): Omit<TeamConfig, 'webhooks'> {
  const ids = [...libraryMetas().map((m) => m.id), ...data.custom.map(idOf).filter((x): x is string => !!x)];
  const connectors: TeamConfig['connectors'] = {};
  for (const c of CONNECTORS) {
    if (c.kind !== 'app') continue;
    const conn = data.connections[c.id];
    connectors[c.id] = conn ? { on: true, ...(conn.vpa ? { vpa: conn.vpa } : {}), ...(conn.url ? { url: conn.url } : {}) } : { on: false };
  }
  return {
    skills: Object.fromEntries(ids.map((id) => [id, data.installed.includes(id)])),
    customSkills: data.custom,
    connectors,
    profile: data.profile,
  };
}

/** A stable fingerprint of the shared settings, to tell a local change from a pulled one. */
export const settingsKey = (data: FlowData) => JSON.stringify(configOf(data));

export class TeamError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function call<T>(api: string, method: string, path: string, body?: unknown, token?: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(api + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new TeamError(0, 'Could not reach the team service. Your books still work on this phone.');
  }
  const json = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new TeamError(res.status, (json as { error?: string } | null)?.error ?? `Team service error ${res.status}.`);
  return json as T;
}

type Joined = SyncPayload & { token: string };

export const teamApi = (api = TEAM_API) => ({
  create: (name: string, ownerName: string, config: unknown) => call<Joined>(api, 'POST', '/v1/teams', { name, ownerName, config }),
  join: (code: string, name: string) => call<Joined>(api, 'POST', '/v1/join', { code, name }),
  sync: (token: string) => call<SyncPayload>(api, 'GET', '/v1/sync', undefined, token),
  push: (token: string, version: number, patch: unknown) => call<SyncPayload>(api, 'PUT', '/v1/config', { version, patch }, token),
  usage: (token: string, skill: string) => call<{ count: number }>(api, 'POST', '/v1/usage', { skill }, token),
  invite: (token: string, role: Role) => call<{ code: string; expiresAt: string }>(api, 'POST', '/v1/invites', { role }, token),
  members: (token: string) => call<{ members: Member[] }>(api, 'GET', '/v1/members', undefined, token),
  remove: (token: string, id: string) => call<null>(api, 'DELETE', `/v1/members/${encodeURIComponent(id)}`, undefined, token),
});
