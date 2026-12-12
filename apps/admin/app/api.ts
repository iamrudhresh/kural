// The admin panel's only connection to the outside: the team API, with the
// owner's admin key. It has no route to the books, because the API has none.

import type { Invite, Member, SyncPayload, TeamConfig, UsageRow } from '@kural/team';

export const DEFAULT_API = process.env.NEXT_PUBLIC_TEAM_API_URL || 'http://localhost:4000';

export interface Session {
  api: string;
  key: string;
}

export interface CatalogueSkill {
  id: string;
  name: string;
  description: string;
  track: string;
  author: string;
  connectors: string[];
}

export interface CatalogueConnector {
  id: string;
  name: string;
  description: string;
  by: string;
  kind: 'built-in' | 'app';
  setup: 'upi' | 'sheet' | null;
  defaultOn: boolean;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function call<T>(s: Session, method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(s.api + path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.key}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, `Cannot reach the team service at ${s.api}.`);
  }
  const json = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, (json as { error?: string } | null)?.error ?? `Error ${res.status}.`);
  return json as T;
}

export const api = (s: Session) => ({
  sync: () => call<SyncPayload>(s, 'GET', '/v1/sync'),
  save: (version: number, patch: Partial<TeamConfig>) => call<SyncPayload>(s, 'PUT', '/v1/config', { version, patch }),
  members: () => call<{ members: Member[] }>(s, 'GET', '/v1/members'),
  remove: (id: string) => call<null>(s, 'DELETE', `/v1/members/${encodeURIComponent(id)}`),
  invites: () => call<{ invites: Invite[] }>(s, 'GET', '/v1/invites'),
  invite: (role: 'owner' | 'staff') => call<Invite>(s, 'POST', '/v1/invites', { role }),
  revoke: (code: string) => call<null>(s, 'DELETE', `/v1/invites/${encodeURIComponent(code)}`),
  usage: (days: number) => call<{ since: string; rows: UsageRow[] }>(s, 'GET', `/v1/usage?days=${days}`),
  catalogue: () => call<{ skills: CatalogueSkill[]; connectors: CatalogueConnector[] }>(s, 'GET', '/v1/catalogue'),
});

export type Api = ReturnType<typeof api>;
