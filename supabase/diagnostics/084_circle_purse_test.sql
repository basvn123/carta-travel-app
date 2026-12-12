-- Throwaway-database test of 084_circle_purse.sql and its down file (K1,
-- Friends round 3). NEVER run against the live project: it creates and
-- drops a database named t084. Run with psql from the repo root on a scratch
-- cluster, e.g. port 55484:
--   psql -h 127.0.0.1 -p 55484 -U postgres -d postgres -f supabase/diagnostics/084_circle_purse_test.sql
-- Expect, in this order: "circle purse self-check passed" (twice), "T084
-- scenario passed", "circle purse removed", "down ok, purse kept with its
-- cost", then 084 and its down once more, and at the very end "T084 all passed".
--
-- Stubs only what Supabase and the older files give: auth (users, uid()),
-- profiles, friendships with 012's link_status_with_me, trip_plans and
-- trip_plan_stops (002). On top it runs the REAL 055, 058, 077, 078 and
-- 080, so their policies are the ones tested. The scenario acts as the
-- role the app would use, never as the superuser, except to set the scene.
\set ON_ERROR_STOP 1
drop database if exists t084;
create database t084;
\c t084
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
-- What Supabase does for every new object in public.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;

create table public.trip_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text);
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  handle text, display_name text, avatar_emoji text);
create table public.friendships (
  requester_id uuid not null references auth.users(id) on delete cascade,
  addressee_id uuid not null references auth.users(id) on delete cascade,
  status text not null);
-- 012's function, word for word.
create or replace function public.link_status_with_me(other uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select f.status
    from public.friendships f
   where auth.uid() is not null
     and least(f.requester_id, f.addressee_id) = least(auth.uid(), other)
     and greatest(f.requester_id, f.addressee_id) = greatest(auth.uid(), other)
   limit 1;
$$;


create table public.trip_plan_stops (
  id uuid primary key default gen_random_uuid(),
  trip_plan_id uuid not null references public.trip_plans(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  position int not null,
  destination_id text not null,
  city text not null,
  arrive_date date,
  depart_date date);

\i supabase/migrations/055_group_trips.sql
\i supabase/migrations/058_group_expenses.sql
\i supabase/migrations/077_group_expenses_split.sql
\i supabase/migrations/078_circles.sql
\i supabase/migrations/080_circle_plans.sql

create schema t84;
grant usage on schema t84 to anon, authenticated;
create function t84.act(p_role text, p_uid text) returns void language plpgsql as $$
begin
  perform set_config('role', p_role, true);
  perform set_config('test.uid', coalesce(p_uid, ''), true);
end $$;

\i supabase/migrations/084_circle_purse.sql
-- twice is safe
\i supabase/migrations/084_circle_purse.sql

-- The scene: Ana (u1) owns the kring Familie; Bas (u2) and Sam (u3) join;
-- Jo (u4) stays invited; Eve (u5) is outside. Ana made one trip (Lisbon).
insert into auth.users values
  ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222'),
  ('33333333-3333-4333-8333-333333333333'), ('44444444-4444-4444-8444-444444444444'),
  ('55555555-5555-4555-8555-555555555555');
insert into public.profiles (user_id, handle, display_name)
select id, 'h' || left(id::text, 1), 'P' || left(id::text, 1) from auth.users;
insert into public.friendships (requester_id, addressee_id, status) values
  ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'accepted'),
  ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', 'accepted'),
  ('11111111-1111-4111-8111-111111111111', '44444444-4444-4444-8444-444444444444', 'accepted');
insert into public.trip_plans (id, user_id, label) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'Lisbon');
insert into public.trip_plan_stops (trip_plan_id, user_id, position, destination_id, city, arrive_date, depart_date) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 1, 'LIS', 'Lisbon', '2027-01-03', '2027-01-07'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 2, 'OPO', 'Porto', '2027-01-07', '2027-01-09');

do $$
declare
  u1 constant uuid := '11111111-1111-4111-8111-111111111111';
  u2 constant uuid := '22222222-2222-4222-8222-222222222222';
  u3 constant uuid := '33333333-3333-4333-8333-333333333333';
  u4 constant uuid := '44444444-4444-4444-8444-444444444444';
  u5 constant uuid := '55555555-5555-4555-8555-555555555555';
  plan_a constant uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  c uuid; g_trip uuid; g_purse uuid;
  j jsonb; n int; r record;
