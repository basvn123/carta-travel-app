-- 093_circle_photos_down.sql
--
-- *** DOWN MIGRATION FOR 093, APPLIED BY THE OWNER ONLY TO ROLL IT BACK. ***
-- Paste in the Supabase SQL editor. Pasting twice is safe.
--
-- WHAT STOPS WORKING. A photo of a circle's chat stays in the bucket
-- `circle-album` for good again when its account or its circle is deleted, as
-- before 093. Nothing lists it, and the photos left behind can no longer be
-- counted or queued. upload-scan finds no queue and goes on with the uploads.
-- docs/legal/ARTICLE30.md is then wrong about these photos.
--
-- WHAT IS KEPT. The rows still waiting go to the private schema `archive`,
-- which the API does not serve and no app role can read:
--   archive.circle_photo_093_queue
-- Pasting 093_circle_photos.sql again puts them back and drops the copy. No
-- photo and no message is touched. A file upload-scan has already deleted does
-- not come back.
--
-- What is deleted while 093 is off is not queued later by itself:
-- circle_photos_left_behind() counts it once 093 is back.

begin;

create schema if not exists archive;
revoke all on schema archive from public, anon, authenticated;

create table if not exists archive.circle_photo_093_queue (
  path      text primary key,
  reason    text not null,
  queued_at timestamptz not null,
  saved_at  timestamptz not null default now()
);
revoke all on archive.circle_photo_093_queue from public, anon, authenticated;

-- Guarded, so a second paste (093 already gone) keeps the first copy.
do $$
begin
  if to_regclass('public.circle_photo_purge_queue') is not null then
    insert into archive.circle_photo_093_queue (path, reason, queued_at)
    select path, reason, queued_at from public.circle_photo_purge_queue
    on conflict (path) do nothing;
  end if;
  -- 087 may be rolled back already; its triggers went with its table.
  if to_regclass('public.circle_messages') is not null then
    drop trigger if exists circle_photo_message_gone on public.circle_messages;
    drop trigger if exists circle_photo_message_added on public.circle_messages;
  end if;
end $$;

drop trigger if exists on_auth_user_deleted_circle_photos on auth.users;
drop trigger if exists circle_photo_circle_gone on public.circles;

drop function if exists public.circle_photos_queue_left_behind(bigint);
drop function if exists public.circle_photos_left_behind();
drop function if exists public.circle_photos_unused();
drop function if exists public.circle_photo_message_gone();
drop function if exists public.circle_photo_message_added();
drop function if exists public.circle_photo_account_gone();
drop function if exists public.circle_photo_circle_gone();
drop index if exists public.circle_messages_photo_path_idx;
drop table if exists public.circle_photo_purge_queue;

do $$
declare n int;
begin
  select count(*) into n from archive.circle_photo_093_queue;
  raise notice 'circle photo queue removed; % waiting files kept in archive.circle_photo_093_queue', n;
end $$;

notify pgrst, 'reload schema';

commit;
