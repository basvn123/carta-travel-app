-- 079_cost_ledgers.sql
--
-- *** SCHEMA MIGRATION, APPLIED BY THE OWNER ONLY (K1, G15 phase 2). ***
-- NOT APPLIED when this file was written (2026-12-02). Run
-- supabase/diagnostics/079_cost_ledgers_test.sql on a scratch cluster
-- first, then paste this file in the Supabase SQL editor after 077 and 078.
-- Never `db push` against ntssxktaduxzpsmejwyv. Pasting twice is safe. Look
-- for "cost ledgers self-check passed". The way back is
-- 079_cost_ledgers_down.sql. Owner steps: docs/owner/supabase-migrations.md.
--
-- WHY. A trip's costs live on one phone (decision 0014) or in a Friends
-- group of accounts (058, 077). People who travel together often have no
-- account. This file adds a ledger that is shared by a link, as Tricount
-- does: whoever holds the link reads the costs and adds one, under a name
-- they pick, with no sign-up. Design: .work/2026-11-29-reel-tabs-v2/
-- build-plan-costs.md section A; notes for the client:
-- .work/2026-11-29-reel-tabs-v2/migration-079-notes.md.
--
-- WHAT IT ADDS
--
--   cost_ledgers             one shared ledger: its owner (an account), an
--                            optional tie to the owner's trip, a title, a
--                            lock and `rev`, a counter every change raises.
--   cost_ledger_people       the people in it: a display name and nothing
--                            else. A person is unclaimed, held by a guest
--                            key (stored as a hash) or tied to an account.
--   cost_ledger_entries      one row per cost: who paid, euro cents, the
--                            split as { person id: cents } adding up to the
--                            amount, the currency it was paid in.
--   cost_ledger_settlements  one row per "Mark as paid".
--   cost_ledger_links        the links. The token is stored only as a
--                            sha256 hash, so a copy of this table opens no
--                            ledger.
--   cost_ledger_attempts     counters for the rate limits. A network address
--                            is kept only as a salted hash, for 24 hours.
--   cost_ledger_salt         the one random salt for that hash.
--
-- THE TABLES ARE CLOSED. Row level security is on, there is NO policy and
-- no grant to anon or authenticated: deny all is the rule, as 052. Every
-- read and write goes through the functions below. Do not add FORCE ROW
-- LEVEL SECURITY: the functions run as the tables' owner, and forcing it
-- would shut them out too.
--
-- FUNCTIONS FOR ANYONE WITH A LINK (anon and authenticated). Each takes the
-- token, never a ledger id, so a token for one ledger can name no other:
--   costs_open, costs_join, costs_put_entry, costs_delete_entry,
--   costs_put_settlement, costs_delete_settlement
-- FUNCTIONS FOR ACCOUNTS (authenticated only):
--   costs_create_ledger, costs_my_ledgers, costs_member_open and the member
--   forms of the four writes, costs_claim; and for the ledger's owner only:
--   costs_create_link, costs_list_links, costs_revoke_link,
--   costs_rotate_link, costs_set_locked, costs_rename_ledger,
--   costs_person_admin, costs_delete_ledger
-- INTERNAL (granted to nobody): costs_actor and the costs_do_* workers.
--
-- ANSWERS. The link functions answer jsonb: { "ok": true, ... } or
-- { "error": "<word>" }. They answer instead of raising so that a refused
-- call still commits its rate-limit row. An unknown, malformed, revoked or
-- expired token and a ledger that is gone all answer the same
-- { "error": "gone" }.
--
-- RATE LIMITS, and what SQL cannot do. Counted here: 20 unknown tokens an
-- hour and 10 joins an hour per network address, 30 writes an hour per
-- person, 300 writes a day per ledger by people who are not its owner. The
-- address comes from the request headers (037's method), which a caller
-- who reaches PostgREST directly could forge, so these limits slow abuse
-- and do not stop a determined sender. What protects a ledger is the token:
-- 244 random bits, far beyond guessing at any request rate. A hard limit
-- per address belongs at the edge (Cloudflare or the Supabase API gateway),
-- not in SQL.
--
-- IT IS ADDITIVE. Seven new tables, new functions, and one nullable column
-- (`about`) on group_trip_expenses with 077's column grant widened by that
-- one column. No existing table, policy or function changes meaning.
--
-- THE APP WITHOUT THIS FILE. The link back end answers { missing: true }
-- for a missing function (PGRST202) and no screen offers "Share by link".

begin;

do $$
begin
  if to_regclass('public.trip_plans') is null then
    raise exception 'Paste 002_trip_plans.sql before 079_cost_ledgers.sql';
  end if;
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'group_trip_expenses' and column_name = 'client_id'
  ) then
    raise exception 'Paste 058_group_expenses.sql and 077_group_expenses_split.sql before 079_cost_ledgers.sql';
  end if;
end $$;

-- ---------------------------------------------------------------- checks
-- Pure and immutable, so they can sit in check constraints.

-- A display name: 1 to 40 characters, trimmed, no control or direction
-- override characters (they can make one name look like another) and no
-- link, so a name cannot carry an advert into someone's ledger.
create or replace function public.cost_name_ok(p_name text)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select p_name is not null
     and char_length(p_name) between 1 and 40
     and p_name = btrim(p_name)
     and p_name !~ '[[:cntrl:]]'
     and p_name !~ '[\u200B-\u200F\u202A-\u202E\u2066-\u2069]'
     and position('http' in lower(p_name)) = 0;
$$;

-- The plan line a cost pays for: the same keys as ABOUT in
-- continent-app/src/lib/costs/ledger.js.
create or replace function public.cost_about_ok(p_about text)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select p_about is null or (
    char_length(p_about) <= 128
    and p_about ~ '^(travel|stay:[A-Za-z0-9_.:-]{1,60}|leg:[A-Za-z0-9_.:-]{1,60}-[A-Za-z0-9_.:-]{1,60})$'
  );
$$;

