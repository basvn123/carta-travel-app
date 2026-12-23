-- Throwaway-database test of 081_circle_decided_leave.sql and its down file
-- (K1, Friends, owner's answer 11). NEVER run against the live project: it
-- creates and drops a database named t081. Run with psql from the repo root
-- on a scratch cluster, e.g. port 55435:
--   psql -h 127.0.0.1 -p 55435 -U postgres -d postgres -f supabase/diagnostics/081_circle_decided_leave_test.sql
-- Expect "T081 scenario passed", "down ok", and at the very end "T081 all passed".
--
-- The same stubs and real files as 080's test (auth, profiles, friendships,
-- trip_plans stubbed; the REAL 055, 058, 077, 078 and 080), then 081 twice.
-- The scenario acts as the role the app would use, never as the superuser,
-- except to set the scene.
\set ON_ERROR_STOP 1
drop database if exists t081;
create database t081;
\c t081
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

\i supabase/migrations/055_group_trips.sql
\i supabase/migrations/058_group_expenses.sql
\i supabase/migrations/077_group_expenses_split.sql
\i supabase/migrations/078_circles.sql

-- Test helpers. act() becomes the role and the caller the app would be.
create schema t81;
grant usage on schema t81 to anon, authenticated;
create function t81.act(p_role text, p_uid text) returns void language plpgsql as $$
begin
  perform set_config('role', p_role, true);
  perform set_config('test.uid', coalesce(p_uid, ''), true);
end $$;
create function t81.ok(j jsonb, label text) returns void language plpgsql as $$
begin
  if j is null or (j ->> 'ok') is distinct from 'true' then raise exception '% should pass, got %', label, j; end if;
end $$;
create function t81.err(j jsonb, word text, label text) returns void language plpgsql as $$
begin
  if j is null or (j ->> 'error') is distinct from word then raise exception '% should answer %, got %', label, word, j; end if;
end $$;

\i supabase/migrations/080_circle_plans.sql
-- twice is safe
\i supabase/migrations/080_circle_plans.sql

-- The scene: Bas (u1) owns a kring; Tom (u2), Ana (u5) and Lea (u6) will
-- join; Jo (u3) stays invited for a while; Eve (u4) is nobody's friend.
insert into auth.users values
  ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222'),
  ('33333333-3333-4333-8333-333333333333'), ('44444444-4444-4444-8444-444444444444'),
  ('55555555-5555-4555-8555-555555555555'), ('66666666-6666-4666-8666-666666666666');
insert into public.profiles (user_id, handle, display_name)
select id, 'h' || left(id::text, 1), 'P' || left(id::text, 1) from auth.users;
insert into public.friendships (requester_id, addressee_id, status) values
  ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'accepted'),
  ('11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333333', 'accepted'),
  ('55555555-5555-4555-8555-555555555555', '11111111-1111-4111-8111-111111111111', 'accepted'),
  ('11111111-1111-4111-8111-111111111111', '66666666-6666-4666-8666-666666666666', 'accepted');
insert into public.trip_plans (id, user_id, label) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'Lisbon'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '11111111-1111-4111-8111-111111111111', 'Porto'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', '22222222-2222-4222-8222-222222222222', 'Tom''s own');


\i supabase/migrations/081_circle_decided_leave.sql
-- twice is safe
\i supabase/migrations/081_circle_decided_leave.sql

do $$
declare
  u1 constant uuid := '11111111-1111-4111-8111-111111111111';
  u2 constant uuid := '22222222-2222-4222-8222-222222222222';
  u5 constant uuid := '55555555-5555-4555-8555-555555555555';
  plan_a constant uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  plan_tom constant uuid := 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  c uuid; p uuid; d timestamptz; n int;
