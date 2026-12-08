-- Throwaway-database test of 080_circle_plans.sql and its down file (K1,
-- Friends). NEVER run against the live project: it creates and drops a
-- database named t080. Run with psql from the repo root on a scratch
-- cluster, e.g. port 55434:
--   psql -h 127.0.0.1 -p 55434 -U postgres -d postgres -f supabase/diagnostics/080_circle_plans_test.sql
-- Expect, in this order: "circle plans self-check passed" (twice), "T080
-- scenario passed", "circle plans removed", "down ok, kept: ...", then
-- 080 and its down once more, and at the very end "T080 all passed".
--
-- It stubs only what Supabase and the older files give 080's parents:
-- auth (users, uid()), profiles (010), friendships with 012's
-- link_status_with_me, and trip_plans (002). On top of the stubs it runs
-- the REAL 055, 058, 077 and 078, so their policies are the ones tested.
-- anon and authenticated get the default grants Supabase gives, so a
-- forgotten revoke fails here as it would live. The scenario acts as the
-- role the app would use (authenticated with a user id, or anon), never as
-- the superuser, except to set the scene.
\set ON_ERROR_STOP 1
drop database if exists t080;
create database t080;
\c t080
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
create schema t80;
grant usage on schema t80 to anon, authenticated;
create function t80.act(p_role text, p_uid text) returns void language plpgsql as $$
begin
  perform set_config('role', p_role, true);
  perform set_config('test.uid', coalesce(p_uid, ''), true);
end $$;
create function t80.ok(j jsonb, label text) returns void language plpgsql as $$
begin
  if j is null or (j ->> 'ok') is distinct from 'true' then raise exception '% should pass, got %', label, j; end if;
end $$;
create function t80.err(j jsonb, word text, label text) returns void language plpgsql as $$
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

do $$
declare
  u1 constant uuid := '11111111-1111-4111-8111-111111111111';
  u2 constant uuid := '22222222-2222-4222-8222-222222222222';
  u3 constant uuid := '33333333-3333-4333-8333-333333333333';
  u4 constant uuid := '44444444-4444-4444-8444-444444444444';
  u5 constant uuid := '55555555-5555-4555-8555-555555555555';
  u6 constant uuid := '66666666-6666-4666-8666-666666666666';
  plan_a constant uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  plan_b constant uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  plan_tom constant uuid := 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  c uuid; g uuid; g2 uuid;
  j jsonb; n int; r record; t text; d date;