-- A split: 1 to 30 people, whole cents, none negative, adding up to the
-- amount. That each key is a person of the same ledger is checked by
-- costs_do_put_entry, because a check constraint cannot read another table.
create or replace function public.cost_shares_ok(p_shares jsonb, p_amount integer)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  -- CASE, not AND: SQL does not promise to test the type before jsonb_each.
  select case
    when p_shares is null or p_amount is null then false
    when jsonb_typeof(p_shares) <> 'object' then false
    when (select count(*) from jsonb_object_keys(p_shares)) not between 1 and 30 then false
    else not exists (
      select 1 from jsonb_each(p_shares) as s(k, v)
       where case
         when jsonb_typeof(v) <> 'number' then true
         when (v #>> '{}')::numeric <> floor((v #>> '{}')::numeric) or (v #>> '{}')::numeric < 0 then true
         else k !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       end
    )
    and coalesce((select sum(case when jsonb_typeof(v) = 'number' then (v #>> '{}')::numeric end)
                    from jsonb_each(p_shares) as s(k, v)), 0) = p_amount
  end;
$$;

-- ---------------------------------------------------------------- tables

create table if not exists public.cost_ledgers (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references auth.users(id) on delete cascade,
  trip_plan_id uuid references public.trip_plans(id) on delete set null,
  -- The id the owner's phone gave the ledger, so a repeated create lands once.
  client_ref   text not null check (client_ref ~ '^[A-Za-z0-9_.:-]{1,64}$'),
  title        text not null default '' check (char_length(title) <= 80),
  starts_on    date,
  ends_on      date,
  locked_at    timestamptz,
  rev          bigint not null default 1,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (owner_id, client_ref),
  check (starts_on is null or ends_on is null or ends_on >= starts_on)
);
create index if not exists cost_ledgers_plan_idx on public.cost_ledgers (trip_plan_id);

create table if not exists public.cost_ledger_people (
  id         uuid primary key default gen_random_uuid(),
  ledger_id  uuid not null references public.cost_ledgers(id) on delete cascade,
  name       text not null check (public.cost_name_ok(name)),
  user_id    uuid references auth.users(id) on delete set null,
  key_hash   text check (key_hash is null or key_hash ~ '^[0-9a-f]{64}$'),
  client_ref text check (client_ref is null or client_ref ~ '^[A-Za-z0-9_.:-]{1,64}$'),
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- The target of the two-column foreign keys below: a cost or a transfer
  -- can only name a person of its own ledger, whatever a function does.
  unique (ledger_id, id)
);
create unique index if not exists cost_ledger_people_user_idx
  on public.cost_ledger_people (ledger_id, user_id) where user_id is not null;
create unique index if not exists cost_ledger_people_ref_idx
  on public.cost_ledger_people (ledger_id, client_ref) where client_ref is not null;
create unique index if not exists cost_ledger_people_key_idx
  on public.cost_ledger_people (key_hash) where key_hash is not null;
create index if not exists cost_ledger_people_account_idx
  on public.cost_ledger_people (user_id) where user_id is not null;

create table if not exists public.cost_ledger_entries (
  id                uuid primary key default gen_random_uuid(),
  ledger_id         uuid not null references public.cost_ledgers(id) on delete cascade,
  client_id         text not null check (client_id ~ '^[A-Za-z0-9_.:-]{1,64}$'),
  paid_by           uuid not null,
  amount_cents      integer not null check (amount_cents between 1 and 10000000),
  description       text not null default '' check (char_length(description) <= 80),
  shares            jsonb not null,
  currency          text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  amount_orig       numeric(12, 2) check (amount_orig is null or amount_orig > 0),
  rate              numeric(14, 8) check (rate is null or rate > 0),
  category          text not null default 'other' check (category in ('food', 'transport', 'activities', 'other')),
  about             text check (public.cost_about_ok(about)),
  spent_on          date,
  created_by_person uuid not null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (ledger_id, client_id),
  foreign key (ledger_id, paid_by) references public.cost_ledger_people (ledger_id, id),
  foreign key (ledger_id, created_by_person) references public.cost_ledger_people (ledger_id, id),
  check (public.cost_shares_ok(shares, amount_cents))
);

create table if not exists public.cost_ledger_settlements (
  id                uuid primary key default gen_random_uuid(),
  ledger_id         uuid not null references public.cost_ledgers(id) on delete cascade,
  client_id         text not null check (client_id ~ '^[A-Za-z0-9_.:-]{1,64}$'),
  from_person       uuid not null,
  to_person         uuid not null,
  amount_cents      integer not null check (amount_cents between 1 and 10000000),
  created_by_person uuid not null,
  created_at        timestamptz not null default now(),
  unique (ledger_id, client_id),
  check (from_person <> to_person),
  foreign key (ledger_id, from_person) references public.cost_ledger_people (ledger_id, id),
  foreign key (ledger_id, to_person) references public.cost_ledger_people (ledger_id, id),
  foreign key (ledger_id, created_by_person) references public.cost_ledger_people (ledger_id, id)
);

create table if not exists public.cost_ledger_links (
  id           uuid primary key default gen_random_uuid(),
  ledger_id    uuid not null references public.cost_ledgers(id) on delete cascade,
  token_hash   text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz,
  revoked_at   timestamptz,
  last_used_at timestamptz,
  -- Counted at most once an hour, so reading a ledger does not write a row
  -- on every refresh.
  uses         integer not null default 0
);
create index if not exists cost_ledger_links_ledger_idx on public.cost_ledger_links (ledger_id);

create table if not exists public.cost_ledger_attempts (
  -- A salted hash of a network address, 'p:<person id>' or 'l:<ledger id>'.
  bucket text not null check (char_length(bucket) <= 80),
  kind   text not null check (kind in ('miss', 'join', 'write')),
  at     timestamptz not null default now()
);
create index if not exists cost_ledger_attempts_idx on public.cost_ledger_attempts (bucket, kind, at);
create index if not exists cost_ledger_attempts_at_idx on public.cost_ledger_attempts (at);

create table if not exists public.cost_ledger_salt (
  id   int primary key default 1 check (id = 1),
  salt text not null
);
-- Set once: a second paste keeps the first salt, so the counters still add up.
insert into public.cost_ledger_salt (id, salt)
values (1, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (id) do nothing;

alter table public.cost_ledgers            enable row level security;
alter table public.cost_ledger_people      enable row level security;
alter table public.cost_ledger_entries     enable row level security;
alter table public.cost_ledger_settlements enable row level security;
alter table public.cost_ledger_links       enable row level security;
alter table public.cost_ledger_attempts    enable row level security;
alter table public.cost_ledger_salt        enable row level security;

-- Supabase grants every new table in public to anon and authenticated by
-- default; take that back. With no policy either, the tables are closed twice.
revoke all on table public.cost_ledgers            from public, anon, authenticated;
revoke all on table public.cost_ledger_people      from public, anon, authenticated;
revoke all on table public.cost_ledger_entries     from public, anon, authenticated;
revoke all on table public.cost_ledger_settlements from public, anon, authenticated;
revoke all on table public.cost_ledger_links       from public, anon, authenticated;
revoke all on table public.cost_ledger_attempts    from public, anon, authenticated;
revoke all on table public.cost_ledger_salt        from public, anon, authenticated;

-- ------------------------------------------------------- small internals
-- None of these is SECURITY DEFINER and none is granted to a client role:
-- they run only when a checked function below calls them.

-- A token or a guest key is compared as its sha256. The lookup is one
-- equality on a unique index of hashes, so how long it takes says nothing
-- about how close a guess was: a near miss in the token is an unrelated hash.
create or replace function public.costs_hash(p_secret text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select encode(sha256(convert_to(coalesce(p_secret, ''), 'UTF8')), 'hex');
$$;

-- 64 hex characters, 244 random bits, from two v4 uuids (as 052 and 037).
create or replace function public.costs_new_secret()
returns text
language sql
volatile
set search_path = public, pg_temp
as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
$$;

-- Runs of white space become one space, so a pasted name with a line break
-- is forgiven; any other control character still fails cost_name_ok.
create or replace function public.costs_clean_name(p_name text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
$$;

-- The caller's network address as a salted hash (037's method). A missing
-- or malformed header drops the call into one shared bucket.
create or replace function public.costs_ip_bucket()
returns text
language plpgsql
stable
set search_path = public, pg_temp
as $$
declare
  v_headers jsonb;
  v_raw     text;
  v_addr    inet;
  v_key     text;
  v_salt    text;
begin
  begin
    v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    v_headers := null;
  end;
  v_raw := nullif(trim(v_headers ->> 'cf-connecting-ip'), '');
  if v_raw is null then
    v_raw := nullif(trim(split_part(coalesce(v_headers ->> 'x-forwarded-for', ''), ',', 1)), '');
  end if;
  if v_raw is not null then
    begin
      v_addr := v_raw::inet;
      if family(v_addr) = 6 then
        v_key := 'ip:' || host(network(set_masklen(v_addr, 64))) || '/64';
      else
        v_key := 'ip:' || host(v_addr);
      end if;
    exception when others then
      v_key := 'raw:' || left(v_raw, 100);
    end;
  else
    v_key := 'unknown';
  end if;
  select s.salt into v_salt from public.cost_ledger_salt s where s.id = 1;
  return encode(sha256(convert_to(coalesce(v_salt, '') || '|' || v_key, 'UTF8')), 'hex');
end;
$$;

create or replace function public.costs_limited(p_bucket text, p_kind text, p_max integer, p_window interval)
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  select count(*) >= p_max
    from public.cost_ledger_attempts a
   where a.bucket = p_bucket and a.kind = p_kind and a.at > now() - p_window;
$$;

-- Counts one attempt and prunes: nothing here is older than 24 hours, the
-- longest window any limit reads.
create or replace function public.costs_note(p_bucket text, p_kind text)
returns void
language plpgsql
set search_path = public, pg_temp
as $$
begin
  insert into public.cost_ledger_attempts (bucket, kind) values (p_bucket, p_kind);
  delete from public.cost_ledger_attempts a where a.at < now() - interval '24 hours';
end;
$$;

create or replace function public.costs_entry_json(e public.cost_ledger_entries)
returns jsonb
language sql
stable
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'id', e.id, 'client_id', e.client_id, 'paid_by', e.paid_by,
    'amount_cents', e.amount_cents, 'description', e.description, 'shares', e.shares,
    'currency', e.currency, 'amount_orig', e.amount_orig, 'rate', e.rate,
    'category', e.category, 'about', e.about, 'spent_on', e.spent_on,
    'created_by_person', e.created_by_person, 'created_at', e.created_at, 'updated_at', e.updated_at);
$$;

create or replace function public.costs_settlement_json(s public.cost_ledger_settlements)
returns jsonb
language sql
stable
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'id', s.id, 'client_id', s.client_id, 'from_person', s.from_person, 'to_person', s.to_person,
    'amount_cents', s.amount_cents, 'created_by_person', s.created_by_person, 'created_at', s.created_at);
$$;

-- The owner's phone names people by its own ids ('me', 'p0'); an import
-- swaps them for person ids through p_map. A name it does not know stays as
-- it is and is then refused as not a person of the ledger.
create or replace function public.costs_map_refs(p_obj jsonb, p_map jsonb)
returns jsonb
language sql
immutable
set search_path = public, pg_temp
as $$
  select case
    when p_obj is null or jsonb_typeof(p_obj) <> 'object' then p_obj
    else p_obj
      || case when jsonb_typeof(p_obj -> 'paid_by') = 'string'
           then jsonb_build_object('paid_by', coalesce(p_map -> (p_obj ->> 'paid_by'), p_obj -> 'paid_by'))
           else '{}'::jsonb end
      || case when jsonb_typeof(p_obj -> 'from_person') = 'string'
           then jsonb_build_object('from_person', coalesce(p_map -> (p_obj ->> 'from_person'), p_obj -> 'from_person'))
           else '{}'::jsonb end
      || case when jsonb_typeof(p_obj -> 'to_person') = 'string'
           then jsonb_build_object('to_person', coalesce(p_map -> (p_obj ->> 'to_person'), p_obj -> 'to_person'))
           else '{}'::jsonb end
      || case when jsonb_typeof(p_obj -> 'shares') = 'object'
           then jsonb_build_object('shares', (
             select coalesce(jsonb_object_agg(coalesce(p_map ->> s.k, s.k), s.v), '{}'::jsonb)
               from jsonb_each(p_obj -> 'shares') as s(k, v)))
           else '{}'::jsonb end
  end;
$$;

-- ---------------------------------------------------------------- actor
-- Who is calling, and for which ledger. The one place a token, a guest key
-- or an account turns into (ledger, person). Two ways in, never mixed:
--   a token (p_token not null): the ledger is the link's ledger, whatever
--     else the caller sends;
--   an account (p_token null): p_ledger, and only when the account owns it
--     or is one of its people.
-- o_err is null when the caller may go on; otherwise 'gone' or 'too_many'.
create or replace function public.costs_actor(
  p_token text, p_key text, p_ledger uuid,
  out o_ledger uuid, out o_person uuid, out o_owner boolean, out o_active boolean, out o_err text
)
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_me   uuid := auth.uid();
  v_ip   text;
  v_link uuid;
  v_used timestamptz;
begin
  o_owner := false;
  o_active := false;

  if p_token is not null then
    v_ip := public.costs_ip_bucket();
    -- Checked before the lookup, so a sender over the limit learns nothing
    -- about whether a guess was right.
    if public.costs_limited(v_ip, 'miss', 20, interval '1 hour') then
      o_err := 'too_many';
      return;
    end if;
    if p_token ~ '^[0-9a-f]{64}$' then
      select k.id, k.ledger_id, k.last_used_at into v_link, o_ledger, v_used
        from public.cost_ledger_links k
       where k.token_hash = public.costs_hash(p_token)
         and k.revoked_at is null
         and (k.expires_at is null or k.expires_at > now());
    end if;
    if o_ledger is null then
      perform public.costs_note(v_ip, 'miss');
      o_err := 'gone';
      return;
    end if;
    if v_used is null or v_used < now() - interval '1 hour' then
      update public.cost_ledger_links k set uses = k.uses + 1, last_used_at = now() where k.id = v_link;
    end if;
  else
    if v_me is null or p_ledger is null then
      o_err := 'gone';
      return;
    end if;
    -- Missing and "not yours" give the same answer, so ledger ids cannot be probed.
    select g.id into o_ledger
      from public.cost_ledgers g
     where g.id = p_ledger
       and (g.owner_id = v_me or exists (
             select 1 from public.cost_ledger_people p where p.ledger_id = g.id and p.user_id = v_me));
    if o_ledger is null then
      o_err := 'gone';
      return;
    end if;
  end if;

  if v_me is not null then
    select coalesce(g.owner_id = v_me, false) into o_owner from public.cost_ledgers g where g.id = o_ledger;
    select p.id, p.active into o_person, o_active
      from public.cost_ledger_people p where p.ledger_id = o_ledger and p.user_id = v_me;
  end if;
  -- A guest key counts only next to a live token of the same ledger, so
  -- revoking the links shuts every guest out at once.
  if o_person is null and p_token is not null and p_key is not null and p_key ~ '^[0-9a-f]{64}$' then
    select p.id, p.active into o_person, o_active
      from public.cost_ledger_people p
     where p.ledger_id = o_ledger and p.key_hash = public.costs_hash(p_key);
  end if;
  o_owner := coalesce(o_owner, false);
  o_active := coalesce(o_active, false);
end;
$$;

-- For the owner-only functions: raises unless the caller owns the ledger,
-- and holds the ledger's row until the transaction ends. A missing ledger
-- and someone else's give the same error.
create or replace function public.costs_own(p_ledger uuid)
returns void
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  perform 1 from public.cost_ledgers g where g.id = p_ledger and g.owner_id = auth.uid() for update;
  if not found then
    raise exception 'not your ledger' using errcode = '42501';
  end if;
end;
$$;

-- Before every write: the caller is a person of the ledger, the ledger is
-- not locked, and (unless the caller owns it) the write limits hold. It
-- locks the ledger's row, so two writes to one ledger never interleave and
-- the caps below are counted truly. Null means go on.
create or replace function public.costs_write_gate(p_ledger uuid, p_person uuid, p_is_owner boolean, p_active boolean)
returns text
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_locked timestamptz;
begin
  if p_person is null then
    return 'join_first';
  end if;
  select g.locked_at into v_locked from public.cost_ledgers g where g.id = p_ledger for update;
  if not found then
    return 'gone';
  end if;
  if v_locked is not null then
    return 'locked';
  end if;
  if p_is_owner then
    return null;
  end if;
  if not p_active then
    return 'inactive';
  end if;
  if public.costs_limited('p:' || p_person::text, 'write', 30, interval '1 hour')
     or public.costs_limited('l:' || p_ledger::text, 'write', 300, interval '24 hours') then
    return 'too_many';
  end if;
  -- Counted before the row is checked, so a stream of refused writes runs out too.
  perform public.costs_note('p:' || p_person::text, 'write');
  perform public.costs_note('l:' || p_ledger::text, 'write');
  return null;
end;
$$;

create or replace function public.costs_bump(p_ledger uuid)
returns bigint
language sql
volatile
set search_path = public, pg_temp
as $$
  update public.cost_ledgers g set rev = g.rev + 1, updated_at = now() where g.id = p_ledger returning g.rev;
$$;

-- ---------------------------------------------------------------- workers

-- The whole ledger as jsonb, built from named columns. It never carries a
-- key hash, an account id, the owner's id or the trip: a guest sees the
-- costs and names and nothing else of the trip. The ledger's id goes only
-- to accounts (p_member), who need it for the member functions.
create or replace function public.costs_snapshot(
  p_ledger uuid, p_person uuid, p_is_owner boolean, p_active boolean, p_since_rev bigint, p_member boolean
)
returns jsonb
language plpgsql
stable
set search_path = public, pg_temp
as $$
declare
  g record;
begin
  select l.id, l.title, l.starts_on, l.ends_on, l.locked_at, l.rev, l.created_at into g
    from public.cost_ledgers l where l.id = p_ledger;
  if not found then
    return jsonb_build_object('error', 'gone');
  end if;
  if p_since_rev is not null and p_since_rev = g.rev then
    return jsonb_build_object('ok', true, 'unchanged', true, 'rev', g.rev);
  end if;
  return jsonb_build_object(
    'ok', true,
    'rev', g.rev,
    'ledger', jsonb_build_object(
      'id', case when p_member then g.id end,
      'title', g.title, 'starts_on', g.starts_on, 'ends_on', g.ends_on,
      'locked', g.locked_at is not null, 'created_at', g.created_at),
    'me', jsonb_build_object('person', p_person, 'owner', p_is_owner, 'active', p_active),
    'people', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'name', p.name,
               'claimed', (p.key_hash is not null or p.user_id is not null),
               'active', p.active,
               'client_ref', case when p_is_owner then p.client_ref end)
             order by p.created_at, p.id)
        from public.cost_ledger_people p where p.ledger_id = p_ledger), '[]'::jsonb),
    'entries', coalesce((
      select jsonb_agg(public.costs_entry_json(e) order by e.created_at, e.id)
        from public.cost_ledger_entries e where e.ledger_id = p_ledger), '[]'::jsonb),
    'settlements', coalesce((
      select jsonb_agg(public.costs_settlement_json(s) order by s.created_at, s.id)
        from public.cost_ledger_settlements s where s.ledger_id = p_ledger), '[]'::jsonb)
  );
