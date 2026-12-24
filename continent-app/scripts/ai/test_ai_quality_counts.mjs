/**
 * Real-SQL test of migration 091 (a7, ROADMAP A15): the AI quality counts, who
 * may write and read them, what is refused, and the down file.
 *
 *   PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres [PGPASSWORD=...] \
 *     node continent-app/scripts/ai/test_ai_quality_counts.mjs
 *
 * Same shape as test_ai_capacity.mjs: a throwaway database with Supabase's
 * role stubs. With no server reachable it SKIPS LOUDLY and exits 0.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = process.env.CARTA_REPO_ROOT || resolve(here, '../../..');
const migrations = resolve(repoRoot, 'supabase/migrations');

let failures = 0;
let checks = 0;
const check = (name, cond, detail = '') => {
  checks += 1;
  if (cond) console.log(`  ok  ${name}`);
  else { failures += 1; console.error(`FAIL  ${name}${detail ? `: ${detail}` : ''}`); }
};

const PSQL = [process.env.PSQL || '', 'psql', 'C:/Program Files/PostgreSQL/18/bin/psql.exe',
  'C:/Program Files/PostgreSQL/17/bin/psql.exe'].filter(Boolean)
  .find((c) => { if (c !== 'psql' && !existsSync(c)) return false; try { execFileSync(c, ['--version'], { stdio: 'pipe' }); return true; } catch { return false; } });
const PG = { host: process.env.PGHOST || '127.0.0.1', port: process.env.PGPORT || '5432', user: process.env.PGUSER || 'postgres' };
const DB = process.env.CARTA_TEST_DB || 'carta_ai_quality_test';

function psql(db, args) {
  try {
    return execFileSync(PSQL, ['-h', PG.host, '-p', PG.port, '-U', PG.user, '-d', db, '-w', '-v', 'ON_ERROR_STOP=1', ...args],
      { stdio: 'pipe', encoding: 'utf8', env: { ...process.env, PGCLIENTENCODING: 'UTF8' } });
  } catch (err) { throw new Error(String(err.stderr || err.message).trim()); }
}
const scalar = (sql) => psql(DB, ['-At', '-c', sql]).trim();

const STUBS = `
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable
as $fn$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $fn$;
do $do$ begin
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
end $do$;
create table if not exists public.site_config (key text primary key, value jsonb not null, updated_at timestamptz not null default now(), updated_by uuid);
create or replace function public.admin_guard(p_kind text default 'read') returns text language sql stable
as $fn$ select case when current_setting('carta.guard', true) = 'ok' then null else 'forbidden' end $fn$;
`;

const file = (name) => psql(DB, ['-q', '-f', resolve(migrations, name)]);
const as = (role, sql) => scalar(`set role ${role}; ${sql}`).replace(/^SET\s*/, '');
const count = (where) => Number(scalar(`select coalesce(sum(n), 0) from public.ai_quality_counts where ${where}`));
const refused = (role, sql) => { try { as(role, sql); return false; } catch (e) { return /permission denied/.test(e.message); } };

if (!PSQL) { console.log('SKIPPED: no psql found, nothing was tested'); process.exit(0); }
try { psql('postgres', ['-At', '-c', 'select 1']); } catch (e) { console.log(`SKIPPED: no Postgres at ${PG.host}:${PG.port}, nothing was tested (${e.message.split('\n')[0]})`); process.exit(0); }

psql('postgres', ['-q', '-c', `drop database if exists ${DB}`]);
psql('postgres', ['-q', '-c', `create database ${DB}`]);
try {
  psql(DB, ['-q', '-c', STUBS]);
  file('091_ai_quality_counts.sql');
  file('091_ai_quality_counts.sql');
  check('pasting it twice is fine', true);

  as('anon', "select public.ai_quality_step('3', array['ok','first_1500'])");
  as('authenticated', "select public.ai_quality_step('3', array['ok','ok','why_place'])");
  check('the app counts Ask, a word once per call', count("feature = 'ask' and metric = 'ok'") === 2 && count("metric = 'why_place'") === 1);
  check('the app cannot count for a function', refused('anon', "select public.ai_quality_add('plan-day', '2', array['ok'])")
    && refused('authenticated', "select public.ai_quality_add('plan-day', '2', array['ok'])"));
  as('service_role', "select public.ai_quality_add('plan-day', '2', array['ok','rules_clean'])");
  check('a function counts itself', count("feature = 'plan-day'") === 2);

  const before = count('true');
  for (const args of ["'3', array['Rue de la Paix 12']", "'where is it warm', array['ok']", "'3', array[]::text[]", "'3', null", 'null, array[\'ok\']',
    "'3', array['ok','ok','ok','ok','ok','ok','ok','ok','ok']"]) as('anon', `select public.ai_quality_step(${args})`);
  as('service_role', "select public.ai_quality_add('something', '1', array['ok'])");
  check('free text, a made-up version or feature, and a list too long are dropped without an error', count('true') === before);
  for (let v = 10; v < 30; v++) as('anon', `select public.ai_quality_step('${v}', array['ok'])`);
  check('made-up versions stop at five a day beside the real one', Number(scalar("select count(distinct prompt_version) from public.ai_quality_counts where feature = 'ask'")) <= 6);
  const three = count("feature = 'ask' and prompt_version = '3' and metric = 'ok'");
  scalar("update public.ai_quality_daily_total set n = 100000");
  as('anon', "select public.ai_quality_step('3', array['ok'])");
  check('the day has a ceiling', count("feature = 'ask' and prompt_version = '3' and metric = 'ok'") === three);

  check('nobody reads or writes the table directly', ['select * from public.ai_quality_counts', "insert into public.ai_quality_counts (feature, prompt_version, metric) values ('ask', '3', 'ok')"]
    .every((q) => refused('anon', q) && refused('authenticated', q)));
  check('the reader refuses a guest', refused('anon', 'select public.admin_ai_quality_weekly(4)'));
  check('the reader refuses who is no admin', JSON.parse(as('authenticated', 'select public.admin_ai_quality_weekly(4)')).error === 'forbidden');
  const got = JSON.parse(scalar("set carta.guard = 'ok'; select public.admin_ai_quality_weekly(4)").replace(/^SET\s+/, ''));
  check('the reader gives week, feature, version, metric, n', got.rows.length > 0 && Object.keys(got.rows[0]).sort().join() === 'feature,metric,n,version,week');

  scalar("insert into public.ai_quality_counts (day, feature, prompt_version, metric, n) values (current_date - 401, 'ask', '3', 'ok', 5)");
  scalar('update public.ai_quality_daily_total set n = 1');
  as('anon', "select public.ai_quality_step('3', array['ok'])");
  check('rows older than 400 days go', count('day < current_date - 400') === 0);

  file('091_ai_quality_counts_down.sql');
  check('the down file leaves nothing', scalar("select count(*) from pg_class where relname like 'ai_quality%'") === '0'
    && scalar("select count(*) from pg_proc where proname like '%ai_quality%'") === '0');
  file('091_ai_quality_counts.sql');
  check('and it can be put back', count('true') === 0);
} finally {
  psql('postgres', ['-q', '-c', `drop database if exists ${DB}`]);
}
console.log(`${checks - failures} of ${checks} checks passed`);
process.exit(failures ? 1 : 0);
