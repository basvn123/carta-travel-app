-- 087_circle_chat.sql
--
-- *** WRITTEN, NOT APPLIED. THE OWNER APPLIES IT (docs/owner/supabase-migrations.md). ***
-- K1, Friends round 5 (owner, 2026-12-13, reels.md note 67i: "one chat per
-- group about everything, where people share thoughts, react and keep a
-- shared album"; comp v13 board I). It replaces 086's notes per step:
--
--   circle_messages    one chat per group. kind 'text' (a body of 1 to 2000
--                      characters), 'photo' (an object in the circle-album
--                      bucket, in the group's own folder) or 'proposal' (a
--                      place someone proposed in Waar, drawn as a photo card
--                      with "Stem"). `step` keeps where a moved note came from
--                      ("Ana, bij Waar"). Members read; each writes as
--                      themselves and deletes their own; no update.
--   circle_reactions   a heart on a message, one per person (kind 'heart'
--                      for now). Members read; each adds and takes back their own.
--   proposal cards     written by the database, not the app: a place proposed
--                      in Waar posts its card, a place removed takes it away.
--                      No client writes a card or deletes one, so the chat
--                      and Waar always agree. Every place proposed before
--                      this file gets its card at its own time.
--   bucket circle-album  private, JPEG only, at most 3 MB (the app sends
--                      about 1600 px). Objects are <circle_id>/<uuid>.jpg.
--                      Members of that group read; a member uploads into
--                      their group's folder; the uploader deletes their own.
--                      The photos are the group's own: they are never
--                      published, so they do not go through the moderated
--                      upload path (061, user-uploads).
--   the notes move     every circle_notes row is copied into circle_messages
--                      as a text with its step, author, time and its own id.
--                      circle_notes stays as it is (the app's fallback reads
--                      it while this file is not live). Deleting a moved note
--                      in the chat also deletes the note it came from, so a
--                      second paste never brings a deleted note back.
--
-- IT IS ADDITIVE. Two tables, three storage policies, one bucket, four
-- functions and three triggers. No policy, grant or function of 078 to 086
-- changes meaning; circle_proposals gains two triggers that only write the
-- chat.
--
-- THE APP WITHOUT THIS FILE. Once a session the app reads circle_messages;
-- PGRST205 or 42P01 (no such table) means 087 is not there, and the chat
-- shows 086's notes as its messages, writes a new message as a note (with
-- the step it was opened from, else 'who') and hides the album and the
-- hearts (src/together/circle/circleChat.js). Nothing is faked.
--
-- Needs 078 and 086 live (they are) and Supabase Storage. Pasting twice is
-- safe. Down: 087_circle_chat_down.sql (lossless: it keeps the chat in the
-- private schema `archive`, and pasting this file again puts it back).

begin;

do $$
begin
  if to_regclass('public.circles') is null or to_regprocedure('public.circle_role(uuid)') is null then
    raise exception 'Paste 078_circles.sql before 087_circle_chat.sql';
  end if;
  if to_regclass('public.circle_notes') is null then
    raise exception 'Paste 086_circle_plan.sql before 087_circle_chat.sql';
  end if;
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise exception 'Supabase Storage (schema storage) is missing; 087 needs it';
  end if;
end $$;

-- ---------------------------------------------------------------- tables

