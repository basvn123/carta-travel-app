-- 091 down: the quality counts and their three functions go.
-- One-way, said plainly: the counts themselves are lost. Nothing else reads
-- them, and the app and the Edge Functions go on without the function.
drop function if exists public.admin_ai_quality_weekly(int);
drop function if exists public.ai_quality_step(text, text[]);
drop function if exists public.ai_quality_add(text, text, text[]);
drop table if exists public.ai_quality_daily_total;
drop table if exists public.ai_quality_counts;
