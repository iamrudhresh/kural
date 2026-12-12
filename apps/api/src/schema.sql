-- Flow for Business: what the cloud keeps. Settings and counts only.
-- There is deliberately no table for khata entries, bills, amounts or customers:
-- those stay on the shop's own devices.

create table if not exists teams (
  id          text primary key,
  name        text not null,
  created_at  timestamptz not null default now()
);

create table if not exists members (
  id            text primary key,
  team_id       text not null references teams(id) on delete cascade,
  name          text not null,
  role          text not null check (role in ('owner', 'staff')),
  -- SHA-256 of the device token. The token itself is shown once and never stored.
  token_hash    text not null unique,
  joined_at     timestamptz not null default now(),
  last_seen_at  timestamptz
);
create index if not exists members_team on members(team_id);

create table if not exists invites (
  code        text primary key,
  team_id     text not null references teams(id) on delete cascade,
  role        text not null check (role in ('owner', 'staff')),
  created_by  text,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  used_by     text
);
create index if not exists invites_team on invites(team_id);

create table if not exists team_config (
  team_id     text primary key references teams(id) on delete cascade,
  config      jsonb not null,
  version     integer not null default 1,
  updated_at  timestamptz not null default now()
);

-- How often each skill was used, per person per day. A count, never what was said.
create table if not exists usage_daily (
  team_id    text not null references teams(id) on delete cascade,
  member_id  text not null,
  skill      text not null,
  day        date not null,
  count      integer not null default 0,
  primary key (team_id, member_id, skill, day)
);
