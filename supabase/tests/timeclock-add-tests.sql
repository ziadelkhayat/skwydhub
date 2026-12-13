-- Time clock: add a missed punch (2026-12-13-timeclock-add.sql): run after seed.sql, the roles change, save-in-one-step
-- and the migration. Rolled back. Every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on
\set QUIET on
begin;
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000a1','hr2@eatout.test'), ('00000000-0000-0000-0000-0000000000a2','rep2@eatout.test') on conflict do nothing;
insert into roles(id,name,company_id,permissions) values ('role_a_hr','HR','co_eatout',array['bo_staff']), ('role_a_rep','Reports','co_eatout',array['bo_reports']) on conflict do nothing;
insert into staff(company_id,user_id,name,role) values ('co_eatout','00000000-0000-0000-0000-0000000000a1','Hiba','agent'), ('co_eatout','00000000-0000-0000-0000-0000000000a2','Ramez','agent') on conflict do nothing;
insert into staff_users(id,name,company_id,user_id,role_ids,role_id) values ('usr_a_hr','Hiba','co_eatout','00000000-0000-0000-0000-0000000000a1','["role_a_hr"]','role_a_hr'),
  ('usr_a_rep','Ramez','co_eatout','00000000-0000-0000-0000-0000000000a2','["role_a_rep"]','role_a_rep'), ('usr_a_cook','Kamal','co_eatout',null,'[]',null) on conflict do nothing;
insert into settings(id,company_id,data) values ('timeclock','co_eatout', jsonb_build_object(
  'open', jsonb_build_object('usr_a_hr', jsonb_build_object('at', to_char((now() - interval '2 hours') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'branchId', 'br_hamra')),
  'log', jsonb_build_array(jsonb_build_object('userId','usr_a_cook','in','2026-12-10T08:00:00.000Z','out','2026-12-10T16:00:00.000Z'))))
  on conflict (company_id,id) do update set data = excluded.data;
create function pg_temp.as_user(p_uid text) returns void language plpgsql as $$ begin
  perform set_config('test.uid', p_uid, true);
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', p_uid)::text, true); end $$;
create function pg_temp.tc() returns jsonb language sql as $$ select data from settings where id = 'timeclock' and company_id = 'co_eatout' $$;
create function pg_temp.fails(q text) returns text language plpgsql as $$ begin execute q; return 'allowed'; exception when others then return 'refused (' || sqlerrm || ')'; end $$;
grant execute on function pg_temp.tc(), pg_temp.fails(text) to authenticated;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
set local role authenticated;
select skwyd_tc_edit('add', 'usr_a_cook', null, '2026-12-11T08:00:00.000Z', '2026-12-11T15:30:00.000Z', 'Hiba', 'br_hamra');
select 'added: ' || case when x->>'source' = 'manual' and x->>'deviceId' = 'portal' and x->>'branchId' = 'br_hamra' and x->>'addedBy' = 'Hiba' and x->>'name' = 'Kamal' then 'ok' else 'FAIL ' || x::text end
  from jsonb_array_elements(pg_temp.tc()->'log') x where x->>'in' = '2026-12-11T08:00:00.000Z';
select 'overlapping another punch: ' || case when r like 'refused%overlaps another punch%' then 'refused ok' else 'FAIL ' || r end
  from pg_temp.fails($q$select skwyd_tc_edit('add', 'usr_a_cook', null, '2026-12-10T15:00:00.000Z', '2026-12-10T18:00:00.000Z', 'Hiba', 'br_hamra')$q$) r;
select 'right after another punch (touching): ' || case when r = 'allowed' then 'ok' else 'FAIL ' || r end
  from pg_temp.fails($q$select skwyd_tc_edit('add', 'usr_a_cook', null, '2026-12-10T16:00:00.000Z', '2026-12-10T18:00:00.000Z', 'Hiba', 'br_hamra')$q$) r;
select 'out before in: ' || case when r like 'refused%after clock-in%' then 'refused ok' else 'FAIL ' || r end
  from pg_temp.fails($q$select skwyd_tc_edit('add', 'usr_a_cook', null, '2026-12-09T10:00:00.000Z', '2026-12-09T09:00:00.000Z', 'Hiba', 'br_hamra')$q$) r;
select 'ending in the future: ' || case when r like 'refused%future%' then 'refused ok' else 'FAIL ' || r end
  from pg_temp.fails(format($q$select skwyd_tc_edit('add', 'usr_a_cook', null, %L, %L, 'Hiba', 'br_hamra')$q$, to_char((now() - interval '1 hour') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), to_char((now() + interval '1 hour') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))) r;
select 'longer than 24 hours: ' || case when r like 'refused%24 hours%' then 'refused ok' else 'FAIL ' || r end
  from pg_temp.fails($q$select skwyd_tc_edit('add', 'usr_a_cook', null, '2026-12-01T08:00:00.000Z', '2026-12-02T09:00:00.000Z', 'Hiba', 'br_hamra')$q$) r;
select 'no store: ' || case when r like 'refused%Choose the store%' then 'refused ok' else 'FAIL ' || r end
  from pg_temp.fails($q$select skwyd_tc_edit('add', 'usr_a_cook', null, '2026-12-08T08:00:00.000Z', '2026-12-08T09:00:00.000Z', 'Hiba', null)$q$) r;
select 'another business''s store: ' || case when r like 'refused%Choose the store%' then 'refused ok' else 'FAIL ' || r end
  from pg_temp.fails($q$select skwyd_tc_edit('add', 'usr_a_cook', null, '2026-12-08T08:00:00.000Z', '2026-12-08T09:00:00.000Z', 'Hiba', (select id from branches where company_id <> 'co_eatout' limit 1))$q$) r;
select 'unknown employee: ' || case when r like 'refused%Employee not found%' then 'refused ok' else 'FAIL ' || r end
  from pg_temp.fails($q$select skwyd_tc_edit('add', 'usr_nobody', null, '2026-12-08T08:00:00.000Z', '2026-12-08T09:00:00.000Z', 'Hiba', 'br_hamra')$q$) r;
select 'overlapping their open clock-in: ' || case when r like 'refused%clocked in since%' then 'refused ok' else 'FAIL ' || r end
  from pg_temp.fails(format($q$select skwyd_tc_edit('add', 'usr_a_hr', null, %L, %L, 'Hiba', 'br_hamra')$q$, to_char((now() - interval '3 hours') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), to_char((now() - interval '1 hour') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))) r;
select 'clock-in still open: ' || case when pg_temp.tc()->'open' ? 'usr_a_hr' then 'ok' else 'FAIL' end;
reset role;
-- someone without Employee Management
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
set local role authenticated;
select 'reports-only adds a punch: ' || case when r like 'refused%Employee Management%' then 'refused ok' else 'FAIL ' || r end
  from pg_temp.fails($q$select skwyd_tc_edit('add', 'usr_a_cook', null, '2026-12-07T08:00:00.000Z', '2026-12-07T09:00:00.000Z', 'Ramez', 'br_hamra')$q$) r;
reset role;
select 'two added in all: ' || case when (select count(*) from jsonb_array_elements(pg_temp.tc()->'log') x where x->>'source' = 'manual') = 2 then 'ok' else 'FAIL' end;
set local role anon;
select 'signed out may not call it: ' || case when not has_function_privilege('anon', (select oid from pg_proc where proname = 'skwyd_tc_edit'), 'execute') then 'ok' else 'FAIL' end;
reset role;
rollback;
