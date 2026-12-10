-- Down for 082: the link functions and the tokens go. Members who joined by
-- a link stay members (their rows are ordinary member rows).
begin;
drop function if exists public.join_circle_by_link(uuid, uuid);
drop function if exists public.join_group_by_link(uuid, uuid);
alter table public.circles     drop column if exists invite_token;
alter table public.group_trips drop column if exists invite_token;
commit;
