-- 094_export_circles_down.sql
--
-- *** DOWN MIGRATION FOR 094, APPLIED BY THE OWNER ONLY TO ROLL IT BACK. ***
-- Paste in the Supabase SQL editor. Pasting twice is safe.
--
-- *** THIS BRINGS OTHER MEMBERS' ACCOUNT IDS AND AMOUNTS BACK INTO THE DOWNLOAD ***
-- (groupTrips.expenses), and the ids, names, amounts, notes and photos of friends
-- in saved trips. The owner had them taken out on 2026-12-25. So undo 094 only when
-- "Download my data" is broken, and apply a repaired 094 soon after.
--
-- Puts export_user_data() of 069 (schema 4) back, word for word: 094 kept that
-- very function under the name export_user_data_v4, and this gives it its own
-- name and its grants again. The helpers of 094 go.
--
-- UNDO 094 BEFORE 069. The function kept here needs export_user_data_v3 of 069.
-- If 069 was undone first, its down file already put schema 3 in place: this
-- file then leaves that one alone and only drops the function kept for schema 4,
-- so "Download my data" keeps working.
--
-- WHAT STOPS WORKING. "Download my data" says nothing of the circles again.
-- No row is touched, and the app needs no change.

begin;

do $$
begin
  -- Only when 094 is there, so a second paste never drops the function it put back.
  if to_regprocedure('public.export_user_data_v4()') is null then
    raise notice '094 is not there: nothing to undo';
  elsif to_regprocedure('public.export_user_data_v3()') is null then
    drop function public.export_user_data_v4();
    raise notice '069 was undone before 094: its export stays, schema 4 is dropped';
  else
    drop function if exists public.export_user_data();
    alter function public.export_user_data_v4() rename to export_user_data;
    raise notice 'export schema 4 of 069 is back';
    raise warning 'the download holds the account ids and amounts of other members again: apply a repaired 094 soon';
  end if;
end $$;

-- Outside the block above, so they also go when 069 was undone first.
drop function if exists public.privacy_drop_ids(jsonb, uuid);
drop function if exists public.privacy_account_thing(jsonb, uuid);
drop function if exists public.privacy_trip_extras(jsonb, uuid);
drop function if exists public.privacy_trip_cost(jsonb, uuid);
drop function if exists public.privacy_trip_people(jsonb, uuid);
drop function if exists public.privacy_own_share(jsonb, uuid[], integer, uuid);

revoke all on function public.export_user_data() from public, anon;
grant execute on function public.export_user_data() to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
