-- Oathbound game storage. Only the game server touches these tables, over a direct Postgres
-- connection. The schema is not exposed through the Supabase Data API, and row level security
-- is on with no policies, so the anon and authenticated roles can read or write nothing here.
create schema if not exists oathbound;
revoke all on schema oathbound from public, anon, authenticated;

-- One row per world: units, owners, nations, orders, coalitions, settings, read markers.
create table oathbound.worlds (
  id text primary key,
  map_seed integer not null,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

-- Game profiles. For Supabase accounts id = auth.users.id; prototype-only local accounts keep
-- their old random id and a password hash.
create table oathbound.players (
  world_id text not null references oathbound.worlds(id) on delete cascade,
  id text not null,
  auth_user_id uuid references auth.users(id) on delete set null,
  username text not null,
  email text,
  password_hash text,
  is_admin boolean not null default false,
  nation_id integer,
  created_at timestamptz not null default now(),
  primary key (world_id, id)
);
create unique index players_username_uq on oathbound.players (world_id, lower(username));
create index players_auth_user_idx on oathbound.players (auth_user_id);

-- Chat: world, continent, coalition and direct channels. Append-only.
create table oathbound.messages (
  world_id text not null references oathbound.worlds(id) on delete cascade,
  id integer not null,
  channel text not null,
  sender integer not null,
  body text not null,
  at timestamptz not null,
  primary key (world_id, id)
);
create index messages_channel_idx on oathbound.messages (world_id, channel, id);

-- One battle report per resolved day.
create table oathbound.day_reports (
  world_id text not null references oathbound.worlds(id) on delete cascade,
  day integer not null,
  resolved_at timestamptz not null,
  report jsonb not null,
  primary key (world_id, day)
);

alter table oathbound.worlds enable row level security;
alter table oathbound.players enable row level security;
alter table oathbound.messages enable row level security;
alter table oathbound.day_reports enable row level security;