begin
  -- 0. Bas makes the kring with both dates and invites four friends (078's
  -- own calls); Tom, Ana and Lea say yes the 078 way.
  -- The id is made here, not read back with RETURNING: 078's select policy
  -- asks circle_role(), a STABLE function that does not yet see the row
  -- its own statement inserts, so INSERT ... RETURNING fails RLS in plain
  -- Postgres (see migration-080-notes.md, section 6).
  c := gen_random_uuid();
  perform t80.act('authenticated', u1::text);
  insert into public.circles (id, owner_id, name, reply_by, vote_by)
  values (c, u1, 'Summer', date '2027-06-06', date '2027-06-20');
  insert into public.circle_members (circle_id, user_id, invited_by, status)
  values (c, u2, u1, 'invited'), (c, u3, u1, 'invited'), (c, u5, u1, 'invited'), (c, u6, u1, 'invited');
  -- The owner cannot invite someone with an answer, a way or a town filled in.
  perform t80.act('none', '');
  delete from public.circle_members where circle_id = c and user_id = u6;
  perform t80.act('authenticated', u1::text);
  begin
    insert into public.circle_members (circle_id, user_id, invited_by, status, reply)
    values (c, u6, u1, 'invited', 'in');
    raise exception 'the owner invited someone as already in';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.circle_members (circle_id, user_id, invited_by, status, travel_way, start_town)
    values (c, u6, u1, 'invited', 'car', 'Ghent');
    raise exception 'the owner invited someone with a way and a town';
  exception when insufficient_privilege then null; end;
  insert into public.circle_members (circle_id, user_id, invited_by, status) values (c, u6, u1, 'invited');
  foreach t in array array[u2::text, u5::text, u6::text] loop
    perform t80.act('authenticated', t);
    update public.circle_members set status = 'joined', responded_at = now() where circle_id = c and user_id = t::uuid;
  end loop;

  -- 1. In, maybe, out.
  -- Tom sets his own answer and reads it back.
  perform t80.act('authenticated', u2::text);
  j := public.circle_set_reply(c, 'maybe');
  perform t80.ok(j, 'Tom says maybe');
  if j ->> 'reply' <> 'maybe' or j ->> 'status' <> 'joined' then raise exception 'Tom''s maybe answered %', j; end if;
  select cm.reply into t from public.circle_members cm where cm.circle_id = c and cm.user_id = u2;
  if t is distinct from 'maybe' then raise exception 'Tom reads his own answer as %', t; end if;
  perform t80.err(public.circle_set_reply(c, 'yes'), 'bad_reply', 'an answer that is not in, maybe or out');
  -- Not through the table: the answer moves only through the function.
  begin
    update public.circle_members set reply = 'in' where circle_id = c and user_id = u2;
    raise exception 'Tom wrote his answer straight into the table';
  exception when insufficient_privilege then null; end;
  -- Ana (another member) and Bas (the owner) read Tom's answer.
  perform t80.act('authenticated', u5::text);
  select cm.reply into t from public.circle_members cm where cm.circle_id = c and cm.user_id = u2;
  if t is distinct from 'maybe' then raise exception 'Ana reads Tom''s answer as %', t; end if;
  perform t80.act('authenticated', u1::text);
  select cm.reply into t from public.circle_members cm where cm.circle_id = c and cm.user_id = u2;
  if t is distinct from 'maybe' then raise exception 'Bas reads Tom''s answer as %', t; end if;
  -- Nobody can answer for someone else: Ana's call changes only Ana.
  perform t80.act('authenticated', u5::text);
  perform t80.ok(public.circle_set_reply(c, 'out'), 'Ana says out');
  perform t80.act('none', '');
  if (select reply from public.circle_members where circle_id = c and user_id = u2) <> 'maybe'
     or (select reply from public.circle_members where circle_id = c and user_id = u5) <> 'out' then
    raise exception 'one answer changed another';
  end if;
  -- Eve, not in the kring, reads nothing and answers nothing.
  perform t80.act('authenticated', u4::text);
  select count(*) into n from public.circle_members where circle_id = c;
  if n <> 0 then raise exception 'Eve reads % member rows', n; end if;
  perform t80.err(public.circle_set_reply(c, 'in'), 'gone', 'Eve answering a kring she is not in');
  perform t80.err(public.circle_set_reply(gen_random_uuid(), 'in'), 'gone', 'an answer to no kring');
  -- Signed out: no table, no function.
  perform t80.act('anon', '');
  begin
    select count(*) into n from public.circle_members;
    raise exception 'anon read the roster';
  exception when insufficient_privilege then null; end;
  begin
    perform public.circle_set_reply(c, 'in');
    raise exception 'anon answered';
  exception when insufficient_privilege then null; end;
  -- Jo, still invited, answers maybe and stays invited; he sees only his
  -- own row, so not Tom's answer.
  perform t80.act('authenticated', u3::text);
  j := public.circle_set_reply(c, 'maybe');
  if j ->> 'status' <> 'invited' then raise exception 'an invited maybe answered %', j; end if;
  select count(*) into n from public.circle_members where circle_id = c;
  if n <> 1 then raise exception 'invited Jo reads % member rows', n; end if;
  perform t80.act('authenticated', u1::text);
  select cm.status, cm.reply into r from public.circle_members cm where cm.circle_id = c and cm.user_id = u3;
  if r.status is distinct from 'invited' or r.reply is distinct from 'maybe' then raise exception 'Bas reads Jo as %', r; end if;

  -- 2. Reply by and Vote by: the owner sets them, everyone in the kring reads them.
  perform t80.act('authenticated', u1::text);
  update public.circles set reply_by = date '2027-06-01' where id = c;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'the owner could not change Reply by'; end if;
  perform t80.act('authenticated', u2::text);
  update public.circles set reply_by = date '2030-01-01', vote_by = date '2030-01-01' where id = c;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'a member changed the dates'; end if;
  select k.reply_by into d from public.circles k where k.id = c;
  if d is distinct from date '2027-06-01' then raise exception 'Tom reads Reply by as %', d; end if;
  perform t80.act('authenticated', u3::text);
  update public.circles set vote_by = date '2030-01-01' where id = c;
  select k.vote_by into d from public.circles k where k.id = c;
  if d is distinct from date '2027-06-20' then raise exception 'invited Jo reads or moved Vote by: %', d; end if;
  perform t80.act('authenticated', u4::text);
  select count(*) into n from public.circles where id = c;
  if n <> 0 then raise exception 'Eve reads the kring'; end if;

  -- 3. My limit: each reads only their own; the kring reads only the count.
  perform t80.act('authenticated', u1::text);
  insert into public.circle_budgets (circle_id, user_id, max_trip) values (c, u1, 1000);
  perform t80.act('authenticated', u2::text);
  insert into public.circle_budgets (circle_id, user_id, max_trip) values (c, u2, 305);
  -- Two limits set: the kring learns nothing yet, not even "fits both".
  select * into r from public.circle_budget_fit(c, 450);
  if r.members is distinct from 4 or r.members_set is distinct from 2 or r.fit is not null then
    raise exception 'two limits answered %', r;
  end if;
  perform t80.act('authenticated', u5::text);
  insert into public.circle_budgets (circle_id, user_id, max_trip) values (c, u5, 500);
  perform t80.act('authenticated', u6::text);
  insert into public.circle_budgets (circle_id, user_id, max_trip) values (c, u6, 800);
  -- Lea reads her own row and nothing else.
  select count(*) into n from public.circle_budgets;
  if n <> 1 or (select max_trip from public.circle_budgets) <> 800 then raise exception 'Lea reads % limit rows', n; end if;
  -- The owner reads only his own: not Tom's, not anyone's.
  perform t80.act('authenticated', u1::text);
  select count(*) into n from public.circle_budgets where circle_id = c;
  if n <> 1 or exists (select 1 from public.circle_budgets where user_id <> u1) then
    raise exception 'the owner reads other limits';
  end if;
  -- Nobody writes, moves or deletes someone else's limit.
  perform t80.act('authenticated', u2::text);
  begin
    insert into public.circle_budgets (circle_id, user_id, max_trip) values (c, u5, 50);
    raise exception 'Tom set Ana''s limit';
  exception when insufficient_privilege then null; end;
  update public.circle_budgets set max_trip = 1 where user_id = u5;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'Tom changed Ana''s limit'; end if;
  delete from public.circle_budgets where user_id = u5;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'Tom deleted Ana''s limit'; end if;
  begin
    update public.circle_budgets set user_id = u5 where user_id = u2;
    raise exception 'Tom moved his limit onto Ana';
  exception when insufficient_privilege then null; end;
  begin
    update public.circle_budgets set max_trip = 0 where user_id = u2;
    raise exception 'a limit of 0 went in';
  exception when check_violation then null; end;
  -- Invited Jo and stranger Eve cannot set one, or ask the kring's answer.
  perform t80.act('authenticated', u3::text);
  begin
    insert into public.circle_budgets (circle_id, user_id, max_trip) values (c, u3, 400);
    raise exception 'invited Jo set a limit';
  exception when insufficient_privilege then null; end;
  select count(*) into n from public.circle_budget_fit(c, 450);
  if n <> 0 then raise exception 'invited Jo got the kring''s answer'; end if;
  perform t80.act('authenticated', u4::text);
  select count(*) into n from public.circle_budget_fit(c, 450);
  if n <> 0 then raise exception 'Eve got the kring''s answer'; end if;
  begin
    insert into public.circle_budgets (circle_id, user_id, max_trip) values (c, u4, 400);
    raise exception 'Eve set a limit in a kring she is not in';
  exception when insufficient_privilege or foreign_key_violation then null; end;
  perform t80.act('anon', '');
  begin
    perform * from public.circle_budget_fit(c, 450);
    raise exception 'anon asked the kring''s answer';
  exception when insufficient_privilege then null; end;
  begin
    select count(*) into n from public.circle_budgets;
    raise exception 'anon read the limits';
  exception when insufficient_privilege then null; end;
  -- The answer, on the 10 euro grid: limits 1000, 300 (305), 500, 800.
  perform t80.act('authenticated', u2::text);
  for r in
    select * from (values (450, 3), (300, 4), (301, 3), (500, 3), (501, 2), (1000, 1), (1001, 0)) as v(price, want)
  loop
    select fit into n from public.circle_budget_fit(c, r.price);
    if n is distinct from r.want then raise exception 'price % fits %, expected %', r.price, n, r.want; end if;
  end loop;
  select * into r from public.circle_budget_fit(c, 450);
  if r.members is distinct from 4 or r.members_set is distinct from 4 then raise exception 'the counts read %', r; end if;
  select fit into n from public.circle_budget_fit(c, 0);
  if n is not null then raise exception 'a price of 0 answered %', n; end if;
  -- The owner gets the same three counts and nothing more.
  perform t80.act('authenticated', u1::text);
  select to_jsonb(x) into j from public.circle_budget_fit(c, 450) x;
  if j <> '{"members": 4, "members_set": 4, "fit": 3}'::jsonb then raise exception 'the owner''s answer was %', j; end if;

  -- 4. A way and a town: written by the member, read by the kring.
  perform t80.act('authenticated', u2::text);
  update public.circle_members
     set travel_way = 'train', start_town = 'Utrecht', start_iso2 = 'NL', start_lat = 52.0907, start_lon = 5.1214
   where circle_id = c and user_id = u2;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Tom could not set his way'; end if;
  perform t80.act('authenticated', u5::text);
  select cm.travel_way, cm.start_town, cm.start_lat, cm.start_lon into r
    from public.circle_members cm where cm.circle_id = c and cm.user_id = u2;
  if r.travel_way is distinct from 'train' or r.start_town is distinct from 'Utrecht'
     or r.start_lat is distinct from 52.09 or r.start_lon is distinct from 5.12 then
    raise exception 'Ana reads Tom''s way as % (the point must be kept to two decimals)', r;
  end if;
  -- Ana cannot write Tom's way; neither can the owner.
  update public.circle_members set travel_way = 'car' where circle_id = c and user_id = u2;
  perform t80.act('authenticated', u1::text);
  update public.circle_members set travel_way = 'car', start_town = 'Elsewhere' where circle_id = c and user_id = u2;
  perform t80.act('none', '');
  if (select travel_way from public.circle_members where circle_id = c and user_id = u2) <> 'train' then
    raise exception 'someone else changed Tom''s way';
  end if;
  perform t80.act('authenticated', u2::text);
  begin
    update public.circle_members set travel_way = 'boat' where circle_id = c and user_id = u2;
    raise exception 'a way that is not in the Plan flow went in';
  exception when check_violation then null; end;
  begin
    update public.circle_members set start_lon = null where circle_id = c and user_id = u2;
    raise exception 'half a point went in';
  exception when check_violation then null; end;
  begin
    update public.circle_members set start_town = 'Utr' || chr(8238) || 'echt' where circle_id = c and user_id = u2;
    raise exception 'a direction override went into a town';
  exception when check_violation then null; end;
  begin
    update public.circle_members set start_town = 'see http://spam.example' where circle_id = c and user_id = u2;
    raise exception 'a link went into a town';
  exception when check_violation then null; end;
  begin
    update public.circle_members set start_town = null where circle_id = c and user_id = u2;
    raise exception 'a point without a town went in';
  exception when check_violation then null; end;
  -- Invited Jo cannot write a way without joining (078's own-row rule).
  perform t80.act('authenticated', u3::text);
  begin
    update public.circle_members set travel_way = 'plane' where circle_id = c and user_id = u3;
    raise exception 'invited Jo set a way';
  exception when insufficient_privilege then null; end;
  -- Eve reads no way and no town.
  perform t80.act('authenticated', u4::text);
  select count(*) into n from public.circle_members where start_town is not null;
  if n <> 0 then raise exception 'Eve reads a town'; end if;

  -- Jo says in: that is joining, in one step.
  perform t80.act('authenticated', u3::text);
  j := public.circle_set_reply(c, 'in');
  if j ->> 'status' <> 'joined' then raise exception 'Jo''s in answered %', j; end if;
  perform t80.act('none', '');
  if (select status from public.circle_members where circle_id = c and user_id = u3) <> 'joined'
     or (select responded_at from public.circle_members where circle_id = c and user_id = u3) is null then
    raise exception 'Jo''s in did not join him';
  end if;
  -- Lea leaves: her limit leaves with her.
  perform t80.act('authenticated', u6::text);
  delete from public.circle_members where circle_id = c and user_id = u6;
  perform t80.act('none', '');
  if exists (select 1 from public.circle_budgets where user_id = u6) then raise exception 'Lea''s limit stayed after she left'; end if;

  -- 5. Costs, shared: the group ledger of 058 and 077, tied to the trip.
  perform t80.act('authenticated', u2::text);
  perform t80.err(public.circle_costs_group(c, plan_a), 'owner_only', 'a member making the costs group');
  perform t80.act('authenticated', u4::text);
  perform t80.err(public.circle_costs_group(c, plan_a), 'gone', 'a stranger making the costs group');
  perform t80.act('authenticated', u1::text);
  perform t80.err(public.circle_costs_group(c, plan_tom), 'not_your_trip', 'someone else''s trip');
  perform t80.err(public.circle_costs_group(c, null), 'not_your_trip', 'no trip');
  j := public.circle_costs_group(c, plan_a);
  perform t80.ok(j, 'the costs group');
  g := (j ->> 'group')::uuid;
  -- Tom (maybe) and Jo (in) go in; Ana said out; Lea left.
  if (j ->> 'created') <> 'true' or (j ->> 'added')::int <> 2 then raise exception 'the costs group answered %', j; end if;
  j := public.circle_costs_group(c, plan_a);
  if (j ->> 'group')::uuid <> g or (j ->> 'created') <> 'false' or (j ->> 'added')::int <> 0 then
    raise exception 'the second call answered %', j;
  end if;
  perform t80.act('none', '');
  if (select booked_plan_id from public.group_trips where id = g) <> plan_a
     or (select circle_id from public.group_trips where id = g) <> c
     or (select owner_id from public.group_trips where id = g) <> u1
     or (select count(*) from public.group_trip_members where group_id = g and status = 'joined') <> 3
     or exists (select 1 from public.group_trip_members where group_id = g and user_id in (u5, u6)) then
    raise exception 'the costs group is not the trip''s group with the right people';
  end if;
  -- Ana changes her mind; the next call adds her and nobody twice.
  perform t80.act('authenticated', u5::text);
  perform t80.ok(public.circle_set_reply(c, 'in'), 'Ana says in after all');
  perform t80.act('authenticated', u1::text);
  j := public.circle_costs_group(c, plan_a);
  if (j ->> 'added')::int <> 1 then raise exception 'adding Ana answered %', j; end if;
  -- Tom adds a cost through 058's own rules and the group reads it.
  perform t80.act('authenticated', u2::text);
  insert into public.group_trip_expenses (group_id, paid_by, amount_cents, description, split_among)
  values (g, u2, 3000, 'Dinner', array[u1, u2, u3]);
  select count(*) into n from public.group_trips where circle_id = c;
  if n <> 1 then raise exception 'Tom sees % costs groups of the kring', n; end if;
  perform t80.act('authenticated', u3::text);
  select count(*) into n from public.group_trip_expenses where group_id = g;
  if n <> 1 then raise exception 'Jo reads % costs', n; end if;
  -- Eve reaches no cost, cannot add one, cannot hang a group on the kring.
  perform t80.act('authenticated', u4::text);
  select count(*) into n from public.group_trip_expenses where group_id = g;
  if n <> 0 then raise exception 'Eve reads the kring''s costs'; end if;
  select count(*) into n from public.group_trips where id = g or circle_id = c;
  if n <> 0 then raise exception 'Eve reads the kring''s group'; end if;
  begin
    insert into public.group_trip_expenses (group_id, paid_by, amount_cents, description, split_among)
    values (g, u4, 100, 'Mine', array[u4]);
    raise exception 'Eve added a cost';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.group_trips (owner_id, title, circle_id) values (u4, 'Fake', c);
    raise exception 'Eve tied a group trip to the kring';
  exception when insufficient_privilege then null; end;
  -- A member who is not the owner cannot tie one either, and nobody moves the tie.
  perform t80.act('authenticated', u2::text);
  begin
    insert into public.group_trips (owner_id, title, circle_id) values (u2, 'Mine', c);
    raise exception 'Tom tied a group trip to the kring';
  exception when insufficient_privilege then null; end;
  perform t80.act('authenticated', u1::text);
  begin
    update public.group_trips set circle_id = null where id = g;
    raise exception 'the owner moved the tie by hand';
  exception when insufficient_privilege then null; end;
  -- A second trip of the same kring gets its own group: costs never mix.
  j := public.circle_costs_group(c, plan_b);
  g2 := (j ->> 'group')::uuid;
  if g2 = g or (j ->> 'created') <> 'true' then raise exception 'the second trip answered %', j; end if;
  perform t80.act('anon', '');
  begin
    perform public.circle_costs_group(c, plan_a);
    raise exception 'anon made a costs group';
  exception when insufficient_privilege then null; end;

  perform t80.act('none', '');
  raise notice 'T080 scenario passed';
end $$;

-- down: nothing of 080 is left; the kring, its group trips and costs stay.
\i supabase/migrations/080_circle_plans_down.sql
do $$
begin
  if to_regclass('public.circle_budgets') is not null
     or exists (select 1 from information_schema.columns
                 where table_schema = 'public'
                   and ((table_name = 'circle_members' and column_name in
                          ('reply', 'replied_at', 'travel_way', 'start_town', 'start_iso2', 'start_lat', 'start_lon'))
                     or (table_name = 'circles' and column_name in ('reply_by', 'vote_by'))
                     or (table_name = 'group_trips' and column_name = 'circle_id')))
     or exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public'
                   and p.proname in ('circle_members_plan_guard', 'group_trips_circle_guard', 'circle_budget_fit',
                                     'circle_set_reply', 'circle_costs_group'))
     or exists (select 1 from pg_trigger where tgname in ('circle_members_plan_guard', 'group_trips_circle_guard'))
     or exists (select 1 from pg_constraint where conname like 'circle\_members\_%' and conname in
                 ('circle_members_reply_check', 'circle_members_way_check', 'circle_members_town_check',
                  'circle_members_iso2_check', 'circle_members_start_point_check'))
     or exists (select 1 from pg_class where relname in ('circle_budgets', 'group_trips_circle_idx')) then
    raise exception 'the down file left something behind';
  end if;
  -- 078's and 055's grants are as they were.
  if not has_column_privilege('authenticated', 'public.circle_members', 'home_airport', 'UPDATE')
     or not has_column_privilege('authenticated', 'public.circle_members', 'status', 'UPDATE')
     or not has_column_privilege('authenticated', 'public.circles', 'name', 'UPDATE')
     or not has_column_privilege('authenticated', 'public.group_trips', 'booked_plan_id', 'UPDATE')
     or has_table_privilege('anon', 'public.circles', 'select') then
    raise exception 'the down file changed an older grant';
  end if;
  if (select count(*) from public.circles) <> 1
     or (select count(*) from public.circle_members) <> 4
     or (select count(*) from public.group_trips) <> 2
     or (select count(*) from public.group_trip_expenses) <> 1 then
    raise exception 'the down file deleted a kring, a member, a group trip or a cost';
  end if;
end $$;
select 'down ok, kept: ' || (select count(*) from public.circles) || ' kring, '
  || (select count(*) from public.group_trips) || ' group trips, '
  || (select count(*) from public.group_trip_expenses) || ' cost' as result;

-- down twice is safe, and 080 goes on again after a down.
\i supabase/migrations/080_circle_plans_down.sql
\i supabase/migrations/080_circle_plans.sql
\i supabase/migrations/080_circle_plans_down.sql
select 'T080 all passed' as result;