end;
$$;

-- Add a cost, or change one the caller wrote (the same client_id). Every
-- field is checked before anything is written, so a refused call leaves the
-- ledger as it was. p_import: the owner's first copy from the phone; a row
-- that is already there is left alone, so a second import changes nothing.
create or replace function public.costs_do_put_entry(
  p_ledger uuid, p_person uuid, p_is_owner boolean, p_active boolean, p_entry jsonb, p_import boolean
)
returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_gate   text;
  v_cid    text;
  v_amount numeric;
  v_desc   text;
  v_paid   uuid;
  v_shares jsonb;
  v_cur    text;
  v_orig   numeric;
  v_rate   numeric;
  v_cat    text;
  v_about  text;
  v_txt    text;
  v_day    date;
  v_old_id uuid;
  v_old_by uuid;
  v_row    public.cost_ledger_entries;
  n        integer;
begin
  if p_entry is null or jsonb_typeof(p_entry) <> 'object' then
    return jsonb_build_object('error', 'bad_entry');
  end if;
  v_gate := public.costs_write_gate(p_ledger, p_person, p_is_owner, p_active);
  if v_gate is not null then
    return jsonb_build_object('error', v_gate);
  end if;

  v_cid := p_entry ->> 'client_id';
  if jsonb_typeof(p_entry -> 'client_id') is distinct from 'string' or v_cid !~ '^[A-Za-z0-9_.:-]{1,64}$' then
    return jsonb_build_object('error', 'bad_client_id');
  end if;

  if jsonb_typeof(p_entry -> 'amount_cents') is distinct from 'number' then
    return jsonb_build_object('error', 'bad_amount');
  end if;
  v_amount := (p_entry ->> 'amount_cents')::numeric;
  if v_amount <> floor(v_amount) or v_amount < 1 or v_amount > 10000000 then
    return jsonb_build_object('error', 'bad_amount');
  end if;

  if jsonb_typeof(p_entry -> 'description') not in ('string', 'null') then
    return jsonb_build_object('error', 'bad_description');
  end if;
  v_desc := btrim(coalesce(p_entry ->> 'description', ''));
  if char_length(v_desc) > 80 or v_desc ~ '[[:cntrl:]]' then
    return jsonb_build_object('error', 'bad_description');
  end if;

  v_txt := lower(coalesce(p_entry ->> 'paid_by', ''));
  if jsonb_typeof(p_entry -> 'paid_by') is distinct from 'string'
     or v_txt !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return jsonb_build_object('error', 'bad_person');
  end if;
  v_paid := v_txt::uuid;

  v_shares := p_entry -> 'shares';
  if not public.cost_shares_ok(v_shares, v_amount::integer) then
    return jsonb_build_object('error', 'bad_shares');
  end if;

  -- The payer and everyone in the split are people of THIS ledger. A person
  -- id from another ledger finds no row here and is refused like a made-up one.
  if not exists (select 1 from public.cost_ledger_people p where p.ledger_id = p_ledger and p.id = v_paid)
     or exists (
       select 1 from jsonb_object_keys(v_shares) as k(id)
        where not exists (
          select 1 from public.cost_ledger_people p where p.ledger_id = p_ledger and p.id = k.id::uuid)
     ) then
    return jsonb_build_object('error', 'bad_person');
  end if;

  if jsonb_typeof(p_entry -> 'currency') not in ('string', 'null') then
    return jsonb_build_object('error', 'bad_currency');
  end if;
  v_cur := coalesce(p_entry ->> 'currency', 'EUR');
  if v_cur !~ '^[A-Z]{3}$' then
    return jsonb_build_object('error', 'bad_currency');
  end if;

  if jsonb_typeof(p_entry -> 'amount_orig') not in ('number', 'null') then
    return jsonb_build_object('error', 'bad_amount');
  end if;
  if jsonb_typeof(p_entry -> 'amount_orig') = 'number' then
    v_orig := (p_entry ->> 'amount_orig')::numeric;
    if v_orig <= 0 or v_orig >= 9999999999 then
      return jsonb_build_object('error', 'bad_amount');
    end if;
    v_orig := nullif(round(v_orig, 2), 0);
  end if;

  if jsonb_typeof(p_entry -> 'rate') not in ('number', 'null') then
    return jsonb_build_object('error', 'bad_rate');
  end if;
  if jsonb_typeof(p_entry -> 'rate') = 'number' then
    v_rate := (p_entry ->> 'rate')::numeric;
    if v_rate <= 0 or v_rate >= 999999 then
      return jsonb_build_object('error', 'bad_rate');
    end if;
    v_rate := nullif(round(v_rate, 8), 0);
  end if;

  if jsonb_typeof(p_entry -> 'category') not in ('string', 'null') then
    return jsonb_build_object('error', 'bad_category');
  end if;
  v_cat := coalesce(p_entry ->> 'category', 'other');
  if v_cat not in ('food', 'transport', 'activities', 'other') then
    return jsonb_build_object('error', 'bad_category');
  end if;

  if jsonb_typeof(p_entry -> 'about') not in ('string', 'null') then
    return jsonb_build_object('error', 'bad_about');
  end if;
  v_about := p_entry ->> 'about';
  if not public.cost_about_ok(v_about) then
    return jsonb_build_object('error', 'bad_about');
  end if;

  if jsonb_typeof(p_entry -> 'spent_on') not in ('string', 'null') then
    return jsonb_build_object('error', 'bad_date');
  end if;
  v_txt := p_entry ->> 'spent_on';
  if v_txt is not null then
    if v_txt !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      return jsonb_build_object('error', 'bad_date');
    end if;
    begin
      v_day := v_txt::date;
    exception when others then
      return jsonb_build_object('error', 'bad_date');
    end;
  end if;

  select e.id, e.created_by_person into v_old_id, v_old_by
    from public.cost_ledger_entries e where e.ledger_id = p_ledger and e.client_id = v_cid;
  if v_old_id is not null then
    if p_import then
      return jsonb_build_object('ok', true, 'already', true);
    end if;
    -- Only its writer changes a cost. The owner may delete one, not rewrite it.
    if v_old_by <> p_person then
      return jsonb_build_object('error', 'not_yours');
    end if;
    update public.cost_ledger_entries e
       set paid_by = v_paid, amount_cents = v_amount::integer, description = v_desc, shares = v_shares,
           currency = v_cur, amount_orig = v_orig, rate = v_rate, category = v_cat, about = v_about,
           spent_on = v_day, updated_at = now()
     where e.id = v_old_id and e.ledger_id = p_ledger
    returning e.* into v_row;
  else
    select count(*) into n from public.cost_ledger_entries e where e.ledger_id = p_ledger;
    if n >= 2000 then
      return jsonb_build_object('error', 'full');
    end if;
    insert into public.cost_ledger_entries
      (ledger_id, client_id, paid_by, amount_cents, description, shares, currency, amount_orig, rate,
       category, about, spent_on, created_by_person)
    values
      (p_ledger, v_cid, v_paid, v_amount::integer, v_desc, v_shares, v_cur, v_orig, v_rate,
       v_cat, v_about, v_day, p_person)
    returning * into v_row;
  end if;

  return jsonb_build_object('ok', true, 'rev', public.costs_bump(p_ledger), 'entry', public.costs_entry_json(v_row));
