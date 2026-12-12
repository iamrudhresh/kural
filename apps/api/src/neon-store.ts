// The Store on Neon Postgres, over HTTP (one round trip per query, no pool to
// manage), so the same code runs on a laptop, in a container or on Vercel.

import { neon } from '@neondatabase/serverless';
import type { Member, Role, Team, TeamConfig, UsageRow } from '@kural/team';
import type { ConfigRow, Store } from './store.ts';

type Row = Record<string, unknown>;
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v == null ? null : String(v));
const team = (r: Row): Team => ({ id: String(r.id), name: String(r.name), createdAt: iso(r.created_at)! });
const member = (r: Row): Member => ({
  id: String(r.id), teamId: String(r.team_id), name: String(r.name), role: r.role as Role,
  joinedAt: iso(r.joined_at)!, lastSeenAt: iso(r.last_seen_at),
});
const configRow = (r: Row): ConfigRow => ({ config: r.config as TeamConfig, version: Number(r.version), updatedAt: iso(r.updated_at)! });

export function neonStore(url: string): Store {
  const sql = neon(url);
  const store: Store = {
    kind: 'neon',
    async createTeam({ teamId, name, memberId, ownerName, tokenHash, config }) {
      const [t, m] = await sql.transaction([
        sql`insert into teams (id, name) values (${teamId}, ${name}) returning *`,
        sql`insert into members (id, team_id, name, role, token_hash) values (${memberId}, ${teamId}, ${ownerName}, 'owner', ${tokenHash}) returning *`,
        sql`insert into team_config (team_id, config) values (${teamId}, ${JSON.stringify(config)}::jsonb)`,
      ]);
      return { team: team((t as Row[])[0]), member: member((m as Row[])[0]) };
    },
    async memberByToken(hash) {
      const rows = (await sql`select * from members where token_hash = ${hash}`) as Row[];
      return rows[0] ? member(rows[0]) : null;
    },
    async touch(id) {
      await sql`update members set last_seen_at = now() where id = ${id}`;
    },
    async team(id) {
      const rows = (await sql`select * from teams where id = ${id}`) as Row[];
      return rows[0] ? team(rows[0]) : null;
    },
    async members(teamId) {
      return ((await sql`select * from members where team_id = ${teamId} order by joined_at`) as Row[]).map(member);
    },
    async removeMember(teamId, id) {
      const rows = (await sql`delete from members where team_id = ${teamId} and id = ${id} returning id`) as Row[];
      return rows.length > 0;
    },
    async createInvite({ code, teamId, role, createdBy, expiresAt }) {
      await sql`insert into invites (code, team_id, role, created_by, expires_at) values (${code}, ${teamId}, ${role}, ${createdBy}, ${expiresAt.toISOString()})`;
    },
    async openInvites(teamId, now) {
      const rows = (await sql`select code, role, expires_at from invites
        where team_id = ${teamId} and used_at is null and expires_at > ${now.toISOString()} order by created_at desc`) as Row[];
      return rows.map((r) => ({ code: String(r.code), role: r.role as Role, expiresAt: iso(r.expires_at)! }));
    },
    async revokeInvite(teamId, code) {
      const rows = (await sql`delete from invites where team_id = ${teamId} and code = ${code} and used_at is null returning code`) as Row[];
      return rows.length > 0;
    },
    async join({ code, memberId, name, tokenHash, now }) {
      // Marking the invite used and adding the member is one statement, so two
      // phones racing on the same code cannot both get in.
      const rows = (await sql`
        with inv as (
          update invites set used_at = ${now.toISOString()}, used_by = ${memberId}
          where code = ${code} and used_at is null and expires_at > ${now.toISOString()}
          returning team_id, role
        )
        insert into members (id, team_id, name, role, token_hash)
        select ${memberId}, team_id, ${name}, role, ${tokenHash} from inv
        returning *`) as Row[];
      if (!rows[0]) return null;
      const m = member(rows[0]);
      const t = await store.team(m.teamId);
      return t ? { team: t, member: m } : null;
    },
    async config(teamId) {
      const rows = (await sql`select config, version, updated_at from team_config where team_id = ${teamId}`) as Row[];
      return rows[0] ? configRow(rows[0]) : null;
    },
    async saveConfig(teamId, config, expected) {
      const rows = (await sql`update team_config set config = ${JSON.stringify(config)}::jsonb, version = version + 1, updated_at = now()
        where team_id = ${teamId} and version = ${expected} returning config, version, updated_at`) as Row[];
      return rows[0] ? configRow(rows[0]) : null;
    },
    async addUsage({ teamId, memberId, skill, day, count }) {
      const rows = (await sql`insert into usage_daily (team_id, member_id, skill, day, count) values (${teamId}, ${memberId}, ${skill}, ${day}, ${count})
        on conflict (team_id, member_id, skill, day) do update set count = usage_daily.count + excluded.count
        returning count`) as Row[];
      return Number(rows[0]?.count ?? 0);
    },
    async usage(teamId, sinceDay) {
      const rows = (await sql`select u.day::text as day, u.skill, u.member_id, coalesce(m.name, 'Removed member') as member_name, u.count
        from usage_daily u left join members m on m.id = u.member_id
        where u.team_id = ${teamId} and u.day >= ${sinceDay} order by u.day`) as Row[];
      return rows.map((r): UsageRow => ({ day: String(r.day), skill: String(r.skill), memberId: String(r.member_id), memberName: String(r.member_name), count: Number(r.count) }));
    },
  };
  return store;
}
