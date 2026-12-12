-- 084_circle_purse_down.sql
--
-- *** DOWN MIGRATION FOR 084, APPLIED BY THE OWNER ONLY TO ROLL BACK THE
-- KRING'S "ZONDER REIS" LEDGER (K1, Friends round 3). ***
-- Paste in the Supabase SQL editor. Pasting twice is safe. Run it BEFORE
-- 080's down file (080's down drops group_trips.circle_id).
--
-- ONE-WAY FOR THE MARK ONLY. Dropped: the two functions, the index, the
-- check and the is_purse column. KEPT: every purse group trip with all its
-- members, costs and "paid" marks (058, 077). Without the mark a purse reads
-- as an ordinary group trip of the kring, named after the kring, from then on:
-- money records never vanish with a rollback.
--
-- Revert the app's use of 084 first (`git revert`); an app that probes
-- first (rpc circle_ledgers, PGRST202) hides the group's Kosten by itself.

begin;

drop function if exists public.circle_ledgers(uuid);
drop function if exists public.circle_purse_group(uuid);
drop index if exists public.group_trips_one_purse;

do $$
begin
  if to_regclass('public.group_trips') is not null then
    alter table public.group_trips drop constraint if exists group_trips_purse_circle_check;
    alter table public.group_trips drop column if exists is_purse;
  end if;
end $$;

do $$
begin
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'group_trips' and column_name = 'is_purse'
  ) then
    raise exception 'is_purse is still there';
  end if;
  raise notice 'circle purse removed';
end $$;

commit;
