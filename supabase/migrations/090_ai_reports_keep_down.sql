-- 090 down: back to 074.
-- One-way, said plainly: text that was already emptied after 30 days does not
-- come back, and the ticks and place ids are lost. Set the flag
-- ask-report-keep to old first, or the button will say it could not send.
drop function if exists public.ai_reports_mark(bigint[], text);
drop function if exists public.ai_reports_export(int);
drop function if exists public.ai_report(text, text, text, text, text, text, text, text[], boolean);
alter table public.ai_reports drop constraint if exists ai_reports_place_ids_check;
alter table public.ai_reports drop column if exists place_ids, drop column if exists keep, drop column if exists text_gone_at;

-- As in 074.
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
  delete from public.ai_reports where created_at < now() - interval '180 days';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.ai_reports_prune() from public, anon, authenticated;
grant execute on function public.ai_reports_prune() to service_role;


create or replace function public.ai_report(
  p_feature  text,
  p_reason   text,
  p_question text,
  p_answer   text,
  p_lang     text,
  p_model    text default null,
  p_note     text default null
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
   where r.created_at > now() - interval '1 hour';
  if n >= 300 then
    return jsonb_build_object('error', 'too_many');
  end if;

  insert into public.ai_reports (feature, reason, question, answer, lang, model, note, source_hash)
  values (v_feature, v_reason, v_question, v_answer, v_lang, v_model, v_note, v_hash);
  perform public.ai_reports_prune();
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.ai_report(text, text, text, text, text, text, text) from public;
grant execute on function public.ai_report(text, text, text, text, text, text, text) to anon, authenticated, service_role;

notify pgrst, 'reload schema';
