-- Down for 089_merge_on_server.sql.
--
-- No traveller data is lost: every kept thing and every setting stays as it
-- is. ONE-WAY for one thing only: when each settings key and each part of it
-- last changed (key_times, part_times, merged_at) is dropped. Applying 089
-- again starts from the time of the whole blob, which is what an account that
-- never merged has too.
--
-- The app needs no rollback: without the functions PostgREST answers PGRST202
-- and the app merges on the device again, as before 089.

begin;

drop function if exists public.merge_account_things(jsonb, uuid);
drop function if exists public.merge_user_settings(jsonb, uuid);
alter table public.user_settings
  drop column if exists key_times,
  drop column if exists part_times,
  drop column if exists merged_at;

notify pgrst, 'reload schema';

do $$
begin
  if to_regprocedure('public.merge_account_things(jsonb, uuid)') is not null
     or to_regprocedure('public.merge_user_settings(jsonb, uuid)') is not null then
    raise exception 'a merge function is still there';
  end if;
  raise notice 'merge on server removed';
end $$;

commit;