create table if not exists public.circle_messages (
  id         uuid primary key default gen_random_uuid(),
  circle_id  uuid not null references public.circles(id) on delete cascade,
  author     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  kind       text not null default 'text' check (kind in ('text', 'photo', 'proposal')),
  body       text check (body is null or (char_length(body) <= 2000 and char_length(btrim(body)) >= 1)),
  photo_path text,
  place_id   text check (place_id is null or place_id ~ '^[A-Za-z0-9_:.-]{1,80}$'),
  step       text check (step is null or step in ('who', 'when', 'where', 'trip', 'done')),
  -- Each kind carries its own part and nothing else's. A photo lies in its
  -- own group's folder, so a message cannot point at another group's photo.
  constraint circle_messages_kind_parts check (
    (kind = 'text' and body is not null and photo_path is null and place_id is null)
    or (kind = 'photo' and place_id is null and photo_path is not null
        and photo_path ~ ('^' || circle_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'))
    or (kind = 'proposal' and photo_path is null and place_id is not null)
  )
);
create index if not exists circle_messages_circle_idx on public.circle_messages(circle_id, created_at desc);
create index if not exists circle_messages_album_idx on public.circle_messages(circle_id, created_at desc) where kind = 'photo';
-- One card a place a group (a place proposed twice keeps its first card).
create unique index if not exists circle_messages_card_idx on public.circle_messages(circle_id, place_id) where kind = 'proposal';

create table if not exists public.circle_reactions (
  message_id uuid not null references public.circle_messages(id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind       text not null default 'heart' check (kind = 'heart'),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

alter table public.circle_messages  enable row level security;
alter table public.circle_reactions enable row level security;

-- circle_messages: members read every message of their group. A member
-- writes a text or a photo as themselves; a card and a moved note's step
-- come only from the database. The author deletes their own, never a card.
drop policy if exists "circle_messages_select" on public.circle_messages;
create policy "circle_messages_select" on public.circle_messages
  for select using ((select public.circle_role(circle_id)) in ('owner', 'joined'));
drop policy if exists "circle_messages_insert" on public.circle_messages;
create policy "circle_messages_insert" on public.circle_messages
  for insert with check (
    author = auth.uid()
    and kind in ('text', 'photo')
    and step is null
    and (select public.circle_role(circle_id)) in ('owner', 'joined')
  );
drop policy if exists "circle_messages_delete" on public.circle_messages;
create policy "circle_messages_delete" on public.circle_messages
  for delete using (author = auth.uid() and kind <> 'proposal');

-- circle_reactions: a heart is seen by, and given by, the members of the
-- message's group; each takes back only their own.
drop policy if exists "circle_reactions_select" on public.circle_reactions;
create policy "circle_reactions_select" on public.circle_reactions
  for select using (exists (
    select 1 from public.circle_messages m
     where m.id = message_id and (select public.circle_role(m.circle_id)) in ('owner', 'joined')
  ));
drop policy if exists "circle_reactions_insert" on public.circle_reactions;
create policy "circle_reactions_insert" on public.circle_reactions
  for insert with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.circle_messages m
       where m.id = message_id and (select public.circle_role(m.circle_id)) in ('owner', 'joined')
    )
  );
drop policy if exists "circle_reactions_delete" on public.circle_reactions;
create policy "circle_reactions_delete" on public.circle_reactions
  for delete using (user_id = auth.uid());

-- Supabase grants every new table to anon and authenticated. Take it all
-- back, then grant by name: no anon, no update.
revoke all on public.circle_messages, public.circle_reactions from public, anon, authenticated;
grant select, insert, delete on public.circle_messages, public.circle_reactions to authenticated;

-- ---------------------------------------------------------------- triggers

-- A moved note deleted in the chat takes its note with it (same id). As the
-- caller: 086's policy lets only the author delete a note, and only the
-- author can delete the message.
create or replace function public.circle_messages_note_gone()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if old.step is not null and to_regclass('public.circle_notes') is not null then
    delete from public.circle_notes where id = old.id;
  end if;
  return old;
end $$;
revoke all on function public.circle_messages_note_gone() from public, anon, authenticated;

drop trigger if exists circle_messages_note_gone on public.circle_messages;
create trigger circle_messages_note_gone
  after delete on public.circle_messages
  for each row execute function public.circle_messages_note_gone();

-- A proposed place posts its card into the chat, by the person who proposed
-- it and at that time; a removed place takes its card away (unless the same
-- place is still proposed in the group). Definer, since no client may write
-- a card. A card never blocks a proposal: if it cannot be written, the
-- proposal still goes in.
create or replace function public.circle_proposals_card()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    begin
      insert into public.circle_messages (circle_id, author, created_at, kind, place_id)
      values (new.circle_id, new.created_by, new.created_at, 'proposal', new.destination_id)
      on conflict (circle_id, place_id) where kind = 'proposal' do nothing;
    exception when check_violation or foreign_key_violation or not_null_violation then
      null;
    end;
    return new;
  end if;
  delete from public.circle_messages m
   where m.circle_id = old.circle_id and m.kind = 'proposal' and m.place_id = old.destination_id
     and not exists (select 1 from public.circle_proposals p
                      where p.circle_id = old.circle_id and p.destination_id = old.destination_id and p.id <> old.id);
  return old;
end $$;
revoke all on function public.circle_proposals_card() from public, anon, authenticated;

drop trigger if exists circle_proposals_card on public.circle_proposals;
create trigger circle_proposals_card
  after insert or delete on public.circle_proposals
  for each row execute function public.circle_proposals_card();

-- ---------------------------------------------------------------- the album

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('circle-album', 'circle-album', false, 3145728, array['image/jpeg'])
on conflict (id) do update set
  public             = false,
  file_size_limit    = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Is the caller a member of the group whose folder this is? The folder must
-- be a group id; anything else is no. The CASE keeps a bad folder name from
-- reaching the uuid cast.
create or replace function public.circle_album_member(p_folder text)
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  select case
    when p_folder ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then coalesce(public.circle_role(p_folder::uuid) in ('owner', 'joined'), false)
    else false
  end;
$$;
revoke all on function public.circle_album_member(text) from public, anon, authenticated;
grant execute on function public.circle_album_member(text) to authenticated;

drop policy if exists circle_album_read on storage.objects;
create policy circle_album_read on storage.objects
  for select to authenticated
  using (bucket_id = 'circle-album' and public.circle_album_member((storage.foldername(name))[1]));

drop policy if exists circle_album_upload on storage.objects;
create policy circle_album_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'circle-album'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
    and public.circle_album_member((storage.foldername(name))[1])
  );

drop policy if exists circle_album_delete on storage.objects;
create policy circle_album_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'circle-album' and owner_id = (select auth.uid())::text);

