-- Down for 092_purge_queue_min.sql: back to 061's rule, where every deleted
-- account queues its folder.
--
-- ONE-WAY for one thing only: the folder rows 092 took out of the queue do not
-- come back. They named folders without a file, so nothing is left behind.
-- Pasting twice is safe. The app and upload-scan need no change.

begin;

create or replace function public.user_uploads_queue_folder()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.upload_purge_queue (path, is_prefix, reason)
  values (old.id::text || '/', true, 'account_deleted');
  return old;
end;
$$;
revoke all on function public.user_uploads_queue_folder() from public, anon, authenticated;

do $$ begin raise notice 'purge queue rule of 061 is back'; end $$;

commit;
