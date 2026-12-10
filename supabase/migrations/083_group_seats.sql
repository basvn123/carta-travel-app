-- 083: named seats for people not on Viantra yet (K1, owner 2026-12-09/10).
--
-- The owner asked for it "a bit like Tricount": a group can hold a person
-- who has no account yet, by name, so the group goes on to its next steps.
-- When that person opens the group's link (082) and signs in, they pick
-- which name is theirs and take the seat over.
--
--   circle_seats, group_trip_seats
--       One row per name. Readable by the owner and joined members of the
--       group; added by them (the app makes the id, no read-back, as in the
--       42501 fix of 2026-12-09); removed by the owner or whoever added it,
--       while nobody has claimed it. No update grant: a seat is claimed only
--       through claim_seat().
--   link_seats(kind, id, k)
--       SECURITY DEFINER, signed in. With the right token: the group's name,
--       the owner's name and the open seats, as json. A wrong id or token
--       answers null (one answer for both).
--   claim_seat(kind, id, k, seat)
--       SECURITY DEFINER, signed in. Joins the caller through the 082
--       function, then marks the seat as theirs. Returns 'claimed', 'taken'
--       (someone else was first; the caller is still in) or 'invalid'.
--
-- Depends on 055, 078 and 082. Runs in one transaction; safe to run twice.
-- Down: 083_group_seats_down.sql.

begin;

create table if not exists public.circle_seats (
  id         uuid primary key default gen_random_uuid(),
  circle_id  uuid not null references public.circles(id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 40),
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  claimed_by uuid references auth.users(id) on delete set null,
  claimed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists circle_seats_circle_idx on public.circle_seats(circle_id);

create table if not exists public.group_trip_seats (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.group_trips(id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 40),
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  claimed_by uuid references auth.users(id) on delete set null,
  claimed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists group_trip_seats_group_idx on public.group_trip_seats(group_id);

alter table public.circle_seats enable row level security;
alter table public.group_trip_seats enable row level security;

drop policy if exists circle_seats_read on public.circle_seats;
create policy circle_seats_read on public.circle_seats for select to authenticated
  using (public.circle_role(circle_id) in ('owner', 'joined'));
drop policy if exists circle_seats_add on public.circle_seats;
create policy circle_seats_add on public.circle_seats for insert to authenticated
  with check (created_by = auth.uid() and claimed_by is null and public.circle_role(circle_id) in ('owner', 'joined'));
drop policy if exists circle_seats_remove on public.circle_seats;
create policy circle_seats_remove on public.circle_seats for delete to authenticated
  using (claimed_by is null and (created_by = auth.uid() or public.circle_role(circle_id) = 'owner'));

drop policy if exists group_trip_seats_read on public.group_trip_seats;
create policy group_trip_seats_read on public.group_trip_seats for select to authenticated
  using (public.group_role(group_id) in ('owner', 'joined'));
drop policy if exists group_trip_seats_add on public.group_trip_seats;
create policy group_trip_seats_add on public.group_trip_seats for insert to authenticated
  with check (created_by = auth.uid() and claimed_by is null and public.group_role(group_id) in ('owner', 'joined'));
drop policy if exists group_trip_seats_remove on public.group_trip_seats;
create policy group_trip_seats_remove on public.group_trip_seats for delete to authenticated
  using (claimed_by is null and (created_by = auth.uid() or public.group_role(group_id) = 'owner'));

-- Supabase grants every new table to anon and authenticated by default.
revoke all on public.circle_seats, public.group_trip_seats from public, anon, authenticated;
grant select, insert, delete on public.circle_seats, public.group_trip_seats to authenticated;

create or replace function public.link_seats(kind text, gid uuid, k uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  title text;
  owner uuid;
  seats jsonb;
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '28000';
  end if;
  if kind = 'circle' then
    select c.name, c.owner_id into title, owner from public.circles c where c.id = gid and c.invite_token = k;
    if owner is null then return null; end if;
    select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by s.created_at), '[]'::jsonb)
      into seats from public.circle_seats s where s.circle_id = gid and s.claimed_by is null;
  elsif kind = 'gtrip' then
    select g.title, g.owner_id into title, owner from public.group_trips g where g.id = gid and g.invite_token = k;
    if owner is null then return null; end if;
    select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by s.created_at), '[]'::jsonb)
      into seats from public.group_trip_seats s where s.group_id = gid and s.claimed_by is null;
  else
    return null;
  end if;
  return jsonb_build_object(
    'title', title,
    'owner', (select coalesce(nullif(btrim(p.display_name), ''), p.handle) from public.profiles p where p.user_id = owner),
    'seats', seats);
end;
$$;
revoke all on function public.link_seats(text, uuid, uuid) from public, anon;
grant execute on function public.link_seats(text, uuid, uuid) to authenticated;

create or replace function public.claim_seat(kind text, gid uuid, k uuid, seat uuid)
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  joined text;
  n int;
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '28000';
  end if;
  if kind = 'circle' then
    joined := public.join_circle_by_link(gid, k);
    if joined <> 'joined' then return 'invalid'; end if;
    update public.circle_seats set claimed_by = auth.uid(), claimed_at = now()
     where id = seat and circle_id = gid and claimed_by is null;
  elsif kind = 'gtrip' then
    joined := public.join_group_by_link(gid, k);
    if joined <> 'joined' then return 'invalid'; end if;
    update public.group_trip_seats set claimed_by = auth.uid(), claimed_at = now()
     where id = seat and group_id = gid and claimed_by is null;
  else
    return 'invalid';
  end if;
  get diagnostics n = row_count;
  return case when n = 1 then 'claimed' else 'taken' end;
end;
$$;
revoke all on function public.claim_seat(text, uuid, uuid, uuid) from public, anon;
grant execute on function public.claim_seat(text, uuid, uuid, uuid) to authenticated;

do $$
begin
  if has_function_privilege('anon', 'public.link_seats(text, uuid, uuid)', 'execute')
     or has_function_privilege('anon', 'public.claim_seat(text, uuid, uuid, uuid)', 'execute') then
    raise exception 'anon must not read or claim seats';
  end if;
  if has_table_privilege('authenticated', 'public.circle_seats', 'update')
     or has_table_privilege('authenticated', 'public.group_trip_seats', 'update') then
    raise exception 'a seat is claimed only through claim_seat';
  end if;
  raise notice 'group seats self-check passed';
end;
$$;

commit;