-- ---------------------------------------------------------------- restore
-- After a roll back (087_circle_chat_down.sql copies the chat to the private
-- schema `archive`), pasting this file again puts it back and drops the copy.
-- Only rows whose group and author still exist come back, a card only while
-- its place is still proposed, a moved note only while its note is there.
-- The photos never left the bucket. Without the archive (the usual case)
-- this block does nothing.
do $$
begin
  if to_regclass('archive.circle_chat_087_messages') is not null then
    insert into public.circle_messages (id, circle_id, author, created_at, kind, body, photo_path, place_id, step)
    select a.id, a.circle_id, a.author, a.created_at, a.kind, a.body, a.photo_path, a.place_id, a.step
      from archive.circle_chat_087_messages a
     where exists (select 1 from public.circles k where k.id = a.circle_id)
       and exists (select 1 from auth.users u where u.id = a.author)
       and (a.kind <> 'proposal' or exists (select 1 from public.circle_proposals p
                                             where p.circle_id = a.circle_id and p.destination_id = a.place_id))
       -- A moved note deleted while 087 was rolled back (the app then
       -- deletes the note itself) stays deleted.
       and (a.step is null or exists (select 1 from public.circle_notes n where n.id = a.id))
    on conflict do nothing;
    drop table archive.circle_chat_087_messages;
  end if;
  if to_regclass('archive.circle_chat_087_reactions') is not null then
    insert into public.circle_reactions (message_id, user_id, kind, created_at)
    select a.message_id, a.user_id, a.kind, a.created_at
      from archive.circle_chat_087_reactions a
     where exists (select 1 from public.circle_messages m where m.id = a.message_id)
       and exists (select 1 from auth.users u where u.id = a.user_id)
    on conflict (message_id, user_id) do nothing;
    drop table archive.circle_chat_087_reactions;
  end if;
end $$;

-- ---------------------------------------------------------------- the move
-- Every note into the chat, with its own id, so a second paste (or a note
-- written while 087 was rolled back) adds only what is not there yet.
insert into public.circle_messages (id, circle_id, author, created_at, kind, body, step)
select n.id, n.circle_id, n.author, n.created_at, 'text', n.body, n.step
  from public.circle_notes n
on conflict (id) do nothing;

-- Every place proposed so far gets its card, at the time it was proposed.
insert into public.circle_messages (circle_id, author, created_at, kind, place_id)
select distinct on (p.circle_id, p.destination_id) p.circle_id, p.created_by, p.created_at, 'proposal', p.destination_id
  from public.circle_proposals p
 order by p.circle_id, p.destination_id, p.created_at
on conflict (circle_id, place_id) where kind = 'proposal' do nothing;

-- ---------------------------------------------------------------- self-check
do $$
declare
  t text;
  f text;
begin
  foreach t in array array['circle_messages', 'circle_reactions'] loop
    if not exists (select 1 from pg_tables where schemaname = 'public' and tablename = t and rowsecurity) then
      raise exception 'RLS is off on %', t;
    end if;
    if has_table_privilege('anon', 'public.' || t, 'select') or has_table_privilege('anon', 'public.' || t, 'insert')
       or has_table_privilege('authenticated', 'public.' || t, 'update') then
      raise exception 'a grant on % is wrong', t;
    end if;
  end loop;
  foreach f in array array['circle_messages_note_gone()', 'circle_proposals_card()'] loop
    if has_function_privilege('authenticated', 'public.' || f, 'execute') then
      raise exception 'trigger function % must not be callable', f;
    end if;
  end loop;
  if has_function_privilege('anon', 'public.circle_album_member(text)', 'execute') then
    raise exception 'anon may not ask circle_album_member';
  end if;
  if not exists (select 1 from storage.buckets where id = 'circle-album' and not public) then
    raise exception 'the circle-album bucket is missing or public';
  end if;
  if (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects'
        and policyname in ('circle_album_read', 'circle_album_upload', 'circle_album_delete')) <> 3 then
    raise exception 'a circle-album storage policy is missing';
  end if;
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('circle_messages_note_gone', 'circle_proposals_card', 'circle_album_member')
       and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) s where s like 'search_path=%')
  ) then
    raise exception 'a 087 function does not pin its search_path';
  end if;
  raise notice 'circle chat self-check passed';
end $$;

commit;
