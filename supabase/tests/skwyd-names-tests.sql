-- skwyd_ names (2026-12-13-skwyd-names.sql).
-- Run after seed.sql with the migration applied; every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on

select 'every slick_ function has a skwyd_ twin: ' || case when not exists (
  select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'slick\_%'
    and not exists (select 1 from pg_proc q where q.pronamespace = p.pronamespace
      and q.proname = 'skwyd_' || substr(p.proname, 7) and q.proargtypes = p.proargtypes)) then 'ok' else 'FAIL' end;
select 'no other function calls a slick_ name: ' || case when not exists (
  select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname not like 'slick\_%'
    and p.prosrc ~ '\mslick_') then 'ok' else 'FAIL' end;
select 'no trigger runs a slick_ function: ' || case when not exists (
  select 1 from pg_trigger t join pg_proc p on p.oid = t.tgfoid where not t.tgisinternal and p.proname like 'slick\_%') then 'ok' else 'FAIL' end;
select 'skwyd_ twins keep the same access: ' || case when not exists (
  select 1 from pg_proc p join pg_proc q on q.pronamespace = p.pronamespace and q.proname = 'skwyd_' || substr(p.proname, 7) and q.proargtypes = p.proargtypes
  cross join (values ('anon'), ('authenticated')) r(role)
  where p.pronamespace = 'public'::regnamespace and p.proname like 'slick\_%'
    and has_function_privilege(r.role, p.oid, 'execute') <> has_function_privilege(r.role, q.oid, 'execute')) then 'ok' else 'FAIL' end;
-- the monthly invoice job (only where pg_cron is installed, as on the live project)
select 'monthly invoices call the new name: ' || case when to_regclass('cron.job') is null or not exists (select 1 from pg_extension where extname = 'pg_cron') then 'ok (no pg_cron here)'
  when (select count(*) from cron.job where command like '%skwyd_sub_auto_invoice%') > 0
   and (select count(*) from cron.job where command like '%slick\_%') = 0 then 'ok' else 'FAIL' end;
select 'apps reach the new names: ' || case when has_function_privilege('authenticated', 'skwyd_my_subscription()', 'execute')
  and has_function_privilege('authenticated', 'skwyd_is_platform_admin()', 'execute') then 'ok' else 'FAIL' end;