end;
$$;

-- Remove a cost: its writer, or the ledger's owner. Removing one that is
-- not there is a success, so a retry after a lost answer is calm.
create or replace function public.costs_do_delete_entry(
  p_ledger uuid, p_person uuid, p_is_owner boolean, p_active boolean, p_client_id text
)
returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_gate   text;
  v_old_id uuid;
  v_old_by uuid;
begin
  v_gate := public.costs_write_gate(p_ledger, p_person, p_is_owner, p_active);
  if v_gate is not null then
    return jsonb_build_object('error', v_gate);
  end if;
  if p_client_id is null or p_client_id !~ '^[A-Za-z0-9_.:-]{1,64}$' then
    return jsonb_build_object('error', 'bad_client_id');
  end if;
  select e.id, e.created_by_person into v_old_id, v_old_by
    from public.cost_ledger_entries e where e.ledger_id = p_ledger and e.client_id = p_client_id;
  if v_old_id is null then
    return jsonb_build_object('ok', true, 'already', true);
  end if;
  if not p_is_owner and v_old_by <> p_person then
    return jsonb_build_object('error', 'not_yours');
  end if;
  delete from public.cost_ledger_entries e where e.id = v_old_id and e.ledger_id = p_ledger;
  return jsonb_build_object('ok', true, 'rev', public.costs_bump(p_ledger));
end;
$$;

-- "Mark as paid": one of the two people in the transfer, as 058. The owner
-- may write any, because the first copy from the phone carries marks
-- between other people. A mark is never changed: the same client_id twice
-- is a success and writes nothing.
create or replace function public.costs_do_put_settlement(
  p_ledger uuid, p_person uuid, p_is_owner boolean, p_active boolean, p_settlement jsonb
)
returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_gate   text;
  v_cid    text;
  v_amount numeric;
  v_from_t text;
  v_to_t   text;
  v_from   uuid;
  v_to     uuid;
  v_row    public.cost_ledger_settlements;
  n        integer;
begin
  if p_settlement is null or jsonb_typeof(p_settlement) <> 'object' then
    return jsonb_build_object('error', 'bad_settlement');
  end if;
  v_gate := public.costs_write_gate(p_ledger, p_person, p_is_owner, p_active);
  if v_gate is not null then
    return jsonb_build_object('error', v_gate);
  end if;

  v_cid := p_settlement ->> 'client_id';
  if jsonb_typeof(p_settlement -> 'client_id') is distinct from 'string' or v_cid !~ '^[A-Za-z0-9_.:-]{1,64}$' then
    return jsonb_build_object('error', 'bad_client_id');
  end if;
  if jsonb_typeof(p_settlement -> 'amount_cents') is distinct from 'number' then
    return jsonb_build_object('error', 'bad_amount');
  end if;
  v_amount := (p_settlement ->> 'amount_cents')::numeric;
  if v_amount <> floor(v_amount) or v_amount < 1 or v_amount > 10000000 then
    return jsonb_build_object('error', 'bad_amount');
  end if;

  v_from_t := lower(coalesce(p_settlement ->> 'from_person', ''));
  v_to_t := lower(coalesce(p_settlement ->> 'to_person', ''));
  if jsonb_typeof(p_settlement -> 'from_person') is distinct from 'string'
     or jsonb_typeof(p_settlement -> 'to_person') is distinct from 'string'
     or v_from_t !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or v_to_t !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or v_from_t = v_to_t then
    return jsonb_build_object('error', 'bad_person');
  end if;
  v_from := v_from_t::uuid;
  v_to := v_to_t::uuid;
  if (select count(*) from public.cost_ledger_people p
       where p.ledger_id = p_ledger and p.id in (v_from, v_to)) <> 2 then
    return jsonb_build_object('error', 'bad_person');
  end if;
  if not p_is_owner and p_person not in (v_from, v_to) then
    return jsonb_build_object('error', 'not_yours');
  end if;

  select s.* into v_row from public.cost_ledger_settlements s where s.ledger_id = p_ledger and s.client_id = v_cid;
  if found then
    return jsonb_build_object('ok', true, 'already', true, 'settlement', public.costs_settlement_json(v_row));
  end if;
  select count(*) into n from public.cost_ledger_settlements s where s.ledger_id = p_ledger;
  if n >= 500 then
    return jsonb_build_object('error', 'full');
  end if;
  insert into public.cost_ledger_settlements (ledger_id, client_id, from_person, to_person, amount_cents, created_by_person)
  values (p_ledger, v_cid, v_from, v_to, v_amount::integer, p_person)
  returning * into v_row;

  return jsonb_build_object('ok', true, 'rev', public.costs_bump(p_ledger), 'settlement', public.costs_settlement_json(v_row));