begin
  c := gen_random_uuid();
  perform t84.act('authenticated', u1::text);
  insert into public.circles (id, owner_id, name) values (c, u1, 'Familie');
  insert into public.circle_members (circle_id, user_id, invited_by, status)
  values (c, u2, u1, 'invited'), (c, u3, u1, 'invited'), (c, u4, u1, 'invited');
  perform t84.act('authenticated', u2::text);
  update public.circle_members set status = 'joined', responded_at = now() where circle_id = c and user_id = u2;
  perform t84.act('authenticated', u3::text);
  update public.circle_members set status = 'joined', responded_at = now() where circle_id = c and user_id = u3;

  -- 1. The trip the kring made (080's way).
  perform t84.act('authenticated', u1::text);
  j := public.circle_costs_group(c, plan_a);
  if (j ->> 'ok') is distinct from 'true' then raise exception 'costs group: %', j; end if;
  g_trip := (j ->> 'group')::uuid;

  -- 2. Outsiders get nothing: Eve, and Jo who is still invited; anon may not call.
  perform t84.act('authenticated', u5::text);
  j := public.circle_purse_group(c);
  if (j ->> 'error') is distinct from 'gone' then raise exception 'an outsider made a purse: %', j; end if;
  if exists (select 1 from public.circle_ledgers(c)) then raise exception 'an outsider read the ledgers'; end if;
  perform t84.act('authenticated', u4::text);
  j := public.circle_purse_group(c);
  if (j ->> 'error') is distinct from 'gone' then raise exception 'an invited member made a purse: %', j; end if;
  perform t84.act('anon', '');
  begin
    j := public.circle_purse_group(c);
    raise exception 'anon called the purse';
  exception when insufficient_privilege then null; end;

  -- 3. Bas (a member, not the owner) makes the purse: owned by Ana, with all three in it.
  perform t84.act('authenticated', u2::text);
  j := public.circle_purse_group(c);
  if (j ->> 'ok') is distinct from 'true' or (j ->> 'created') is distinct from 'true' then raise exception 'purse: %', j; end if;
  g_purse := (j ->> 'group')::uuid;
  perform t84.act('none', '');
  select count(*) into n from public.group_trip_members where group_id = g_purse and status = 'joined';
  if n <> 3 then raise exception 'the purse should hold 3 joined people, holds %', n; end if;
  if (select owner_id from public.group_trips where id = g_purse) <> u1 then raise exception 'the purse is not the kring owner''s'; end if;
  -- Twice makes one purse and adds nobody.
  perform t84.act('authenticated', u3::text);
  j := public.circle_purse_group(c);
  if (j ->> 'group')::uuid <> g_purse or (j ->> 'created') <> 'false' or (j ->> 'added')::int <> 0 then raise exception 'second call: %', j; end if;

  -- 4. Bas reads both ledgers: the trip with its first place and its dates, then the purse.
  perform t84.act('authenticated', u2::text);
  select count(*) into n from public.circle_ledgers(c);
  if n <> 2 then raise exception 'Bas should read 2 ledgers, reads %', n; end if;
  select * into r from public.circle_ledgers(c) l where not l.is_purse;
  if r.group_id <> g_trip or r.place_id <> 'LIS' or r.city <> 'Lisbon' or r.starts_on <> date '2027-01-03' or r.ends_on <> date '2027-01-09' then
    raise exception 'the trip reads wrong: %', r;
  end if;

  -- 5. A cost without a trip, through 058's own policy; Sam reads it, Eve does not.
  insert into public.group_trip_expenses (group_id, paid_by, amount_cents, description, split_among, created_by)
  values (g_purse, u2, 9620, 'Dinner for mum', array[u1, u2, u3], u2);
  perform t84.act('authenticated', u3::text);
  select count(*) into n from public.group_trip_expenses where group_id = g_purse;
  if n <> 1 then raise exception 'Sam should read the purse''s cost'; end if;
  perform t84.act('authenticated', u5::text);
  select count(*) into n from public.group_trip_expenses where group_id = g_purse;
  if n <> 0 then raise exception 'Eve read the purse''s cost'; end if;

  -- 6. A client cannot make a trip a purse, a second purse, or a purse without a kring.
  perform t84.act('authenticated', u1::text);
  begin
    update public.group_trips set is_purse = true where id = g_trip;
    raise exception 'the owner turned a trip into a purse';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.group_trips (owner_id, title, circle_id, is_purse) values (u1, 'x', c, true);
    raise exception 'a second purse was made';
  exception when unique_violation then null; end;
  begin
    insert into public.group_trips (owner_id, title, is_purse) values (u1, 'x', true);
    raise exception 'a purse without a kring was made';
  exception when check_violation then null; end;

  -- 7. Jo joins later: the next call adds him; he is not in the trip's group, so he reads only the purse.
  perform t84.act('authenticated', u4::text);
  update public.circle_members set status = 'joined', responded_at = now() where circle_id = c and user_id = u4;
  j := public.circle_purse_group(c);
  if (j ->> 'added')::int <> 1 then raise exception 'Jo was not added: %', j; end if;
  select count(*) into n from public.circle_ledgers(c);
  if n <> 1 then raise exception 'Jo should read only the purse, reads %', n; end if;

  perform t84.act('none', '');
  raise notice 'T084 scenario passed';
end $$;

\i supabase/migrations/084_circle_purse_down.sql
do $$
begin
  if (select count(*) from public.group_trip_expenses e join public.group_trips g on g.id = e.group_id where g.title = 'Familie' and e.amount_cents = 9620) <> 1 then
    raise exception 'the down file lost the purse''s cost';
  end if;
  raise notice 'down ok, purse kept with its cost';
end $$;
\i supabase/migrations/084_circle_purse.sql
\i supabase/migrations/084_circle_purse_down.sql
select 'T084 all passed' as result;
