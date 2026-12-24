-- 091, fix run ai4 (a7; ROADMAP E4): how good the AI answers are, as
-- plain counts. Down migration: 091_ai_quality_counts_down.sql.
-- Written 2026-12-24, NOT applied by the session that wrote it
-- (docs/owner/ai.md AI-15). The app and the Edge Functions work without it: a
-- missing function is ignored.
--
-- What a row is: on this day, for this feature and this version of its prompt,
-- this thing happened n times. No person, account, address, place, question or
-- answer, and no time of day, so there is nothing to consent to and nothing
-- to delete for one person. Kept 400 days, like funnel_counts.
--
-- The calls themselves (cost, latency, failures) stay in ai_model_events (071).
-- This table holds what only the checker knows: was the answer kept.

create table if not exists public.ai_quality_counts (
  day            date not null default current_date,
  feature        text not null check (feature in ('ask', 'plan-day', 'suggest-city', 'parse-booking')),
  prompt_version text not null check (prompt_version ~ '^[0-9]{1,4}$'),
  metric         text not null check (metric in (
    -- how an answer ended
    'ok', 'partial', 'withdrawn', 'bad_output', 'nothing', 'cap', 'off', 'error',
    -- Ask: a question it does not answer, and one it does
    'turn', 'declined',
    -- the rules of a day plan, or a field of a booking: nothing taken out, something taken out
    'rules_clean', 'rules_dropped',
    -- Ask: why a sentence was left out
    'why_figure', 'why_place', 'why_compare', 'why_estmark', 'why_month', 'why_cite', 'why_order', 'why_other',
    -- Ask: how long until the first words, a fresh answer only
    'first_1500', 'first_4000', 'first_8000', 'first_slow',
    -- Ask: a question read a second time (flag ask-read): as the rules read it, otherwise, not at all
    'read_same', 'read_other', 'read_none'
  )),
  n              bigint not null default 0 check (n >= 0),
  primary key (day, feature, prompt_version, metric)
);

comment on table public.ai_quality_counts is
  'Counts per day, AI feature and prompt version. No person, question or answer.';

-- No policy: nobody reads or writes the table directly.
alter table public.ai_quality_counts enable row level security;
revoke all on public.ai_quality_counts from public, anon, authenticated;

-- One day's calls, so a script cannot write without end.
create table if not exists public.ai_quality_daily_total (
  day date primary key,
  n   bigint not null default 0
);
alter table public.ai_quality_daily_total enable row level security;
revoke all on public.ai_quality_daily_total from public, anon, authenticated;

-- For the Edge Functions only (service_role).
create or replace function public.ai_quality_add(p_feature text, p_version text, p_metrics text[])
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_n bigint;
begin
  if p_metrics is null or cardinality(p_metrics) not between 1 and 8 then return; end if;
  insert into public.ai_quality_daily_total as d (day, n) values (current_date, 1)
    on conflict (day) do update set n = d.n + 1 where d.n < 100000
    returning n into v_n;
  if v_n is null then return; end if;
  -- A script could make up versions: at most 5 a day per feature.
  if (select count(distinct prompt_version) from public.ai_quality_counts
       where day = current_date and feature = p_feature and prompt_version <> p_version) >= 5 then return; end if;
  -- A metric outside the list breaks the check, and the whole call is dropped below.
  insert into public.ai_quality_counts as c (day, feature, prompt_version, metric, n)
    select current_date, p_feature, p_version, m, 1 from (select distinct unnest(p_metrics) as m) x
    on conflict (day, feature, prompt_version, metric) do update set n = c.n + 1;
  delete from public.ai_quality_counts where day < current_date - 400;
  delete from public.ai_quality_daily_total where day < current_date - 400;
exception when others then
  -- A counter never costs a traveller anything.
  return;
end;
$$;
revoke all on function public.ai_quality_add(text, text, text[]) from public, anon, authenticated;
grant execute on function public.ai_quality_add(text, text, text[]) to service_role;

-- For the app: Ask is checked in the browser, so only the browser knows how an
-- answer ended. It can count Ask and nothing else.
create or replace function public.ai_quality_step(p_version text, p_metrics text[])
returns void
language sql
volatile
security definer
set search_path = ''
as $$ select public.ai_quality_add('ask', p_version, p_metrics) $$;
revoke all on function public.ai_quality_step(text, text[]) from public;
grant execute on function public.ai_quality_step(text, text[]) to anon, authenticated, service_role;

-- The owner's reader: rows per week (Monday start), newest first. The shares
-- and their intervals are worked out by continent-app/scripts/eval/ai-quality.mjs.
create or replace function public.admin_ai_quality_weekly(p_weeks int default 10)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_err   text := public.admin_guard('read');
  v_first date;
begin
  if v_err is not null then return jsonb_build_object('error', v_err); end if;
  v_first := date_trunc('week', current_date)::date - (least(greatest(coalesce(p_weeks, 10), 1), 56) - 1) * 7;
  return jsonb_build_object('since', v_first, 'rows', coalesce((
    select jsonb_agg(jsonb_build_object('week', s.week, 'feature', s.feature, 'version', s.prompt_version, 'metric', s.metric, 'n', s.n)
                     order by s.week desc, s.feature, s.prompt_version, s.metric)
      from (select date_trunc('week', day)::date as week, feature, prompt_version, metric, sum(n) as n
              from public.ai_quality_counts where day >= v_first group by 1, 2, 3, 4) s), '[]'::jsonb));
end;
$$;
revoke all on function public.admin_ai_quality_weekly(int) from public, anon;
grant execute on function public.admin_ai_quality_weekly(int) to authenticated, service_role;