end;
$$;

-- Take a "paid" mark back: only whoever made it.
create or replace function public.costs_do_delete_settlement(
  p_ledger uuid, p_person uuid, p_is_owner boolean, p_active boolean, p_client_id text
)
returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_gate   text;
  v_old_id uuid;
  v_old_by uuid;
begin
  v_gate := public.costs_write_gate(p_ledger, p_person, p_is_owner, p_active);
  if v_gate is not null then
    return jsonb_build_object('error', v_gate);
  end if;
  if p_client_id is null or p_client_id !~ '^[A-Za-z0-9_.:-]{1,64}$' then
    return jsonb_build_object('error', 'bad_client_id');
  end if;
  select s.id, s.created_by_person into v_old_id, v_old_by
    from public.cost_ledger_settlements s where s.ledger_id = p_ledger and s.client_id = p_client_id;
  if v_old_id is null then
    return jsonb_build_object('ok', true, 'already', true);
  end if;
  if v_old_by <> p_person then
    return jsonb_build_object('error', 'not_yours');
  end if;
  delete from public.cost_ledger_settlements s where s.id = v_old_id and s.ledger_id = p_ledger;
  return jsonb_build_object('ok', true, 'rev', public.costs_bump(p_ledger));
end;
$$;

-- ------------------------------------------- for anyone holding the link
-- SECURITY DEFINER, search_path pinned, granted to anon and authenticated.
-- None takes a ledger id. coalesce(p_token, '') keeps a null token on the
-- token path, where it is one more unknown token.

