-- 090, fix run ai4 (t6; ROADMAP F8): a reported answer comes back as a draft
-- test case, and its text lives 30 days instead of 180.
-- Down migration: 090_ai_reports_keep_down.sql. Needs 074. Written 2026-12-24,
-- NOT applied by the session that wrote it (docs/owner/ai.md AI-17).
--
-- 1. The question, the answer and the note are emptied after 30 days
--    (text_gone_at says when). What stays until day 180 is the reason, the
--    language, the feature and the place ids: enough to count.
-- 2. place_ids: which places the answer showed, as catalogue ids, so a wrong
--    fact is found without reading the text.
-- 3. keep: the traveller ticked that the question may become a test question.
--    Off unless ticked. ai_reports_export hands out ticked ones only.
-- 4. Also at most 20 reports a day from one network source.
--
-- The app of before this migration goes on working: the two new arguments have
-- defaults. The new app sends them only with the flag ask-report-keep on, which
-- waits for this migration.
-- ONE FUNCTION, NOT TWO: PostgREST picks a function by its argument names, and
-- an old call would fit both versions, so the old one is dropped here.

alter table public.ai_reports
  add column if not exists place_ids    text[],
  add column if not exists keep         boolean not null default false,
  add column if not exists text_gone_at timestamptz;
alter table public.ai_reports drop constraint if exists ai_reports_place_ids_check;
alter table public.ai_reports add constraint ai_reports_place_ids_check
  check (place_ids is null or cardinality(place_ids) between 1 and 7);

-- Retention: the text 30 days, the rest 180. Runs on each report and daily (074's cron job).
create or replace function public.ai_reports_prune()
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  n int;
begin
  update public.ai_reports
     set question = '', answer = 'removed', note = null, text_gone_at = now()
   where created_at < now() - interval '30 days' and text_gone_at is null;
  delete from public.ai_reports where created_at < now() - interval '180 days';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.ai_reports_prune() from public, anon, authenticated;
grant execute on function public.ai_reports_prune() to service_role;


drop function if exists public.ai_report(text, text, text, text, text, text, text);
create or replace function public.ai_report(
  p_feature  text,
  p_reason   text,
  p_question text,
  p_answer   text,
  p_lang     text,
  p_model    text default null,
  p_note     text default null,
  p_places   text[] default null,
  p_keep     boolean default false
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_feature text := lower(trim(coalesce(p_feature, '')));
  v_reason  text := lower(trim(coalesce(p_reason, '')));
  v_lang    text := lower(trim(coalesce(p_lang, '')));
  v_answer  text := left(trim(coalesce(p_answer, '')), 2000);
  v_question text := left(trim(coalesce(p_question, '')), 300);
  v_model   text := nullif(left(trim(coalesce(p_model, '')), 60), '');
  v_note    text := nullif(left(trim(coalesce(p_note, '')), 500), '');
  v_places  text[];
  v_headers jsonb;
  v_raw     text;
  v_addr    inet;
  v_key     text;
  v_salt    text;
  v_hash    text;
  n         int;
begin
  if v_feature not in ('ask', 'plan')
     or v_reason not in ('wrong_fact', 'wrong_place', 'unsafe', 'other')
     or v_lang not in ('en', 'nl', 'de', 'fr', 'es', 'it')
     or v_answer = '' then
    return jsonb_build_object('error', 'bad_input');
  end if;
  -- Catalogue ids only ('BRU', 'gem:ghent'): anything else is dropped, so no free text gets in here.
  select array_agg(x) into v_places from (
    select x from unnest(coalesce(p_places, '{}')) x where x ~ '^([A-Z]{3}|gem:[a-z0-9-]{1,60})$' limit 7) s;

  begin
    v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    v_headers := null;
  end;
  v_raw := nullif(trim(v_headers ->> 'cf-connecting-ip'), '');
  if v_raw is null then
    v_raw := nullif(trim(split_part(coalesce(v_headers ->> 'x-forwarded-for', ''), ',', 1)), '');
  end if;
  if v_raw is not null then
    begin
      v_addr := v_raw::inet;
      if family(v_addr) = 6 then
        v_key := 'ip:' || host(network(set_masklen(v_addr, 64))) || '/64';
      else
        v_key := 'ip:' || host(v_addr);
      end if;
    exception when others then
      v_key := 'raw:' || left(v_raw, 100);
    end;
  else
    v_key := 'unknown';
  end if;
  select s.salt into v_salt from public.ai_report_salt s where s.id = 1;
  v_hash := encode(sha256(convert_to(coalesce(v_salt, '') || '|' || v_key, 'UTF8')), 'hex');

  perform pg_advisory_xact_lock(hashtextextended('ai_reports:' || v_hash, 0));
  select count(*) into n from public.ai_reports r
   where r.source_hash = v_hash and r.created_at > now() - interval '1 hour';
  if n >= 5 then
    return jsonb_build_object('error', 'too_many');
  end if;
  select count(*) into n from public.ai_reports r
   where r.source_hash = v_hash and r.created_at > now() - interval '1 day';
  if n >= 20 then
    return jsonb_build_object('error', 'too_many');
  end if;
  select count(*) into n from public.ai_reports r
   where r.created_at > now() - interval '1 hour';
  if n >= 300 then
    return jsonb_build_object('error', 'too_many');
  end if;

  insert into public.ai_reports (feature, reason, question, answer, lang, model, note, source_hash, place_ids, keep)
  values (v_feature, v_reason, v_question, v_answer, v_lang, v_model, v_note, v_hash, v_places, coalesce(p_keep, false));
  perform public.ai_reports_prune();
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.ai_report(text, text, text, text, text, text, text, text[], boolean) from public;
grant execute on function public.ai_report(text, text, text, text, text, text, text, text[], boolean) to anon, authenticated, service_role;

-- The weekly export (continent-app/scripts/eval/golden/export-reports.mjs), for
-- the server key only: ticked questions that still have their text.
-- The tick speaks of the question, so the answer and the note stay behind.
create or replace function public.ai_reports_export(p_limit int default 200)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'day', r.created_at::date, 'feature', r.feature, 'reason', r.reason,
    'question', r.question, 'lang', r.lang, 'places', r.place_ids) order by r.id), '[]'::jsonb)
  from (select * from public.ai_reports
         where keep and status = 'new' and text_gone_at is null and question <> ''
         order by id limit least(greatest(coalesce(p_limit, 200), 1), 500)) r;
$$;
revoke all on function public.ai_reports_export(int) from public, anon, authenticated;
grant execute on function public.ai_reports_export(int) to service_role;

-- Says which rows the export has written away, so none comes twice.
create or replace function public.ai_reports_mark(p_ids bigint[], p_status text)
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare n int;
begin
  if p_status not in ('added', 'dismissed') or cardinality(coalesce(p_ids, '{}')) > 500 then return 0; end if;
  update public.ai_reports set status = p_status where id = any(p_ids) and status = 'new';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.ai_reports_mark(bigint[], text) from public, anon, authenticated;
grant execute on function public.ai_reports_mark(bigint[], text) to service_role;

notify pgrst, 'reload schema';
