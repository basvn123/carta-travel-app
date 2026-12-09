-- 082: join a kring or a group trip through its link (K1, owner 2026-12-09).
--
-- The owner asked that a new group can take in people who are not on
-- Viantra yet: they get a link, sign up, and are in. Until now only an
-- accepted friend of the owner could be invited (078, 055 insert policies).
--
--   circles.invite_token, group_trips.invite_token
--       A random uuid per kring and group trip. Readable by whoever can read
--       the row already (owner, joined and invited members), so any of them
--       can pass the link on. Never readable signed out (anon has no grant).
--   join_circle_by_link(c, k), join_group_by_link(g, k)
--       SECURITY DEFINER. Signed in, and k must match the row's token. Adds
--       the caller as a JOINED member (opening the link and signing in is the
--       yes), invited_by the owner. Already a member: an invitation becomes
--       joined, a joined row stays as it is. Returns 'joined', or 'invalid'
--       for a wrong id or token (one answer for both, so a guess learns
--       nothing). The insert policies of 078 and 055 are unchanged: the
--       friends-only rule still holds for invitations the owner makes.
--
-- Not a friendship: joining a kring by link does not make you friends; the
-- faces come from circle_people() / group_trip_people(), which already show
-- co-members to each other.
--
-- Depends on 055 and 078 only (not on 079 to 081). Runs in one transaction
-- in the SQL editor; safe to run twice. Down: 082_group_links_down.sql.

begin;

alter table public.circles     add column if not exists invite_token uuid not null default gen_random_uuid();
alter table public.group_trips add column if not exists invite_token uuid not null default gen_random_uuid();

create or replace function public.join_circle_by_link(c uuid, k uuid)
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  o uuid;
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '28000';
  end if;
  select owner_id into o from public.circles where id = c and invite_token = k;
  if o is null then
    return 'invalid';
  end if;
  if o = auth.uid() then
    return 'joined';
  end if;
  insert into public.circle_members (circle_id, user_id, status, invited_by, responded_at)
  values (c, auth.uid(), 'joined', o, now())
  on conflict (circle_id, user_id) do update
    set status = 'joined', responded_at = now()
    where public.circle_members.status <> 'joined';
  return 'joined';
end;
$$;
revoke all on function public.join_circle_by_link(uuid, uuid) from public, anon;
grant execute on function public.join_circle_by_link(uuid, uuid) to authenticated;

create or replace function public.join_group_by_link(g uuid, k uuid)
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  o uuid;
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '28000';
  end if;
  select owner_id into o from public.group_trips where id = g and invite_token = k;
  if o is null then
    return 'invalid';
  end if;
  if o = auth.uid() then
    return 'joined';
  end if;
  insert into public.group_trip_members (group_id, user_id, status, invited_by, responded_at)
  values (g, auth.uid(), 'joined', o, now())
  on conflict (group_id, user_id) do update
    set status = 'joined', responded_at = now()
    where public.group_trip_members.status <> 'joined';
  return 'joined';
end;
$$;
revoke all on function public.join_group_by_link(uuid, uuid) from public, anon;
grant execute on function public.join_group_by_link(uuid, uuid) to authenticated;

do $$
begin
  if has_function_privilege('anon', 'public.join_circle_by_link(uuid, uuid)', 'execute')
     or has_function_privilege('anon', 'public.join_group_by_link(uuid, uuid)', 'execute') then
    raise exception 'anon must not join by link';
  end if;
  if exists (select 1 from public.circles where invite_token is null)
     or exists (select 1 from public.group_trips where invite_token is null) then
    raise exception 'a row has no invite token';
  end if;
  raise notice 'group links self-check passed';
end;
$$;

commit;
