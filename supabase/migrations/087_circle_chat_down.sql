-- 087_circle_chat_down.sql
--
-- *** DOWN MIGRATION FOR 087, APPLIED BY THE OWNER ONLY TO ROLL BACK
-- "ONE CHAT PER GROUP" (K1, Friends round 5). ***
-- Paste in the Supabase SQL editor. Pasting twice is safe.
--
-- NOTHING IS LOST. Before anything is dropped, the chat is copied to the
-- private schema `archive`, which the API does not serve and no app role can
-- read:
--   archive.circle_chat_087_messages   every message, card and moved note
--   archive.circle_chat_087_reactions  every heart
-- Pasting 087_circle_chat.sql again puts them back (its restore block) and
-- then drops the archive tables. To throw the copy away instead, drop the
-- two tables by hand.
--
-- THE PHOTOS STAY. This file does not delete a storage object and does not
-- drop the circle-album bucket (Supabase refuses to drop a bucket that holds
-- objects, and deleting rows in storage.objects from SQL leaves the files
-- behind). It drops the bucket's three policies, so no app role reads,
-- uploads or deletes there until 087 is pasted again. To remove the photos
-- for good: empty the bucket in the Dashboard (Storage, circle-album, select
-- all, Delete), then delete the bucket there.
-- KEPT IN PLACE: every group, member, proposal, vote and 086's notes (the
-- app's fallback shows them again as the chat).
--
-- Revert the app's use of 087 first (`git revert`), or leave it: the app
-- reads circle_messages once a session and, on PGRST205 or 42P01, shows the
-- notes as the chat with no album and no hearts by itself.

begin;

create schema if not exists archive;
revoke all on schema archive from public, anon, authenticated;

create table if not exists archive.circle_chat_087_messages (
  id         uuid primary key,
  circle_id  uuid not null,
  author     uuid not null,
  created_at timestamptz not null,
  kind       text not null,
  body       text,
  photo_path text,
  place_id   text,
  step       text,
  saved_at   timestamptz not null default now()
);
create table if not exists archive.circle_chat_087_reactions (
  message_id uuid not null,
  user_id    uuid not null,
  kind       text not null,
  created_at timestamptz not null,
  primary key (message_id, user_id)
);
revoke all on archive.circle_chat_087_messages, archive.circle_chat_087_reactions from public, anon, authenticated;

-- The copy. Guarded, so a second paste (087 already gone) copies nothing and
-- keeps the first copy.
do $$
begin
  if to_regclass('public.circle_messages') is not null then
    insert into archive.circle_chat_087_messages (id, circle_id, author, created_at, kind, body, photo_path, place_id, step)
    select id, circle_id, author, created_at, kind, body, photo_path, place_id, step from public.circle_messages
    on conflict (id) do nothing;
  end if;
  if to_regclass('public.circle_reactions') is not null then
    insert into archive.circle_chat_087_reactions (message_id, user_id, kind, created_at)
    select message_id, user_id, kind, created_at from public.circle_reactions
    on conflict (message_id, user_id) do nothing;
  end if;
end $$;

-- The bucket's policies go; the bucket and its objects stay (see the top).
drop policy if exists circle_album_read on storage.objects;
drop policy if exists circle_album_upload on storage.objects;
drop policy if exists circle_album_delete on storage.objects;
drop function if exists public.circle_album_member(text);

drop trigger if exists circle_proposals_card on public.circle_proposals;
drop function if exists public.circle_proposals_card();
-- Dropping the table drops its trigger without firing it: no note is deleted.
drop table if exists public.circle_reactions;
drop table if exists public.circle_messages;
drop function if exists public.circle_messages_note_gone();

do $$
declare n int;
begin
  select count(*) into n from archive.circle_chat_087_messages;
  raise notice 'circle chat removed; % messages kept in archive.circle_chat_087_messages', n;
end $$;

commit;
