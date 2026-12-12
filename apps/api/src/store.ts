// Storage behind the team API. Two implementations with one contract: Neon in
// production, memory for tests and for running the API with no database.

import type { Member, Role, Team, TeamConfig, UsageRow } from '@kural/team';

export interface ConfigRow {
  config: TeamConfig;
  version: number;
  updatedAt: string;
}

export interface Store {
  readonly kind: 'neon' | 'memory';
  createTeam(input: { teamId: string; name: string; memberId: string; ownerName: string; tokenHash: string; config: TeamConfig }): Promise<{ team: Team; member: Member }>;
  memberByToken(tokenHash: string): Promise<Member | null>;
  touch(memberId: string): Promise<void>;
  team(teamId: string): Promise<Team | null>;
  members(teamId: string): Promise<Member[]>;
  removeMember(teamId: string, memberId: string): Promise<boolean>;
  createInvite(input: { code: string; teamId: string; role: Role; createdBy: string; expiresAt: Date }): Promise<void>;
  openInvites(teamId: string, now: Date): Promise<{ code: string; role: Role; expiresAt: string }[]>;
  revokeInvite(teamId: string, code: string): Promise<boolean>;
  /** Uses an invite and adds the member in one step; null if the code is unknown, used or expired. */
  join(input: { code: string; memberId: string; name: string; tokenHash: string; now: Date }): Promise<{ team: Team; member: Member } | null>;
  config(teamId: string): Promise<ConfigRow | null>;
  /** Saves only if the stored version is still `expected`; returns the new row, or null on a conflict. */
  saveConfig(teamId: string, config: TeamConfig, expected: number): Promise<ConfigRow | null>;
  addUsage(input: { teamId: string; memberId: string; skill: string; day: string; count: number }): Promise<number>;
  usage(teamId: string, sinceDay: string): Promise<UsageRow[]>;
}

export function memoryStore(): Store {
  const teams = new Map<string, Team>();
  const members = new Map<string, Member & { tokenHash: string }>();
  const invites = new Map<string, { teamId: string; role: Role; expiresAt: Date; usedAt?: Date }>();
  const configs = new Map<string, ConfigRow>();
  const usage = new Map<string, UsageRow & { teamId: string }>();
  const plain = ({ tokenHash: _t, ...m }: Member & { tokenHash: string }): Member => ({ ...m });
  const iso = () => new Date().toISOString();

  return {
    kind: 'memory',
    async createTeam({ teamId, name, memberId, ownerName, tokenHash, config }) {
      const team: Team = { id: teamId, name, createdAt: iso() };
      const member = { id: memberId, teamId, name: ownerName, role: 'owner' as const, joinedAt: iso(), lastSeenAt: null, tokenHash };
      teams.set(teamId, team);
      members.set(memberId, member);
      configs.set(teamId, { config: structuredClone(config), version: 1, updatedAt: iso() });
      return { team, member: plain(member) };
    },
    async memberByToken(hash) {
      for (const m of members.values()) if (m.tokenHash === hash) return plain(m);
      return null;
    },
    async touch(id) {
      const m = members.get(id);
      if (m) m.lastSeenAt = iso();
    },
    async team(id) {
      return teams.get(id) ?? null;
    },
    async members(teamId) {
      return [...members.values()].filter((m) => m.teamId === teamId).map(plain);
    },
    async removeMember(teamId, id) {
      const m = members.get(id);
      if (!m || m.teamId !== teamId) return false;
      members.delete(id);
      return true;
    },
    async createInvite({ code, teamId, role, expiresAt }) {
      invites.set(code, { teamId, role, expiresAt });
    },
    async openInvites(teamId, now) {
      return [...invites.entries()]
        .filter(([, i]) => i.teamId === teamId && !i.usedAt && i.expiresAt > now)
        .map(([code, i]) => ({ code, role: i.role, expiresAt: i.expiresAt.toISOString() }));
    },
    async revokeInvite(teamId, code) {
      const i = invites.get(code);
      if (!i || i.teamId !== teamId) return false;
      invites.delete(code);
      return true;
    },
    async join({ code, memberId, name, tokenHash, now }) {
      const i = invites.get(code);
      if (!i || i.usedAt || i.expiresAt <= now) return null;
      i.usedAt = now;
      const member = { id: memberId, teamId: i.teamId, name, role: i.role, joinedAt: now.toISOString(), lastSeenAt: null, tokenHash };
      members.set(memberId, member);
      return { team: teams.get(i.teamId)!, member: plain(member) };
    },
    async config(teamId) {
      const c = configs.get(teamId);
      return c ? structuredClone(c) : null;
    },
    async saveConfig(teamId, config, expected) {
      const c = configs.get(teamId);
      if (!c || c.version !== expected) return null;
      const row = { config: structuredClone(config), version: expected + 1, updatedAt: iso() };
      configs.set(teamId, row);
      return structuredClone(row);
    },
    async addUsage({ teamId, memberId, skill, day, count }) {
      const key = `${teamId}|${memberId}|${skill}|${day}`;
      const row = usage.get(key) ?? { teamId, memberId, memberName: members.get(memberId)?.name ?? '', skill, day, count: 0 };
      row.count += count;
      usage.set(key, row);
      return row.count;
    },
    async usage(teamId, sinceDay) {
      return [...usage.values()]
        .filter((u) => u.teamId === teamId && u.day >= sinceDay)
        .map(({ teamId: _t, ...u }) => ({ ...u, memberName: members.get(u.memberId)?.name ?? (u.memberName || 'Removed member') }));
    },
  };
}
