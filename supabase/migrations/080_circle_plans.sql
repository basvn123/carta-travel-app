-- 080_circle_plans.sql
--
-- *** SCHEMA MIGRATION, APPLIED BY THE OWNER ONLY (K1, Friends). ***
-- NOT APPLIED when this file was written (2026-12-03). Run
-- supabase/diagnostics/080_circle_plans_test.sql on a scratch cluster
-- first, then paste this file in the Supabase SQL editor after 055, 058 and
-- 078. Never `db push` against ntssxktaduxzpsmejwyv. Pasting twice is safe.
-- Look for "circle plans self-check passed". The way back is
-- 080_circle_plans_down.sql. Owner steps: docs/owner/supabase-migrations.md.
--
-- WHY. The owner said yes (2026-12-03, build-plan-friends.md decision 1) to
-- five things a kring (078) cannot hold yet: in, maybe or out on each face;
-- "Reply by" and "Vote by" dates; a private "My limit"; a way and a start
-- town per person; and "Costs, shared" once the kring made its trip. Notes
-- for the client: .work/2026-11-29-reel-tabs-v2/migration-080-notes.md.
--
-- WHAT IT ADDS
--
--   circle_members.reply, replied_at
--                         'in', 'maybe' or 'out', set by the member for
--                         themselves through circle_set_reply(). Read as
--                         the roster is read (078's select policy).
--   circles.reply_by, vote_by
--                         two dates the owner sets (078's owner-only update
--                         policy, two more columns in its grant). Read by
--                         everyone who can read the kring.
--   circle_budgets        one row per member: the most they want to spend
--                         on the whole trip, a person, whole euros
--                         (max_trip, as 055's group_trip_budgets). RLS lets
--                         a member read ONLY their own row; not the owner,
--                         not anyone.
--   circle_budget_fit(c, price)
--                         SECURITY DEFINER. How many of the limits set fit
--                         a price, and nothing else (definition below).
--   circle_members.travel_way, start_town, start_iso2, start_lat, start_lon
--                         the member's way to travel (any, plane, train,
--                         car: the Plan flow's WAYS in
--                         continent-app/src/planner/flow/tripSettings.js)
--                         and their start town as the app keeps one
--                         (drive_home: name, country, a point). Written by
--                         the member (078's own-row update policy), read as
--                         the roster is read.
--   group_trips.circle_id the kring a group trip was made from. A kring's
--                         shared costs live in the group ledger that exists
--                         (058, 077), not a third ledger.
--   circle_costs_group(c, plan)
--                         SECURITY DEFINER, the kring's owner only. Finds or
--                         makes the group trip for the trip the kring made
--                         and puts the kring's people in it, so that trip's
--                         Costs tab and Settle up work as for any group.
--
-- THE LIMIT, PRIVATE. Nobody reads another member's number: not through
-- the table (one select policy, own row), not through a function. The kring
-- sees only circle_budget_fit: the number of joined members, how many set a
-- limit, and how many of those limits fit a given price. "Fit" compares on
-- a 10 euro grid (the limit rounded down, the price rounded up), as 055's
-- band does, and it answers only once at least THREE members set a limit:
-- with two, "does it fit you both" would tell each the other's number.
-- What SQL cannot hide: a member who asks for many prices learns the set
-- of limits to 10 euros without names, and one who compares answers before
-- and after a change learns whether that change fit. 055 has the same
-- edges; the floor of three is the defence. A member who controls two
-- other accounts in the kring can learn a third's limit. Said plainly so
-- nobody promises more.
--
-- IT IS ADDITIVE. One new table, nine nullable columns on circle_members
-- and circles, one nullable column on group_trips, two guard triggers,
-- three functions. No existing column, policy or function changes meaning:
-- 078's and 055's policies are untouched, their column grants only grow.
--
-- THE APP WITHOUT THIS FILE. The app probes once a session with
-- rpc('circle_budget_fit'); PGRST202 means 080 is not applied, and the
-- reply faces, the dates, My limit, the way and town, and "Costs, shared"
-- stay hidden. It must not select the new columns before the probe says
-- yes: a missing column fails the whole kring read (42703).

begin;

do $$
begin
  if to_regclass('public.circles') is null or to_regclass('public.circle_members') is null then
    raise exception 'Paste 078_circles.sql before 080_circle_plans.sql';
  end if;
  if to_regclass('public.group_trips') is null or to_regclass('public.group_trip_expenses') is null then
    raise exception 'Paste 055_group_trips.sql and 058_group_expenses.sql before 080_circle_plans.sql';
  end if;
end $$;

-- ------------------------------------------------- in, maybe, out (item 1)

alter table public.circle_members
  add column if not exists reply      text,
  add column if not exists replied_at timestamptz;

-- ------------------------------------------ way and start town (item 4)
-- The point is kept to two decimals (about a kilometre): enough to draw a
-- line and price a way, and no closer to a front door than the town is.
alter table public.circle_members
  add column if not exists travel_way text,
  add column if not exists start_town text,
  add column if not exists start_iso2 text,
  add column if not exists start_lat  numeric(5, 2),
  add column if not exists start_lon  numeric(6, 2);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'circle_members_reply_check') then
    alter table public.circle_members add constraint circle_members_reply_check
      check (reply is null or reply in ('in', 'maybe', 'out'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'circle_members_way_check') then
    alter table public.circle_members add constraint circle_members_way_check
      check (travel_way is null or travel_way in ('any', 'plane', 'train', 'car'));
  end if;
  -- A town name as a person would type it: 1 to 80 characters, trimmed, no
  -- control or direction-override characters (they make one name look like
  -- another), no link.
  if not exists (select 1 from pg_constraint where conname = 'circle_members_town_check') then
    alter table public.circle_members add constraint circle_members_town_check
      check (start_town is null or (
        char_length(start_town) between 1 and 80
        and start_town = btrim(start_town)
        and start_town !~ '[[:cntrl:]]'
        and start_town !~ '[\u200B-\u200F\u202A-\u202E\u2066-\u2069]'
        and position('http' in lower(start_town)) = 0
      ));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'circle_members_iso2_check') then
    alter table public.circle_members add constraint circle_members_iso2_check
      check (start_iso2 is null or start_iso2 ~ '^[A-Z]{2}$');
  end if;
  -- A point needs both halves and a town to belong to.
  if not exists (select 1 from pg_constraint where conname = 'circle_members_start_point_check') then
    alter table public.circle_members add constraint circle_members_start_point_check
      check (
        (start_lat is null) = (start_lon is null)
        and (start_lat is null or (start_town is not null
             and start_lat between -90 and 90 and start_lon between -180 and 180))
        and (start_iso2 is null or start_town is not null)
      );
  end if;
end $$;

-- The member writes their own way and town through 078's own-row policy
-- ("circle_members_own": user_id = auth.uid(), status stays 'joined'),
-- exactly as home_airport. The reply is NOT in this grant: it goes through
-- circle_set_reply, because an invited member may answer "maybe" and 078's
-- policy lets an invited row change only by joining.
grant update (travel_way, start_town, start_iso2, start_lat, start_lon) on public.circle_members to authenticated;

-- The owner invites with 078's insert policy, which cannot see the new
-- columns. Without this guard an owner could invite someone with "in" or a
-- town already filled. Every new row starts with them empty; only the
-- member fills them afterwards.
create or replace function public.circle_members_plan_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.reply is not null or new.replied_at is not null or new.travel_way is not null
     or new.start_town is not null or new.start_iso2 is not null
     or new.start_lat is not null or new.start_lon is not null then
    raise exception 'a member writes their own reply, way and town' using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;
drop trigger if exists circle_members_plan_guard on public.circle_members;
create trigger circle_members_plan_guard
  before insert on public.circle_members
  for each row execute function public.circle_members_plan_guard();

-- --------------------------------------------- reply by, vote by (item 2)
-- 078's "circles_update" policy already lets only the owner update a kring;
-- the two dates join its column grant. No order is forced between them:
-- the owner may want either alone.
alter table public.circles
  add column if not exists reply_by date,
  add column if not exists vote_by  date;
grant update (reply_by, vote_by) on public.circles to authenticated;

-- ------------------------------------------------ my limit, private (item 3)

create table if not exists public.circle_budgets (
  circle_id  uuid not null,
  user_id    uuid not null default auth.uid(),
  max_trip   integer not null check (max_trip between 1 and 99999),
  updated_at timestamptz not null default now(),
  primary key (circle_id, user_id),
  -- Leaving the kring (or being removed) takes the limit with the member.
  foreign key (circle_id, user_id) references public.circle_members (circle_id, user_id) on delete cascade
);

alter table public.circle_budgets enable row level security;

-- Your own row and nothing else, in every direction (055's budget rule).
drop policy if exists "circle_budgets_select_own" on public.circle_budgets;
create policy "circle_budgets_select_own" on public.circle_budgets
  for select using (user_id = auth.uid());
drop policy if exists "circle_budgets_insert_own" on public.circle_budgets;
create policy "circle_budgets_insert_own" on public.circle_budgets
  for insert with check (
    user_id = auth.uid()
    and (select public.circle_role(circle_id)) in ('owner', 'joined')
  );
drop policy if exists "circle_budgets_update_own" on public.circle_budgets;
create policy "circle_budgets_update_own" on public.circle_budgets
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "circle_budgets_delete_own" on public.circle_budgets;
create policy "circle_budgets_delete_own" on public.circle_budgets
  for delete using (user_id = auth.uid());

-- Supabase grants every new table to anon and authenticated. Take it all
-- back, then grant by name: no anon, and an update that can move only the
-- number (so an upsert from the client is update-then-insert, as
-- castCircleVote does).
revoke all on public.circle_budgets from public, anon, authenticated;
grant select, insert, delete on public.circle_budgets to authenticated;
grant update (max_trip, updated_at) on public.circle_budgets to authenticated;

-- The kring's answer about money, and only that (definition at the top):
-- members (joined), members_set (joined members with a limit) and fit (how
-- many of those limits fit p_price, a person, whole euros, on a 10 euro
-- grid; null below three limits or for a price out of range). No row for
-- anyone who is not the owner or a joined member.
create or replace function public.circle_budget_fit(p_circle uuid, p_price integer)
returns table (members integer, members_set integer, fit integer)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with ok as (
    select public.circle_role(p_circle) in ('owner', 'joined') as allowed
  ), m as (
    select count(*)::int as n
      from public.circle_members cm
     where cm.circle_id = p_circle and cm.status = 'joined'
  ), b as (
    select count(*)::int as n,
           count(*) filter (where floor(bu.max_trip / 10.0) * 10 >= ceil(p_price / 10.0) * 10)::int as f
      from public.circle_budgets bu
      join public.circle_members cm
        on cm.circle_id = bu.circle_id and cm.user_id = bu.user_id and cm.status = 'joined'
     where bu.circle_id = p_circle
  )
  select m.n,
         b.n,
         case when b.n >= 3 and p_price between 1 and 99999 then b.f end
    from m, b, ok
   where ok.allowed;
$$;

-- -------------------------------------------------------- the reply (item 1)
-- The member's own answer. 'in' from an invited member is also saying yes
-- to the kring (status 'joined'), the same step as respondCircleInvite;
-- 'maybe' and 'out' leave the status as it is, so an invited face can read
-- "maybe" without joining. Null takes the answer back. Answers jsonb:
-- { ok, reply, status } or { error: 'gone' | 'bad_reply' }.
create or replace function public.circle_set_reply(p_circle uuid, p_reply text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_status text;
begin
  if auth.uid() is null then
    return '{"error": "gone"}'::jsonb;
  end if;
  if p_reply is not null and p_reply not in ('in', 'maybe', 'out') then
    return '{"error": "bad_reply"}'::jsonb;
  end if;
  select cm.status into v_status
    from public.circle_members cm
   where cm.circle_id = p_circle and cm.user_id = auth.uid()
     for update;
  if not found then
    return '{"error": "gone"}'::jsonb;
  end if;
  update public.circle_members cm
     set reply        = p_reply,
         replied_at   = case when p_reply is null then null else now() end,
         status       = case when p_reply = 'in' then 'joined' else cm.status end,
         responded_at = case when p_reply = 'in' and cm.status = 'invited' then now() else cm.responded_at end,
         updated_at   = now()
   where cm.circle_id = p_circle and cm.user_id = auth.uid();
  return jsonb_build_object('ok', true, 'reply', p_reply,
                            'status', case when p_reply = 'in' then 'joined' else v_status end);
end;
$$;

-- ------------------------------------------------- costs, shared (item 5)
-- The tie from a group trip to the kring it came from. Set only by
-- circle_costs_group (no column grant; the guard below holds for a direct
-- insert too). A deleted kring leaves its group trips and their costs:
-- money records do not vanish with a kring.
alter table public.group_trips
  add column if not exists circle_id uuid references public.circles(id) on delete set null;
create index if not exists group_trips_circle_idx on public.group_trips(circle_id);

-- 055 lets anyone insert a group trip they own. Only the kring's owner may
-- tie one to a kring, so nobody can hang a group trip on someone else's.
create or replace function public.group_trips_circle_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.circle_id is not null and not exists (
    select 1 from public.circles k where k.id = new.circle_id and k.owner_id = new.owner_id
  ) then
    raise exception 'only the kring''s owner ties a group trip to it' using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;
drop trigger if exists group_trips_circle_guard on public.group_trips;
create trigger group_trips_circle_guard
  before insert or update of circle_id on public.group_trips
  for each row execute function public.group_trips_circle_guard();

-- After "Make the trip" (makeCircleTrip makes p_plan): the group trip for
-- that plan, made once. group_trips.booked_plan_id = p_plan is what the
-- plan's Costs tab already looks for (costs/pickBackend.js), so the shared
-- costs show there and in Settle up with no new ledger. The people put in
-- it, as 'joined': the kring's joined members who did not answer 'out' and
-- are still accepted friends of the owner (055's rule for a group trip).
-- Calling again adds whoever joined since and changes nothing else. A
-- second trip of the same kring gets its own group, so costs never mix.
-- Answers jsonb: { ok, group, created, added } or
-- { error: 'gone' | 'owner_only' | 'not_your_trip' }.
create or replace function public.circle_costs_group(p_circle uuid, p_plan uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_role    text;
  v_owner   uuid;
  v_name    text;
  v_group   uuid;
  v_created boolean := false;
  v_added   integer;
begin
  v_role := public.circle_role(p_circle);
  if v_role is null or v_role = 'invited' then
    return '{"error": "gone"}'::jsonb;
  end if;
  if v_role <> 'owner' then
    return '{"error": "owner_only"}'::jsonb;
  end if;
  -- One caller at a time per kring, so two taps make one group.
  select k.owner_id, k.name into v_owner, v_name
    from public.circles k where k.id = p_circle
     for update;
  if p_plan is null or not exists (
    select 1 from public.trip_plans t where t.id = p_plan and t.user_id = auth.uid()
  ) then
    return '{"error": "not_your_trip"}'::jsonb;
  end if;

  select g.id into v_group
    from public.group_trips g
   where g.circle_id = p_circle and g.owner_id = v_owner and g.booked_plan_id = p_plan
   order by g.created_at
   limit 1;
  if v_group is null then
    insert into public.group_trips (owner_id, title, booked_plan_id, circle_id)
    values (v_owner, v_name, p_plan, p_circle)
    returning id into v_group;
    v_created := true;
  end if;

  insert into public.group_trip_members (group_id, user_id, status, invited_by, responded_at)
  select v_group, cm.user_id, 'joined', v_owner, now()
    from public.circle_members cm
   where cm.circle_id = p_circle
     and cm.status = 'joined'
     and cm.user_id <> v_owner
     and cm.reply is distinct from 'out'
     and public.link_status_with_me(cm.user_id) = 'accepted'
  on conflict (group_id, user_id) do nothing;
  get diagnostics v_added = row_count;

  return jsonb_build_object('ok', true, 'group', v_group, 'created', v_created, 'added', v_added);
end;
$$;

-- ------------------------------------------------------- execute grants
-- Postgres gives EXECUTE on a new function to PUBLIC, and Supabase's
-- defaults add anon and authenticated. Take it all back from the five
-- functions of this file, then grant the three the app calls.
do $$
declare
  s text;
begin
  foreach s in array array[
    'circle_members_plan_guard()',
    'group_trips_circle_guard()',
    'circle_budget_fit(uuid, integer)',
    'circle_set_reply(uuid, text)',
    'circle_costs_group(uuid, uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', s);
  end loop;
  foreach s in array array[
    'circle_budget_fit(uuid, integer)',
    'circle_set_reply(uuid, text)',
    'circle_costs_group(uuid, uuid)'
  ] loop
    execute format('grant execute on function public.%s to authenticated', s);
  end loop;
end $$;

-- ---------------------------------------------------------------- self-check

do $$
declare
  bad text;
  s   text;
begin
  if not exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'circle_budgets' and rowsecurity) then
    raise exception 'row level security is off on circle_budgets';
  end if;
  -- The limit table has exactly one select policy and it names the caller.
  if (select count(*) from pg_policies where schemaname = 'public' and tablename = 'circle_budgets' and cmd = 'SELECT') <> 1
     or not exists (
       select 1 from pg_policies
        where schemaname = 'public' and tablename = 'circle_budgets' and cmd = 'SELECT'
          and qual like '%user_id = auth.uid()%' and qual not like '%circle_role%'
     ) then
    raise exception 'circle_budgets must be readable by its own member only';
  end if;
  foreach s in array array['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger'] loop
    if has_table_privilege('anon', 'public.circle_budgets', s) then
      raise exception 'anon holds % on circle_budgets', s;
    end if;
  end loop;
  if has_column_privilege('authenticated', 'public.circle_budgets', 'user_id', 'UPDATE')
     or has_column_privilege('authenticated', 'public.circle_budgets', 'circle_id', 'UPDATE')
     or not has_column_privilege('authenticated', 'public.circle_budgets', 'max_trip', 'UPDATE') then
    raise exception 'the column-level update grant on circle_budgets is wrong';
  end if;
  -- The reply moves only through circle_set_reply; the way and town are
  -- the member's own columns; the dates are the owner's; the tie to a
  -- kring is the function's.
  if has_column_privilege('authenticated', 'public.circle_members', 'reply', 'UPDATE')
     or has_column_privilege('authenticated', 'public.circle_members', 'replied_at', 'UPDATE')
     or not has_column_privilege('authenticated', 'public.circle_members', 'travel_way', 'UPDATE')
     or not has_column_privilege('authenticated', 'public.circle_members', 'start_town', 'UPDATE')
     or not has_column_privilege('authenticated', 'public.circles', 'reply_by', 'UPDATE')
     or has_column_privilege('authenticated', 'public.circles', 'owner_id', 'UPDATE')
     or has_column_privilege('authenticated', 'public.group_trips', 'circle_id', 'UPDATE') then
    raise exception 'a column-level update grant of 080 is wrong';
  end if;
  -- 078's and 055's grants are still what they were.
  if not has_column_privilege('authenticated', 'public.circle_members', 'home_airport', 'UPDATE')
     or not has_column_privilege('authenticated', 'public.circles', 'name', 'UPDATE')
     or has_table_privilege('anon', 'public.circles', 'select')
     or has_table_privilege('anon', 'public.circle_members', 'select') then
    raise exception '078''s grants changed';
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'circle_members_plan_guard' and not tgisinternal)
     or not exists (select 1 from pg_trigger where tgname = 'group_trips_circle_guard' and not tgisinternal) then
    raise exception 'a guard trigger of 080 is missing';
  end if;

  select string_agg(p.oid::regprocedure::text, ', ') into bad
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('circle_members_plan_guard', 'group_trips_circle_guard', 'circle_budget_fit',
                       'circle_set_reply', 'circle_costs_group')
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) as c where c like 'search_path=%');
  if bad is not null then
    raise exception 'no pinned search_path on: %', bad;
  end if;
  select string_agg(p.oid::regprocedure::text, ', ') into bad
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('circle_members_plan_guard', 'group_trips_circle_guard', 'circle_budget_fit',
                       'circle_set_reply', 'circle_costs_group')
     and (has_function_privilege('anon', p.oid, 'execute')
          or (p.proname like '%guard' and has_function_privilege('authenticated', p.oid, 'execute')));
  if bad is not null then
    raise exception 'a role runs what it must not: %', bad;
  end if;
  if not has_function_privilege('authenticated', 'public.circle_budget_fit(uuid, integer)', 'execute')
     or not has_function_privilege('authenticated', 'public.circle_set_reply(uuid, text)', 'execute')
     or not has_function_privilege('authenticated', 'public.circle_costs_group(uuid, uuid)', 'execute') then
    raise exception 'a grant the app needs is missing';
  end if;
  -- The money answer has three counts and no column that could carry a limit.
  if (select string_agg(a, ',' order by o) from unnest(
        (select p.proargnames from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'circle_budget_fit')) with ordinality as x(a, o))
     <> 'p_circle,p_price,members,members_set,fit' then
    raise exception 'circle_budget_fit must answer members, members_set and fit only';
  end if;
  raise notice 'circle plans self-check passed';
end $$;

notify pgrst, 'reload schema';

commit;