begin
  -- Bas (u1) owns a kring; Tom (u2) and Ana (u5) join.
  c := gen_random_uuid();
  perform t81.act('authenticated', u1::text);
  insert into public.circles (id, owner_id, name) values (c, u1, 'Summer');
  insert into public.circle_members (circle_id, user_id, invited_by, status)
  values (c, u2, u1, 'invited'), (c, u5, u1, 'invited');
  perform t81.act('authenticated', u2::text);
  update public.circle_members set status = 'joined', responded_at = now() where circle_id = c and user_id = u2;
  perform t81.act('authenticated', u5::text);
  update public.circle_members set status = 'joined', responded_at = now() where circle_id = c and user_id = u5;

  -- 1. Decided: the owner stores his own made trip; decided_at is set by the guard.
  perform t81.act('authenticated', u1::text);
  update public.circles set trip_plan_id = plan_a, decided_at = '2000-01-01' where id = c;
  perform t81.act('none', '');
  select trip_plan_id, decided_at into p, d from public.circles where id = c;
  if p is distinct from plan_a or d is null or d < now() - interval '1 minute' then raise exception 'decided not stored: % %', p, d; end if;
  -- Members read it after a reload.
  perform t81.act('authenticated', u2::text);
  select trip_plan_id into p from public.circles where id = c;
  if p is distinct from plan_a then raise exception 'Tom reads the made trip as %', p; end if;
  -- A member cannot set it.
  update public.circles set trip_plan_id = null where id = c;
  perform t81.act('none', '');
  if (select trip_plan_id from public.circles where id = c) is distinct from plan_a then raise exception 'Tom changed the made trip'; end if;
  -- The owner cannot point it at someone else's plan.
  perform t81.act('authenticated', u1::text);
  begin
    update public.circles set trip_plan_id = plan_tom where id = c;
    raise exception 'the owner tied Tom''s own plan to the kring';
  exception when insufficient_privilege then null; end;
  -- decided_at cannot be moved by hand.
  update public.circles set decided_at = '2000-01-01', name = 'Summer 2027' where id = c;
  perform t81.act('none', '');
  if (select decided_at from public.circles where id = c) < now() - interval '1 minute' then raise exception 'decided_at moved by hand'; end if;
  -- anon reads nothing (no grant at all, as 078 left it).
  perform t81.act('anon', '');
  begin
    select count(*) into n from public.circles;
    if n <> 0 then raise exception 'anon reads % kringen', n; end if;
  exception when insufficient_privilege then null; end;

  -- 2. Leaving: Ana deletes her own votes, days and membership (078's policies).
  perform t81.act('authenticated', u5::text);
  delete from public.circle_votes where circle_id = c and user_id = u5;
  delete from public.circle_availability where circle_id = c and user_id = u5;
  delete from public.circle_members where circle_id = c and user_id = u5;
  perform t81.act('none', '');
  if exists (select 1 from public.circle_members where circle_id = c and user_id = u5) then raise exception 'Ana could not leave'; end if;
  -- Tom cannot remove Ana's row or Bas's; only his own.
  select count(*) into n from public.circle_members where circle_id = c;
  perform t81.act('authenticated', u2::text);
  delete from public.circle_members where circle_id = c and user_id <> u2;
  perform t81.act('none', '');
  if (select count(*) from public.circle_members where circle_id = c) <> n then raise exception 'Tom removed someone else'; end if;
  -- After leaving, Ana no longer sees the kring.
  perform t81.act('authenticated', u5::text);
  select count(*) into n from public.circles where id = c;
  if n <> 0 then raise exception 'Ana still sees the kring after leaving'; end if;

  -- 3. A deleted made trip leaves the kring undecided.
  perform t81.act('none', '');
  delete from public.trip_plans where id = plan_a;
  if (select trip_plan_id from public.circles where id = c) is not null then raise exception 'a deleted plan stayed tied'; end if;
  raise notice 'T081 scenario passed';
end $$;

\i supabase/migrations/081_circle_decided_leave_down.sql
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'circles'
              and column_name in ('trip_plan_id', 'decided_at'))
     or exists (select 1 from pg_proc where proname = 'circles_decided_guard')
     or exists (select 1 from pg_trigger where tgname = 'circles_decided_guard') then
    raise exception 'the down file left something behind';
  end if;
  if not has_column_privilege('authenticated', 'public.circles', 'name', 'UPDATE')
     or not has_column_privilege('authenticated', 'public.circles', 'vote_by', 'UPDATE') then
    raise exception 'the down file changed an older grant';
  end if;
  if (select count(*) from public.circles) <> 1 then raise exception 'the down file deleted a kring'; end if;
end $$;
select 'down ok' as result;
\i supabase/migrations/081_circle_decided_leave_down.sql
\i supabase/migrations/081_circle_decided_leave.sql
\i supabase/migrations/081_circle_decided_leave_down.sql
select 'T081 all passed' as result;
