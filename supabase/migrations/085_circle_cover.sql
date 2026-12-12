-- 085_circle_cover.sql
--
-- *** WRITTEN, NOT APPLIED. THE OWNER APPLIES IT (docs/owner/supabase-migrations.md). ***
-- K1, Friends round 3 (owner, 2026-12-12, note 58: "Zorg ervoor eigenlijk dat
-- mensen zelf de achtergrondfoto kunnen kiezen van de groep"). A kring gets the
-- photo its members choose for the top of its page:
--
--   circles.cover_place   a catalogue place id (a place the kring proposed),
--                         drawn with that place's licensed photo
--   circles.cover_photo   or a photo of their own: a small JPEG as a data URL
--                         (downscaled in the browser to 1000 px, like a trip
--                         memory's photos, auth/readPhoto.js), at most 400 000
--                         characters
--   circles.cover_by      who chose it last (the database fills it)
--
-- At most one of the two is set: a place clears the photo and the other way
-- round. Neither set means the app draws the first proposed place's photo.
--
-- Who writes: every JOINED member (and the owner), not only the owner, since
-- the owner asked that the members choose. Not through a column grant: 078's
-- "circles_update" policy is the owner's alone, so a member writes through
-- circle_set_cover(), SECURITY DEFINER, which asks 078's circle_role() first.
-- Members read the columns through 078's "circles_select", as the name.
--
-- An own photo is seen only by the kring's members (the row's select policy);
-- it is never published, so it does not go through the moderated upload path
-- (061, user-uploads). It is the chooser's own photo, as a trip memory is.
--
-- IT IS ADDITIVE. Three nullable columns on circles, one check, one function.
-- No policy, grant or function of 078, 080 or 081 changes.
--
-- THE APP WITHOUT THIS FILE. Once a session the app selects circles.cover_place
-- with limit 1; 42703 (no such column) means 085 is not there, and the page
-- draws the first place's photo with no "Foto" button. Nothing is faked; under
-- ?friendsmock=cover a fixture in memory stands in (circle/hubData.js).
--
-- Pasting twice is safe. Down: 085_circle_cover_down.sql.

begin;

do $$
begin
  if to_regclass('public.circles') is null or to_regprocedure('public.circle_role(uuid)') is null then
    raise exception 'Paste 078_circles.sql before 085_circle_cover.sql';
  end if;
end $$;

alter table public.circles
  add column if not exists cover_place text,
  add column if not exists cover_photo text,
  add column if not exists cover_by    uuid references auth.users(id) on delete set null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'circles_cover_check') then
    alter table public.circles add constraint circles_cover_check check (
      (cover_place is null or (char_length(cover_place) between 1 and 64 and cover_place ~ '^[A-Za-z0-9:_.-]+$'))
      and (cover_photo is null or (char_length(cover_photo) <= 400000 and cover_photo like 'data:image/jpeg;base64,%'))
      and not (cover_place is not null and cover_photo is not null)
    );
  end if;
end $$;

-- A joined member or the owner sets the cover: a place, a photo, or neither
-- (both null goes back to the first place's photo). Answers jsonb { ok } or
-- { error }.
create or replace function public.circle_set_cover(c uuid, p_place text, p_photo text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  role text := public.circle_role(c);
  place text := nullif(btrim(coalesce(p_place, '')), '');
  photo text := nullif(coalesce(p_photo, ''), '');
begin
  if auth.uid() is null or role is null or role not in ('owner', 'joined') then
    return jsonb_build_object('error', 'not_member');
  end if;
  if place is not null and photo is not null then
    return jsonb_build_object('error', 'one_only');
  end if;
  update public.circles
     set cover_place = place, cover_photo = photo, cover_by = auth.uid(), updated_at = now()
   where id = c;
  return jsonb_build_object('ok', true);
exception when check_violation then
  return jsonb_build_object('error', 'bad_cover');
end $$;
revoke all on function public.circle_set_cover(uuid, text, text) from public, anon;
grant execute on function public.circle_set_cover(uuid, text, text) to authenticated;

-- Self-check: the columns are there and no client role may update them directly.
do $$
begin
  if has_column_privilege('authenticated', 'public.circles', 'cover_place', 'UPDATE')
     or has_column_privilege('authenticated', 'public.circles', 'cover_photo', 'UPDATE') then
    raise exception 'circle cover columns must not be granted for update';
  end if;
  raise notice 'circle cover self-check passed';
end $$;

commit;
