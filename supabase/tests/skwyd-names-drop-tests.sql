-- Rename step 2 (2026-12-13-skwyd-names-drop.sql).
-- Run after the migration; every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on

select 'no slick_ function is left: ' || case when not exists (select 1 from pg_proc where proname like 'slick\_%') then 'ok' else 'FAIL' end;
select 'no function calls a slick_ name: ' || case when not exists (
  select 1 from pg_proc where pronamespace = 'public'::regnamespace and prosrc ~ '\mslick_') then 'ok' else 'FAIL' end;
select 'no table, view or trigger is named slick: ' || case when not exists (select 1 from pg_class where relname like 'slick%')
  and not exists (select 1 from pg_trigger where tgname like '%slick%') then 'ok' else 'FAIL' end;
select 'the device key is read only from x-skwyd-device: ' || case when not exists (select 1 from pg_proc where prosrc like '%x-slick-device%')
  and (select prosrc from pg_proc where oid = 'public.skwyd_device_id()'::regprocedure) like '%x-skwyd-device%' then 'ok' else 'FAIL' end;
select 'signed out with no device key is no device: ' || case when public.skwyd_device_id() is null then 'ok' else 'FAIL' end;
