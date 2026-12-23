-- Down for 083. One-way for this data: every named seat is deleted, claimed
-- or not. Everyone who claimed a seat stays a member (082 joined them).
begin;
drop function if exists public.claim_seat(text, uuid, uuid, uuid);
drop function if exists public.link_seats(text, uuid, uuid);
drop table if exists public.circle_seats;
drop table if exists public.group_trip_seats;
commit;
