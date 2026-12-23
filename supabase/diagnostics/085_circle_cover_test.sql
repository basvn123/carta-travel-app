-- Throwaway-database test of 085_circle_cover.sql and its down file (K1,
-- Friends round 3: each group chooses its photo). NEVER run against the live
-- project: it creates and drops a database named t085. Run with psql from the
-- repo root on a scratch cluster, e.g. port 55485:
--   psql -h 127.0.0.1 -p 55485 -U postgres -d postgres -f supabase/diagnostics/085_circle_cover_test.sql
-- Expect "circle cover self-check passed" (twice), "T085 scenario passed",
-- "circle cover removed", "down ok, kring kept", then 085 and its down once
-- more, and at the very end "T085 all passed".
--
-- Stubs only what Supabase and the older files give (as 084's test does); on
-- top it runs the REAL 055, 058, 077, 078, 080 and 081, so their policies and
-- 081's guard trigger are the ones tested. The scenario acts as the role the
-- app would use, never as the superuser, except to set the scene.
\set ON_ERROR_STOP 1
drop database if exists t085;
create database t085;
\c t085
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

\i supabase/migrations/081_circle_decided_leave.sql

create schema t85;
grant usage on schema t85 to anon, authenticated;
create function t85.act(p_role text, p_uid text) returns void language plpgsql as $$
begin
  perform set_config('role', p_role, true);
  perform set_config('test.uid', coalesce(p_uid, ''), true);
end $$;

\i supabase/migrations/085_circle_cover.sql
-- twice is safe
\i supabase/migrations/085_circle_cover.sql

-- The scene: Ana (u1) owns the kring Familie; Bas (u2) joins; Jo (u4) stays
-- invited; Eve (u5) is outside.
insert into auth.users values
  ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222'),
  ('44444444-4444-4444-8444-444444444444'), ('55555555-5555-4555-8555-555555555555');
insert into public.profiles (user_id, handle, display_name)
select id, 'h' || left(id::text, 1), 'P' || left(id::text, 1) from auth.users;
insert into public.friendships (requester_id, addressee_id, status) values
  ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'accepted'),
  ('11111111-1111-4111-8111-111111111111', '44444444-4444-4444-8444-444444444444', 'accepted');

do $$
declare
  u1 constant uuid := '11111111-1111-4111-8111-111111111111';
  u2 constant uuid := '22222222-2222-4222-8222-222222222222';
  u4 constant uuid := '44444444-4444-4444-8444-444444444444';
  u5 constant uuid := '55555555-5555-4555-8555-555555555555';
  jpeg constant text := 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  c uuid; j jsonb; r record;
begin
  c := gen_random_uuid();
  perform t85.act('authenticated', u1::text);
  insert into public.circles (id, owner_id, name) values (c, u1, 'Familie');
  insert into public.circle_members (circle_id, user_id, invited_by, status)
  values (c, u2, u1, 'invited'), (c, u4, u1, 'invited');
  perform t85.act('authenticated', u2::text);
  update public.circle_members set status = 'joined', responded_at = now() where circle_id = c and user_id = u2;

  -- 1. Bas (a joined member, not the owner) picks a place; the row says who.
  j := public.circle_set_cover(c, 'SPU', null);
  if (j ->> 'ok') is distinct from 'true' then raise exception 'member set a place: %', j; end if;
  perform t85.act('none', '');
  select cover_place, cover_photo, cover_by into r from public.circles where id = c;
  if r.cover_place <> 'SPU' or r.cover_photo is not null or r.cover_by <> u2 then raise exception 'place reads wrong: %', r; end if;

  -- 2. Ana sets her own photo: the place clears.
  perform t85.act('authenticated', u1::text);
  j := public.circle_set_cover(c, null, jpeg);
  if (j ->> 'ok') is distinct from 'true' then raise exception 'owner set a photo: %', j; end if;
  perform t85.act('none', '');
  select cover_place, cover_photo, cover_by into r from public.circles where id = c;
  if r.cover_place is not null or r.cover_photo <> jpeg or r.cover_by <> u1 then raise exception 'photo reads wrong: %', r; end if;

  -- 3. Both at once, a png, an oversized photo and a bad place id are refused and change nothing.
  perform t85.act('authenticated', u2::text);
  j := public.circle_set_cover(c, 'SPU', jpeg);
  if (j ->> 'error') is distinct from 'one_only' then raise exception 'both at once: %', j; end if;
  j := public.circle_set_cover(c, null, 'data:image/png;base64,iVBOR');
  if (j ->> 'error') is distinct from 'bad_cover' then raise exception 'a png: %', j; end if;
  j := public.circle_set_cover(c, null, 'data:image/jpeg;base64,' || repeat('A', 400000));
  if (j ->> 'error') is distinct from 'bad_cover' then raise exception 'too big: %', j; end if;
  j := public.circle_set_cover(c, 'x y; drop', null);
  if (j ->> 'error') is distinct from 'bad_cover' then raise exception 'bad place: %', j; end if;
  perform t85.act('none', '');
  if (select cover_photo from public.circles where id = c) <> jpeg then raise exception 'a refused call changed the cover'; end if;

  -- 4. Outsiders: Jo (still invited), Eve (outside) and anon.
  perform t85.act('authenticated', u4::text);
  j := public.circle_set_cover(c, 'SPU', null);
  if (j ->> 'error') is distinct from 'not_member' then raise exception 'invited set a cover: %', j; end if;
  perform t85.act('authenticated', u5::text);
  j := public.circle_set_cover(c, 'SPU', null);
  if (j ->> 'error') is distinct from 'not_member' then raise exception 'outsider set a cover: %', j; end if;
  if exists (select 1 from public.circles where id = c) then raise exception 'an outsider read the kring'; end if;
  perform t85.act('anon', '');
  begin
    j := public.circle_set_cover(c, 'SPU', null);
    raise exception 'anon set a cover';
  exception when insufficient_privilege then null; end;

  -- 5. No client writes the columns directly, not even the owner.
  perform t85.act('authenticated', u1::text);
  begin
    update public.circles set cover_place = 'SPU' where id = c;
    raise exception 'the owner wrote cover_place directly';
  exception when insufficient_privilege then null; end;

  -- 6. Neither: back to the first place's photo; Bas reads the columns.
  perform t85.act('authenticated', u2::text);
  j := public.circle_set_cover(c, null, null);
  if (j ->> 'ok') is distinct from 'true' then raise exception 'clear: %', j; end if;
  select cover_place, cover_photo into r from public.circles where id = c;
  if r.cover_place is not null or r.cover_photo is not null then raise exception 'clear left a cover: %', r; end if;

  perform t85.act('none', '');
  raise notice 'T085 scenario passed';
end $$;

\i supabase/migrations/085_circle_cover_down.sql
do $$
begin
  if (select count(*) from public.circles where name = 'Familie') <> 1 then raise exception 'the down file lost the kring'; end if;
  if exists (select 1 from information_schema.columns where table_name = 'circles' and column_name like 'cover%') then raise exception 'cover columns left'; end if;
  raise notice 'down ok, kring kept';
end $$;
\i supabase/migrations/085_circle_cover.sql
\i supabase/migrations/085_circle_cover_down.sql
select 'T085 all passed' as result;
