-- 084_circle_purse.sql
--
-- *** WRITTEN FOR THE OWNER TO APPLY (K1, Friends round 3, the owner's yes of
-- 2026-12-12: "a cost belongs to a trip or to 'Zonder reis'"). Paste the whole
-- file in the Supabase SQL editor, after 080. Pasting twice is safe. ***
--
-- WHAT IT ADDS. A kring (078) has its trips as group trips (080's
-- group_trips.circle_id, one per trip, made by circle_costs_group); each of
-- those has its own ledger (058, 077) that the trip's Kosten tab reads. This
-- file adds the kring's own ledger for costs that belong to no trip, "Zonder
-- reis": one more group trip of the kring, marked is_purse, with the kring's
-- joined people in it. It reuses 058's tables, policies, settlements and pay
-- links as they are, so no new money table and no new rule on money.
--
--   group_trips.is_purse     true on the kring's one purse (unique per kring)
--   circle_purse_group(c)    finds or makes the purse; any joined member of
--                            the kring may call it; owner = the kring's owner
--                            (080's guard holds); members = the kring's
--                            joined members who are still accepted friends
--                            of its owner; calling again adds whoever joined
--                            since and changes nothing else.
--                            -> { ok, group, created, added } or { error }
--   circle_ledgers(c)        the kring's ledgers the caller is in: each of
--                            its group trips where the caller is owner or
--                            joined, with the trip's first stop (place id,
--                            city) and its first and last dates. Nothing for
--                            someone outside the kring or still invited.
--
-- WHAT A MEMBER LEARNS. circle_ledgers shows a trip's first place and its
-- dates only to people who are already in that trip's group (058 already
-- shows them its costs). Nobody sees a trip they are not in.
--
-- IT IS ADDITIVE. One nullable-free column with a default (false), one check,
-- one partial unique index, two functions. No policy, grant or function of
-- 055, 058, 077, 078 or 080 changes. is_purse is not in 055's column update
-- grant, so a client cannot turn a trip into a purse or back.
--
-- THE APP WITHOUT THIS FILE. The app probes once a session with
-- rpc('circle_ledgers') on the zero id; PGRST202 means 084 is not applied,
-- and the group's Kosten page says it is not there yet. Nothing is faked.
--
-- NEEDS 080 (group_trips.circle_id). The down file is 084_circle_purse_down.sql;
-- run it BEFORE 080's down file.

begin;

do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'group_trips' and column_name = 'circle_id'
  ) then
    raise exception 'Paste 080_circle_plans.sql before 084_circle_purse.sql';
  end if;
end $$;

-- ----------------------------------------------------------------- the mark
alter table public.group_trips
  add column if not exists is_purse boolean not null default false;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'group_trips_purse_circle_check') then
    alter table public.group_trips add constraint group_trips_purse_circle_check
      check (not is_purse or circle_id is not null);
  end if;
end $$;

-- One purse a kring, so two taps at once make one.
create unique index if not exists group_trips_one_purse
  on public.group_trips(circle_id) where is_purse;

-- ------------------------------------------------------------ the functions
create or replace function public.circle_purse_group(p_circle uuid)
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
  -- One caller at a time per kring.
  select k.owner_id, k.name into v_owner, v_name
    from public.circles k where k.id = p_circle
     for update;

  select g.id into v_group
    from public.group_trips g
   where g.circle_id = p_circle and g.is_purse
   limit 1;
  if v_group is null then
    insert into public.group_trips (owner_id, title, circle_id, is_purse)
    values (v_owner, v_name, p_circle, true)
    returning id into v_group;
    v_created := true;
  end if;

  -- The kring's joined people who are still accepted friends of its owner
  -- (055's rule for a group, checked against the owner, not the caller).
  insert into public.group_trip_members (group_id, user_id, status, invited_by, responded_at)
  select v_group, cm.user_id, 'joined', v_owner, now()
    from public.circle_members cm
   where cm.circle_id = p_circle
     and cm.status = 'joined'
     and cm.user_id <> v_owner
     and exists (
       select 1 from public.friendships f
        where f.status = 'accepted'
          and least(f.requester_id, f.addressee_id) = least(v_owner, cm.user_id)
          and greatest(f.requester_id, f.addressee_id) = greatest(v_owner, cm.user_id)
     )
  on conflict (group_id, user_id) do nothing;
  get diagnostics v_added = row_count;

  return jsonb_build_object('ok', true, 'group', v_group, 'created', v_created, 'added', v_added);
end;
$$;

create or replace function public.circle_ledgers(p_circle uuid)
returns table (
  group_id uuid, title text, booked_plan_id uuid, is_purse boolean,
  place_id text, city text, starts_on date, ends_on date
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select g.id, g.title, g.booked_plan_id, g.is_purse,
         s.destination_id, s.city, d.first_day, d.last_day
    from public.group_trips g
    left join lateral (
      select st.destination_id, st.city
        from public.trip_plan_stops st
       where st.trip_plan_id = g.booked_plan_id
       order by st.position
       limit 1
    ) s on true
    left join lateral (
      select min(st.arrive_date) as first_day, max(coalesce(st.depart_date, st.arrive_date)) as last_day
        from public.trip_plan_stops st
       where st.trip_plan_id = g.booked_plan_id
    ) d on true
   where g.circle_id = p_circle
     and public.circle_role(p_circle) in ('owner', 'joined')
     and public.group_role(g.id) in ('owner', 'joined')
   order by g.is_purse, d.first_day nulls last, g.created_at;
$$;

-- ------------------------------------------------------- execute grants
-- Postgres gives EXECUTE on a new function to PUBLIC, and Supabase's
-- defaults add anon and authenticated: take it back, grant the app's two.
revoke all on function public.circle_purse_group(uuid) from public, anon, authenticated;
revoke all on function public.circle_ledgers(uuid) from public, anon, authenticated;
grant execute on function public.circle_purse_group(uuid) to authenticated;
grant execute on function public.circle_ledgers(uuid) to authenticated;

-- ---------------------------------------------------------------- self-check
do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'group_trips' and column_name = 'is_purse'
  ) then
    raise exception 'group_trips.is_purse is missing';
  end if;
  if has_column_privilege('authenticated', 'public.group_trips', 'is_purse', 'UPDATE')
     or has_column_privilege('authenticated', 'public.group_trips', 'circle_id', 'UPDATE') then
    raise exception 'a client may change is_purse or circle_id';
  end if;
  if has_function_privilege('anon', 'public.circle_purse_group(uuid)', 'execute')
     or has_function_privilege('anon', 'public.circle_ledgers(uuid)', 'execute') then
    raise exception 'anon may call a purse function';
  end if;
  if not has_function_privilege('authenticated', 'public.circle_purse_group(uuid)', 'execute')
     or not has_function_privilege('authenticated', 'public.circle_ledgers(uuid)', 'execute') then
    raise exception 'the app cannot call a purse function';
  end if;
  -- 058's policies are still there, untouched.
  if (select count(*) from pg_policies where schemaname = 'public' and tablename = 'group_trip_expenses') < 3 then
    raise exception '058''s expense policies are missing';
  end if;
  raise notice 'circle purse self-check passed';
end $$;

commit;