create or replace function public.costs_open(p_token text, p_key text default null, p_since_rev bigint default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  a record;
begin
  select * into a from public.costs_actor(coalesce(p_token, ''), p_key, null);
  if a.o_err is not null then
    return jsonb_build_object('error', a.o_err);
  end if;
  return public.costs_snapshot(a.o_ledger, a.o_person, a.o_owner, a.o_active, p_since_rev, false);
end;
$$;

-- "Who are you?": pick a name nobody holds yet (p_person) or type one
-- (p_name). Signed out, the answer carries a guest key, shown this once and
-- stored only as a hash; signed in, the person is tied to the account and
-- there is no key.
create or replace function public.costs_join(p_token text, p_name text default null, p_person uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  a         record;
  v_me      uuid := auth.uid();
  v_ip      text;
  v_locked  timestamptz;
  v_name    text;
  v_id      uuid;
  v_claimed boolean;
  v_active  boolean;
  v_key     text;
  n         integer;
begin
  select * into a from public.costs_actor(coalesce(p_token, ''), null, null);
  if a.o_err is not null then
    return jsonb_build_object('error', a.o_err);
  end if;
  -- An account that is already one of the people is not given a second name.
  if a.o_person is not null then
    return jsonb_build_object('ok', true, 'already', true, 'person', a.o_person, 'key', null);
  end if;

  v_ip := public.costs_ip_bucket();
  if public.costs_limited(v_ip, 'join', 10, interval '1 hour') then
    return jsonb_build_object('error', 'too_many');
  end if;
  perform public.costs_note(v_ip, 'join');

  select g.locked_at into v_locked from public.cost_ledgers g where g.id = a.o_ledger for update;
  if not found then
    return jsonb_build_object('error', 'gone');
  end if;
  if v_locked is not null then
    return jsonb_build_object('error', 'locked');
  end if;

  if p_person is not null then
    -- Bound to the link's ledger: a person id of another ledger is "no such person".
    select p.id, (p.key_hash is not null or p.user_id is not null), p.active into v_id, v_claimed, v_active
      from public.cost_ledger_people p where p.ledger_id = a.o_ledger and p.id = p_person;
    if v_id is null then
      return jsonb_build_object('error', 'no_person');
    end if;
    if v_claimed or not v_active then
      return jsonb_build_object('error', 'taken');
    end if;
  else
    v_name := public.costs_clean_name(p_name);
    if not public.cost_name_ok(v_name) then
      return jsonb_build_object('error', 'bad_name');
    end if;
    select p.id, (p.key_hash is not null or p.user_id is not null), p.active into v_id, v_claimed, v_active
      from public.cost_ledger_people p
     where p.ledger_id = a.o_ledger and lower(p.name) = lower(v_name)
     order by (p.key_hash is null and p.user_id is null) desc, p.created_at
     limit 1;
    if v_id is not null then
      if v_claimed or not v_active then
        return jsonb_build_object('error', 'taken');
      end if;
    else
      select count(*) into n from public.cost_ledger_people p where p.ledger_id = a.o_ledger;
      if n >= 30 then
        return jsonb_build_object('error', 'full');
      end if;
      insert into public.cost_ledger_people (ledger_id, name) values (a.o_ledger, v_name) returning id into v_id;
    end if;
  end if;

  if v_me is not null then
    update public.cost_ledger_people p set user_id = v_me, updated_at = now()
     where p.id = v_id and p.ledger_id = a.o_ledger;
  else
    v_key := public.costs_new_secret();
    update public.cost_ledger_people p set key_hash = public.costs_hash(v_key), updated_at = now()
     where p.id = v_id and p.ledger_id = a.o_ledger;
  end if;

  return jsonb_build_object('ok', true, 'person', v_id, 'key', v_key, 'rev', public.costs_bump(a.o_ledger));
end;
$$;

create or replace function public.costs_put_entry(p_token text, p_key text, p_entry jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  a record;
begin
  select * into a from public.costs_actor(coalesce(p_token, ''), p_key, null);
  if a.o_err is not null then
    return jsonb_build_object('error', a.o_err);
  end if;
  return public.costs_do_put_entry(a.o_ledger, a.o_person, a.o_owner, a.o_active, p_entry, false);
end;
$$;

create or replace function public.costs_delete_entry(p_token text, p_key text, p_client_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  a record;
begin
  select * into a from public.costs_actor(coalesce(p_token, ''), p_key, null);
  if a.o_err is not null then
    return jsonb_build_object('error', a.o_err);
  end if;
  return public.costs_do_delete_entry(a.o_ledger, a.o_person, a.o_owner, a.o_active, p_client_id);
end;
$$;

create or replace function public.costs_put_settlement(p_token text, p_key text, p_settlement jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  a record;
begin
  select * into a from public.costs_actor(coalesce(p_token, ''), p_key, null);
  if a.o_err is not null then
    return jsonb_build_object('error', a.o_err);
  end if;
  return public.costs_do_put_settlement(a.o_ledger, a.o_person, a.o_owner, a.o_active, p_settlement);
end;
$$;

create or replace function public.costs_delete_settlement(p_token text, p_key text, p_client_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  a record;
begin
  select * into a from public.costs_actor(coalesce(p_token, ''), p_key, null);
  if a.o_err is not null then
    return jsonb_build_object('error', a.o_err);
  end if;
  return public.costs_do_delete_settlement(a.o_ledger, a.o_person, a.o_owner, a.o_active, p_client_id);
end;
$$;

-- ------------------------------------------------------- for accounts
-- Granted to authenticated only. The member forms take a ledger id and
-- work only for the ledger's owner and the people tied to an account, so
-- they keep working after every link is revoked.

create or replace function public.costs_member_open(p_ledger uuid, p_since_rev bigint default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  a record;
begin
  select * into a from public.costs_actor(null, null, p_ledger);
  if a.o_err is not null then
    return jsonb_build_object('error', a.o_err);
  end if;
  return public.costs_snapshot(a.o_ledger, a.o_person, a.o_owner, a.o_active, p_since_rev, true);
end;
$$;

create or replace function public.costs_member_put_entry(p_ledger uuid, p_entry jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  a record;
begin
  select * into a from public.costs_actor(null, null, p_ledger);
  if a.o_err is not null then
    return jsonb_build_object('error', a.o_err);
  end if;
  return public.costs_do_put_entry(a.o_ledger, a.o_person, a.o_owner, a.o_active, p_entry, false);
end;
$$;

create or replace function public.costs_member_delete_entry(p_ledger uuid, p_client_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  a record;
begin
  select * into a from public.costs_actor(null, null, p_ledger);
  if a.o_err is not null then
    return jsonb_build_object('error', a.o_err);
  end if;
  return public.costs_do_delete_entry(a.o_ledger, a.o_person, a.o_owner, a.o_active, p_client_id);
end;
$$;

create or replace function public.costs_member_put_settlement(p_ledger uuid, p_settlement jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  a record;
begin
  select * into a from public.costs_actor(null, null, p_ledger);
  if a.o_err is not null then
    return jsonb_build_object('error', a.o_err);
  end if;
  return public.costs_do_put_settlement(a.o_ledger, a.o_person, a.o_owner, a.o_active, p_settlement);
end;
$$;

create or replace function public.costs_member_delete_settlement(p_ledger uuid, p_client_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  a record;
begin
  select * into a from public.costs_actor(null, null, p_ledger);
  if a.o_err is not null then
    return jsonb_build_object('error', a.o_err);
  end if;
  return public.costs_do_delete_settlement(a.o_ledger, a.o_person, a.o_owner, a.o_active, p_client_id);
end;
$$;

-- The ledgers the account owns or is a person of. The trip and the phone's
-- reference go to the owner only: they are the owner's.
create or replace function public.costs_my_ledgers()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', g.id, 'title', g.title,
           'owner', g.owner_id = auth.uid(),
           'client_ref', case when g.owner_id = auth.uid() then g.client_ref end,
           'trip_plan_id', case when g.owner_id = auth.uid() then g.trip_plan_id end,
           'person', (select p.id from public.cost_ledger_people p
                       where p.ledger_id = g.id and p.user_id = auth.uid()),
           'locked', g.locked_at is not null, 'rev', g.rev,
           'starts_on', g.starts_on, 'ends_on', g.ends_on, 'created_at', g.created_at)
         order by g.created_at desc, g.id), '[]'::jsonb)
    from public.cost_ledgers g
   where auth.uid() is not null
     and (g.owner_id = auth.uid() or exists (
           select 1 from public.cost_ledger_people p where p.ledger_id = g.id and p.user_id = auth.uid()));
$$;

-- A guest who signs up keeps their name: the person row moves from the
-- guest key to the account. Costs point at the person, so nothing is
-- rewritten and nothing can double.
create or replace function public.costs_claim(p_token text, p_key text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  a        record;
  v_me     uuid := auth.uid();
  v_locked timestamptz;
  v_id     uuid;
begin
  if v_me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select * into a from public.costs_actor(coalesce(p_token, ''), null, null);
  if a.o_err is not null then
    return jsonb_build_object('error', a.o_err);
  end if;
  if a.o_person is not null then
    return jsonb_build_object('error', 'already_member', 'ledger', a.o_ledger, 'person', a.o_person);
  end if;
  select g.locked_at into v_locked from public.cost_ledgers g where g.id = a.o_ledger for update;
  if v_locked is not null then
    return jsonb_build_object('error', 'locked');
  end if;
  if p_key is not null and p_key ~ '^[0-9a-f]{64}$' then
    select p.id into v_id from public.cost_ledger_people p
     where p.ledger_id = a.o_ledger and p.key_hash = public.costs_hash(p_key) and p.user_id is null;
  end if;
  if v_id is null then
    return jsonb_build_object('error', 'no_person');
  end if;
  update public.cost_ledger_people p set user_id = v_me, key_hash = null, updated_at = now()
   where p.id = v_id and p.ledger_id = a.o_ledger;
  return jsonb_build_object('ok', true, 'ledger', a.o_ledger, 'person', v_id, 'rev', public.costs_bump(a.o_ledger));
end;
$$;

-- ------------------------------------------------------- for the owner

-- A new link. The token is in this answer and nowhere else: only its hash
-- is kept, so it cannot be shown again. At most 3 live links a ledger.
create or replace function public.costs_create_link(p_ledger uuid, p_expires_at timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_token text;
  v_id    uuid;
  v_at    timestamptz;
  n       integer;
begin
  perform public.costs_own(p_ledger);
  if p_expires_at is not null and p_expires_at <= now() then
    return jsonb_build_object('error', 'bad_expiry');
  end if;
  select count(*) into n from public.cost_ledger_links k
   where k.ledger_id = p_ledger and k.revoked_at is null and (k.expires_at is null or k.expires_at > now());
  if n >= 3 then
    return jsonb_build_object('error', 'too_many_links');
  end if;
  v_token := public.costs_new_secret();
  insert into public.cost_ledger_links (ledger_id, token_hash, created_by, expires_at)
  values (p_ledger, public.costs_hash(v_token), auth.uid(), p_expires_at)
  returning id, created_at into v_id, v_at;
  return jsonb_build_object('ok', true, 'id', v_id, 'token', v_token, 'created_at', v_at, 'expires_at', p_expires_at);
end;
$$;

-- The live links, never a token or its hash.
create or replace function public.costs_list_links(p_ledger uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.costs_own(p_ledger);
  return jsonb_build_object('ok', true, 'links', coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', k.id, 'created_at', k.created_at, 'expires_at', k.expires_at,
             'last_used_at', k.last_used_at, 'uses', k.uses)
           order by k.created_at desc, k.id)
      from public.cost_ledger_links k
     where k.ledger_id = p_ledger and k.revoked_at is null and (k.expires_at is null or k.expires_at > now())
  ), '[]'::jsonb));
end;
$$;

-- Withdraw one link, or every live link (p_link null). Guest keys die with
-- the last link; people tied to an account stay.
create or replace function public.costs_revoke_link(p_ledger uuid, p_link uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  n integer;
begin
  perform public.costs_own(p_ledger);
  update public.cost_ledger_links k set revoked_at = now()
   where k.ledger_id = p_ledger and k.revoked_at is null and (p_link is null or k.id = p_link)
     -- A link that already ended is dead; leaving it out keeps `revoked` the count of live links withdrawn.
     and (k.expires_at is null or k.expires_at > now());
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'revoked', n);
end;
$$;

-- Withdraw one link and make its replacement in one step, so there is no
-- moment with both alive or neither.
create or replace function public.costs_rotate_link(p_ledger uuid, p_link uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  n integer;
begin
  perform public.costs_own(p_ledger);
  update public.cost_ledger_links k set revoked_at = now()
   where k.ledger_id = p_ledger and k.id = p_link and k.revoked_at is null;
  get diagnostics n = row_count;
  if n = 0 then
    return jsonb_build_object('error', 'gone');
  end if;
  return public.costs_create_link(p_ledger, null);
end;
$$;

-- Locked: everyone still reads, nobody writes (the owner unlocks first).
create or replace function public.costs_set_locked(p_ledger uuid, p_locked boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.costs_own(p_ledger);
  update public.cost_ledgers g
     set locked_at = case when coalesce(p_locked, false) then coalesce(g.locked_at, now()) end
   where g.id = p_ledger;
  return jsonb_build_object('ok', true, 'locked', coalesce(p_locked, false), 'rev', public.costs_bump(p_ledger));
end;
$$;

create or replace function public.costs_rename_ledger(p_ledger uuid, p_title text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_title text := public.costs_clean_name(p_title);
begin
  perform public.costs_own(p_ledger);
  if char_length(v_title) > 80 or v_title ~ '[[:cntrl:]]' then
    return jsonb_build_object('error', 'bad_title');
  end if;
  update public.cost_ledgers g set title = v_title where g.id = p_ledger;
  return jsonb_build_object('ok', true, 'title', v_title, 'rev', public.costs_bump(p_ledger));
end;
$$;

-- The owner's hand on the people. p_action:
--   add         a new unclaimed name (p_name)
--   rename      p_person gets p_name
--   reset       p_person loses its guest key or account: for a lost phone
--               or a squatted name; the name can be picked again
--   deactivate  p_person can no longer write and stays in the balances,
--               because money cannot vanish
--   activate    the opposite
--   remove      only a person in no cost, split or transfer
-- The owner's own person cannot be reset, deactivated or removed.
create or replace function public.costs_person_admin(
  p_ledger uuid, p_action text, p_person uuid default null, p_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me   uuid := auth.uid();
  v_name text := public.costs_clean_name(p_name);
  v_id   uuid;
  v_user uuid;
  n      integer;
begin
  perform public.costs_own(p_ledger);
  if p_action is null or p_action not in ('add', 'rename', 'reset', 'deactivate', 'activate', 'remove') then
    return jsonb_build_object('error', 'bad_action');
  end if;

  if p_action = 'add' then
    if not public.cost_name_ok(v_name) then
      return jsonb_build_object('error', 'bad_name');
    end if;
    if exists (select 1 from public.cost_ledger_people p
                where p.ledger_id = p_ledger and lower(p.name) = lower(v_name)) then
      return jsonb_build_object('error', 'name_taken');
    end if;
    select count(*) into n from public.cost_ledger_people p where p.ledger_id = p_ledger;
    if n >= 30 then
      return jsonb_build_object('error', 'full');
    end if;
    insert into public.cost_ledger_people (ledger_id, name) values (p_ledger, v_name) returning id into v_id;
    return jsonb_build_object('ok', true, 'person', v_id, 'rev', public.costs_bump(p_ledger));
  end if;

  -- Bound to this ledger: the owner of one ledger cannot touch a person of another.
  select p.id, p.user_id into v_id, v_user
    from public.cost_ledger_people p where p.ledger_id = p_ledger and p.id = p_person;
  if v_id is null then
    return jsonb_build_object('error', 'no_person');
  end if;

  if p_action = 'rename' then
    if not public.cost_name_ok(v_name) then
      return jsonb_build_object('error', 'bad_name');
    end if;
    if exists (select 1 from public.cost_ledger_people p
                where p.ledger_id = p_ledger and p.id <> v_id and lower(p.name) = lower(v_name)) then
      return jsonb_build_object('error', 'name_taken');
    end if;
    update public.cost_ledger_people p set name = v_name, updated_at = now() where p.id = v_id and p.ledger_id = p_ledger;
    return jsonb_build_object('ok', true, 'person', v_id, 'rev', public.costs_bump(p_ledger));
  end if;

  if p_action = 'activate' then
    update public.cost_ledger_people p set active = true, updated_at = now() where p.id = v_id and p.ledger_id = p_ledger;
    return jsonb_build_object('ok', true, 'person', v_id, 'rev', public.costs_bump(p_ledger));
  end if;

  if v_user is not null and v_user = v_me then
    return jsonb_build_object('error', 'is_owner');
  end if;

  if p_action = 'reset' then
    update public.cost_ledger_people p set key_hash = null, user_id = null, updated_at = now()
     where p.id = v_id and p.ledger_id = p_ledger;
  elsif p_action = 'deactivate' then
    update public.cost_ledger_people p set active = false, updated_at = now() where p.id = v_id and p.ledger_id = p_ledger;
  else
    if exists (select 1 from public.cost_ledger_entries e
                where e.ledger_id = p_ledger
                  and (e.paid_by = v_id or e.created_by_person = v_id or e.shares ? v_id::text))
       or exists (select 1 from public.cost_ledger_settlements s
                   where s.ledger_id = p_ledger and v_id in (s.from_person, s.to_person, s.created_by_person)) then
      return jsonb_build_object('error', 'in_use');
    end if;
    delete from public.cost_ledger_people p where p.id = v_id and p.ledger_id = p_ledger;
  end if;
  return jsonb_build_object('ok', true, 'person', v_id, 'rev', public.costs_bump(p_ledger));
end;
$$;

create or replace function public.costs_delete_ledger(p_ledger uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.costs_own(p_ledger);
  delete from public.cost_ledgers g where g.id = p_ledger and g.owner_id = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;

-- Make a ledger and copy the phone's costs into it, or send the rest of a
-- copy that was cut short: the ledger is found again by (owner,
-- p_client_ref), people by their ref, costs and marks by client_id, and
-- whatever is already there is left as it is. So a second call with the
-- same input writes nothing.
--   p_people       [{ "ref": "me", "name": "Bas", "me": true }, { "ref": "p0", "name": "Tom" }]
--                  exactly one "me" when the ledger is new
--   p_entries      costs_put_entry's shape, people named by ref
--   p_settlements  costs_put_settlement's shape, people named by ref
--   p_with_link    also make the first link, only when the ledger is new
-- Bad input found before anything is written answers { "error": ... }. A
-- bad cost or mark found halfway RAISES ('costs_import:<word>', the
-- client_id in the detail), so the whole call rolls back and no half
-- import is left behind.
create or replace function public.costs_create_ledger(
  p_client_ref  text,
  p_title       text default '',
  p_plan        uuid default null,
  p_people      jsonb default '[]'::jsonb,
  p_entries     jsonb default '[]'::jsonb,
  p_settlements jsonb default '[]'::jsonb,
  p_starts_on   date default null,
  p_ends_on     date default null,
  p_with_link   boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me        uuid := auth.uid();
  v_title     text := public.costs_clean_name(p_title);
  v_people    jsonb := coalesce(p_people, '[]'::jsonb);
  v_entries   jsonb := coalesce(p_entries, '[]'::jsonb);
  v_marks     jsonb := coalesce(p_settlements, '[]'::jsonb);
  v_ledger    uuid;
  v_locked    timestamptz;
  v_created   boolean := false;
  v_me_person uuid;
  v_me_ref    text;
  v_me_count  integer;
  v_el        jsonb;
  v_ref       text;
  v_map       jsonb;
  v_res       jsonb;
  v_link      jsonb;
  v_rev       bigint;
  n           integer;
begin
  if v_me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if p_client_ref is null or p_client_ref !~ '^[A-Za-z0-9_.:-]{1,64}$' then
    return jsonb_build_object('error', 'bad_ref');
  end if;
  if char_length(v_title) > 80 or v_title ~ '[[:cntrl:]]' then
    return jsonb_build_object('error', 'bad_title');
  end if;
  if p_starts_on is not null and p_ends_on is not null and p_ends_on < p_starts_on then
    return jsonb_build_object('error', 'bad_dates');
  end if;
  if jsonb_typeof(v_people) <> 'array' or jsonb_array_length(v_people) > 30 then
    return jsonb_build_object('error', 'bad_people');
  end if;
  if jsonb_typeof(v_entries) <> 'array' or jsonb_array_length(v_entries) > 2000 then
    return jsonb_build_object('error', 'bad_entries');
  end if;
  if jsonb_typeof(v_marks) <> 'array' or jsonb_array_length(v_marks) > 500 then
    return jsonb_build_object('error', 'bad_settlements');
  end if;
  for v_el in select * from jsonb_array_elements(v_people) loop
    if jsonb_typeof(v_el) <> 'object'
       or jsonb_typeof(v_el -> 'ref') is distinct from 'string'
       or (v_el ->> 'ref') !~ '^[A-Za-z0-9_.:-]{1,64}$'
       or not public.cost_name_ok(public.costs_clean_name(v_el ->> 'name')) then
      return jsonb_build_object('error', 'bad_people');
    end if;
  end loop;
  if (select count(distinct e.v ->> 'ref') from jsonb_array_elements(v_people) as e(v)) <> jsonb_array_length(v_people) then
    return jsonb_build_object('error', 'bad_people');
  end if;
  select count(*), min(e.v ->> 'ref') into v_me_count, v_me_ref
    from jsonb_array_elements(v_people) as e(v) where e.v -> 'me' = 'true'::jsonb;
  if v_me_count > 1 then
    return jsonb_build_object('error', 'bad_people');
  end if;
  -- Only the caller's own trip can be tied to the ledger.
  if p_plan is not null and not exists (
       select 1 from public.trip_plans t where t.id = p_plan and t.user_id = v_me) then
    return jsonb_build_object('error', 'not_your_trip');
  end if;

  -- One create at a time per account, so two taps make one ledger.
  perform pg_advisory_xact_lock(hashtextextended('cost_ledgers:' || v_me::text, 0));
  select g.id, g.locked_at into v_ledger, v_locked
    from public.cost_ledgers g where g.owner_id = v_me and g.client_ref = p_client_ref for update;
  if v_ledger is null then
    if v_me_count <> 1 then
      return jsonb_build_object('error', 'bad_people');
    end if;
    select count(*) into n from public.cost_ledgers g where g.owner_id = v_me;
    if n >= 50 then
      return jsonb_build_object('error', 'too_many_ledgers');
    end if;
    insert into public.cost_ledgers (owner_id, trip_plan_id, client_ref, title, starts_on, ends_on)
    values (v_me, p_plan, p_client_ref, v_title, p_starts_on, p_ends_on)
    returning id into v_ledger;
    v_created := true;
  elsif v_locked is not null then
    return jsonb_build_object('error', 'locked');
  end if;

  -- From here on something may have been written: a refusal raises.
  select p.id into v_me_person
    from public.cost_ledger_people p where p.ledger_id = v_ledger and p.user_id = v_me;
  for v_el in select * from jsonb_array_elements(v_people) loop
    v_ref := v_el ->> 'ref';
    if exists (select 1 from public.cost_ledger_people p where p.ledger_id = v_ledger and p.client_ref = v_ref) then
      continue;
    end if;
    if v_el -> 'me' = 'true'::jsonb then
      if v_me_person is null then
        insert into public.cost_ledger_people (ledger_id, name, user_id, client_ref)
        values (v_ledger, public.costs_clean_name(v_el ->> 'name'), v_me, v_ref)
        returning id into v_me_person;
      end if;
      continue;
    end if;
    select count(*) into n from public.cost_ledger_people p where p.ledger_id = v_ledger;
    if n >= 30 then
      raise exception 'costs_import:full' using errcode = 'P0001';
    end if;
    insert into public.cost_ledger_people (ledger_id, name, client_ref)
    values (v_ledger, public.costs_clean_name(v_el ->> 'name'), v_ref);
  end loop;
  if v_me_person is null then
    raise exception 'costs_import:bad_people' using errcode = 'P0001';
  end if;

  select coalesce(jsonb_object_agg(p.client_ref, p.id), '{}'::jsonb) into v_map
    from public.cost_ledger_people p where p.ledger_id = v_ledger and p.client_ref is not null;
  -- "me" always means the owner's person, whatever ref an older copy used.
  if v_me_ref is not null then
    v_map := v_map || jsonb_build_object(v_me_ref, v_me_person);
  end if;

  for v_el in select * from jsonb_array_elements(v_entries) loop
    v_res := public.costs_do_put_entry(v_ledger, v_me_person, true, true, public.costs_map_refs(v_el, v_map), true);
    if v_res ? 'error' then
      raise exception 'costs_import:%', v_res ->> 'error'
        using errcode = 'P0001', detail = left(coalesce(v_el ->> 'client_id', ''), 64);
    end if;
  end loop;
  for v_el in select * from jsonb_array_elements(v_marks) loop
    v_res := public.costs_do_put_settlement(v_ledger, v_me_person, true, true, public.costs_map_refs(v_el, v_map));
    if v_res ? 'error' then
      raise exception 'costs_import:%', v_res ->> 'error'
        using errcode = 'P0001', detail = left(coalesce(v_el ->> 'client_id', ''), 64);
    end if;
  end loop;

  if v_created and coalesce(p_with_link, false) then
    v_link := public.costs_create_link(v_ledger, null) - 'ok'::text;
  end if;
  select g.rev into v_rev from public.cost_ledgers g where g.id = v_ledger;
  return jsonb_build_object(
    'ok', true, 'ledger', v_ledger, 'created', v_created, 'me', v_me_person,
    'people', v_map, 'rev', v_rev, 'link', v_link);
end;
$$;

-- ------------------------------------------------------- execute grants
-- Postgres gives EXECUTE on a new function to PUBLIC, and Supabase's
-- defaults add anon and authenticated. Take all of it back from every
-- function of this file first, by name pattern so none can be forgotten,
-- then grant only what each role needs.
do $$
declare
  f regprocedure;
  s text;
begin
  for f in
    select p.oid::regprocedure
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and (p.proname like 'cost\_%' or p.proname like 'costs\_%')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;

  foreach s in array array[
    'costs_open(text, text, bigint)',
    'costs_join(text, text, uuid)',
    'costs_put_entry(text, text, jsonb)',
    'costs_delete_entry(text, text, text)',
    'costs_put_settlement(text, text, jsonb)',
    'costs_delete_settlement(text, text, text)'
  ] loop
    execute format('grant execute on function public.%s to anon, authenticated', s);
  end loop;

  foreach s in array array[
    'costs_create_ledger(text, text, uuid, jsonb, jsonb, jsonb, date, date, boolean)',
    'costs_my_ledgers()',
    'costs_member_open(uuid, bigint)',
    'costs_member_put_entry(uuid, jsonb)',
    'costs_member_delete_entry(uuid, text)',
    'costs_member_put_settlement(uuid, jsonb)',
    'costs_member_delete_settlement(uuid, text)',
    'costs_claim(text, text)',
    'costs_create_link(uuid, timestamptz)',
    'costs_list_links(uuid)',
    'costs_revoke_link(uuid, uuid)',
    'costs_rotate_link(uuid, uuid)',
    'costs_set_locked(uuid, boolean)',
    'costs_rename_ledger(uuid, text)',
    'costs_person_admin(uuid, text, uuid, text)',
    'costs_delete_ledger(uuid)',
    -- The check on group_trip_expenses.about below runs as the member who
    -- writes the row (that table is open to members under 058's policies),
    -- as group_shares_ok does in 077. Pure text in, boolean out.
    'cost_about_ok(text)'
  ] loop
    execute format('grant execute on function public.%s to authenticated', s);
  end loop;
end $$;

-- ----------------------------------------- the group ledger learns `about`
-- Which plan line a cost pays for (the flight, a stop's bed, a leg), so
-- "Paid so far" counts a plan line once. Nullable: 058's and 077's rows
-- and clients read and write as before.
alter table public.group_trip_expenses add column if not exists about text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'group_trip_expenses_about_check') then
    alter table public.group_trip_expenses add constraint group_trip_expenses_about_check
      check (public.cost_about_ok(about));
  end if;
end $$;
-- 077 lets the writer or the group's owner correct a spend, column by
-- column; `about` joins that list. 077's update policy still decides who.
grant update (about) on public.group_trip_expenses to authenticated;

-- ---------------------------------------------------------------- self-check
do $$
declare
  t   text;
  s   text;
  bad text;
begin
  foreach t in array array['cost_ledgers', 'cost_ledger_people', 'cost_ledger_entries',
                           'cost_ledger_settlements', 'cost_ledger_links', 'cost_ledger_attempts',
                           'cost_ledger_salt'] loop
    if not exists (select 1 from pg_tables where schemaname = 'public' and tablename = t and rowsecurity) then
      raise exception 'row level security is off on %', t;
    end if;
    if exists (select 1 from pg_policies where schemaname = 'public' and tablename = t) then
      raise exception '% must have no policy: it is closed', t;
    end if;
    foreach s in array array['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger'] loop
      if has_table_privilege('anon', 'public.' || t, s) or has_table_privilege('authenticated', 'public.' || t, s) then
        raise exception 'a client role holds % on %', s, t;
      end if;
    end loop;
    if exists (
      select 1 from information_schema.column_privileges
       where table_schema = 'public' and table_name = t and grantee in ('anon', 'authenticated', 'PUBLIC')
    ) then
      raise exception 'a client role holds a column grant on %', t;
    end if;
  end loop;

  select string_agg(p.oid::regprocedure::text, ', ') into bad
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and (p.proname like 'cost\_%' or p.proname like 'costs\_%')
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) as c where c like 'search_path=%');
  if bad is not null then
    raise exception 'no pinned search_path on: %', bad;
  end if;

  -- anon runs the six link functions and nothing else of this file.
  select string_agg(p.oid::regprocedure::text, ', ') into bad
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and (p.proname like 'cost\_%' or p.proname like 'costs\_%')
     and has_function_privilege('anon', p.oid, 'execute')
     and p.proname not in ('costs_open', 'costs_join', 'costs_put_entry', 'costs_delete_entry',
                           'costs_put_settlement', 'costs_delete_settlement');
  if bad is not null then
    raise exception 'anon can run: %', bad;
  end if;
  -- No client role runs an internal function.
  select string_agg(p.oid::regprocedure::text, ', ') into bad
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('costs_actor', 'costs_own', 'costs_write_gate', 'costs_bump', 'costs_snapshot',
                       'costs_do_put_entry', 'costs_do_delete_entry', 'costs_do_put_settlement',
                       'costs_do_delete_settlement', 'costs_hash', 'costs_new_secret', 'costs_clean_name',
                       'costs_ip_bucket', 'costs_limited', 'costs_note', 'costs_entry_json',
                       'costs_settlement_json', 'costs_map_refs', 'cost_name_ok', 'cost_shares_ok')
     and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'));
  if bad is not null then
    raise exception 'a client role can run an internal function: %', bad;
  end if;
  if not has_function_privilege('anon', 'public.costs_open(text, text, bigint)', 'execute')
     or not has_function_privilege('authenticated', 'public.costs_put_entry(text, text, jsonb)', 'execute')
     or not has_function_privilege('authenticated', 'public.costs_create_ledger(text, text, uuid, jsonb, jsonb, jsonb, date, date, boolean)', 'execute') then
    raise exception 'a grant the app needs is missing';
  end if;
  -- Internal functions must not be SECURITY DEFINER: they trust their arguments.
  select string_agg(p.oid::regprocedure::text, ', ') into bad
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef
     and p.proname in ('costs_actor', 'costs_own', 'costs_write_gate', 'costs_bump', 'costs_snapshot',
                       'costs_do_put_entry', 'costs_do_delete_entry', 'costs_do_put_settlement',
                       'costs_do_delete_settlement');
  if bad is not null then
    raise exception 'an internal function is SECURITY DEFINER: %', bad;
  end if;

  if public.cost_shares_ok('{"00000000-0000-0000-0000-000000000001": 5}'::jsonb, 6) then
    raise exception 'a split that does not add up passed the check';
  end if;
  if not public.cost_shares_ok('{"00000000-0000-0000-0000-000000000001": 6}'::jsonb, 6) then
    raise exception 'a split that adds up failed the check';
  end if;
  if public.cost_shares_ok('{"not-a-person": 6}'::jsonb, 6)
     or public.cost_shares_ok('{"00000000-0000-0000-0000-000000000001": 6.5}'::jsonb, 6)
     or public.cost_shares_ok('{}'::jsonb, 0) then
    raise exception 'a malformed split passed the check';
  end if;
  if public.cost_name_ok('see http://x.example') or public.cost_name_ok(' Ana') or public.cost_name_ok(repeat('a', 41))
     -- chr(8203) is a zero-width space, chr(8238) a right-to-left override.
     or public.cost_name_ok('A' || chr(8203) || 'na') or public.cost_name_ok('A' || chr(8238) || 'na')
     or public.cost_name_ok('A' || chr(7) || 'na')
     or not public.cost_name_ok('Ana') then
    raise exception 'the name check is wrong';
  end if;
  if public.cost_about_ok('anything') or not public.cost_about_ok('stay:lisbon') or not public.cost_about_ok(null) then
    raise exception 'the about check is wrong';
  end if;
  if (select count(*) from public.cost_ledger_salt) <> 1 then
    raise exception 'cost_ledger_salt must hold exactly one row';
  end if;
  if not has_column_privilege('authenticated', 'public.group_trip_expenses', 'about', 'UPDATE')
     or has_column_privilege('authenticated', 'public.group_trip_expenses', 'paid_by', 'UPDATE') then
    raise exception 'the column-level update grant on group_trip_expenses is wrong';
  end if;
  raise notice 'cost ledgers self-check passed';
end $$;

notify pgrst, 'reload schema';

commit;
