-- 080_circle_plans_down.sql
--
-- *** DOWN MIGRATION FOR 080, APPLIED BY THE OWNER ONLY TO ROLL BACK THE
-- KRING PLANS (K1, Friends). ***
-- Paste in the Supabase SQL editor. Pasting twice is safe.
--
-- ONE-WAY FOR THIS DATA. Deleted for good: every in, maybe or out answer
-- and its time, every "Reply by" and "Vote by" date, every private limit
-- (circle_budgets), every way to travel and start town. KEPT: every kring,
-- member, proposal, vote and date range (078), and every group trip a kring
-- made with all its members, costs and "paid" marks (055, 058, 077); those
-- group trips only lose their tie to the kring (group_trips.circle_id) and
-- read as ordinary group trips from then on.
--
-- Revert the app's use of 080 first (`git revert`), so no screen offers
-- these features while the columns are gone. An app that probes first
-- (rpc circle_budget_fit, PGRST202) hides them by itself.
--
-- ORDER. The functions, then the triggers and their functions, then the
-- table, then the columns.

begin;

drop function if exists public.circle_costs_group(uuid, uuid);
drop function if exists public.circle_set_reply(uuid, text);
drop function if exists public.circle_budget_fit(uuid, integer);

do $$
begin
  if to_regclass('public.group_trips') is not null then
    drop trigger if exists group_trips_circle_guard on public.group_trips;
  end if;
  if to_regclass('public.circle_members') is not null then
    drop trigger if exists circle_members_plan_guard on public.circle_members;
  end if;
end $$;
drop function if exists public.group_trips_circle_guard();
drop function if exists public.circle_members_plan_guard();

drop table if exists public.circle_budgets;

-- A dropped column takes its check constraints, its index and its column
-- grant with it; 055's and 078's own grants stay as they were.
alter table if exists public.group_trips
  drop column if exists circle_id;
alter table if exists public.circles
  drop column if exists reply_by,
  drop column if exists vote_by;
alter table if exists public.circle_members
  drop column if exists reply,
  drop column if exists replied_at,
  drop column if exists travel_way,
  drop column if exists start_town,
  drop column if exists start_iso2,
  drop column if exists start_lat,
  drop column if exists start_lon;

do $$
begin
  if to_regclass('public.circle_budgets') is not null
     or exists (
       select 1 from information_schema.columns
        where table_schema = 'public'
          and ((table_name = 'circle_members' and column_name in
                 ('reply', 'replied_at', 'travel_way', 'start_town', 'start_iso2', 'start_lat', 'start_lon'))
            or (table_name = 'circles' and column_name in ('reply_by', 'vote_by'))
            or (table_name = 'group_trips' and column_name = 'circle_id'))
     )
     or exists (
       select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public'
          and p.proname in ('circle_members_plan_guard', 'group_trips_circle_guard', 'circle_budget_fit',
                            'circle_set_reply', 'circle_costs_group')
     ) then
    raise exception 'something of 080 is still there';
  end if;
  raise notice 'circle plans removed';
end $$;

notify pgrst, 'reload schema';

commit;
