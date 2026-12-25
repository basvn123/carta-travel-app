-- 094_export_circles_down.sql
--
-- *** DOWN MIGRATION FOR 094, APPLIED BY THE OWNER ONLY TO ROLL IT BACK. ***
-- Paste in the Supabase SQL editor. Pasting twice is safe.
--
-- Puts export_user_data() of 069 (schema 4) back, word for word: 094 kept that
-- very function under the name export_user_data_v4, and this gives it its own
-- name and its grants again.
--
-- WHAT STOPS WORKING. "Download my data" says nothing of the circles again.
-- No row is touched, and the app needs no change.

begin;

do $$
begin
  -- Only when 094 is there, so a second paste never drops the function it put back.
  if to_regprocedure('public.export_user_data_v4()') is not null then
    drop function if exists public.export_user_data();
    alter function public.export_user_data_v4() rename to export_user_data;
  end if;
end $$;

revoke all on function public.export_user_data() from public, anon;
grant execute on function public.export_user_data() to authenticated, service_role;

do $$ begin raise notice 'export schema 4 of 069 is back'; end $$;

notify pgrst, 'reload schema';

commit;
