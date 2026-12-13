-- Saves in one step (2026-12-13-save-in-one-step.sql): run after seed.sql, 2026-12-13-role-permissions.sql and the migration.
-- Rolled back. Every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on
\set QUIET on
begin;
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000e1','hr@eatout.test'), ('00000000-0000-0000-0000-0000000000e4','rep@eatout.test') on conflict do nothing;
insert into roles(id,name,company_id,permissions) values ('role_s_hr','HR','co_eatout',array['bo_staff']), ('role_s_rep','Reports','co_eatout',array['bo_reports']) on conflict do nothing;
insert into staff(company_id,user_id,name,role) values ('co_eatout','00000000-0000-0000-0000-0000000000e1','Hana','agent'), ('co_eatout','00000000-0000-0000-0000-0000000000e4','Rami','agent') on conflict do nothing;
insert into staff_users(id,name,company_id,user_id,role_ids,role_id) values ('usr_s_hr','Hana','co_eatout','00000000-0000-0000-0000-0000000000e1','["role_s_hr"]','role_s_hr'),
  ('usr_s_rep','Rami','co_eatout','00000000-0000-0000-0000-0000000000e4','["role_s_rep"]','role_s_rep'), ('usr_s_cook','Cook','co_eatout',null,'[]',null);
insert into settings(id,company_id,data) values ('timeclock','co_eatout', jsonb_build_object(
  'open', jsonb_build_object('usr_s_cook', jsonb_build_object('at','2026-12-13T08:00:00.000Z','branchId','br_hamra')),
  'log', jsonb_build_array(jsonb_build_object('userId','usr_s_hr','in','2026-12-12T08:00:00.000Z','out','2026-12-12T16:00:00.000Z'),
                           jsonb_build_object('userId','usr_s_cook','in','2026-12-12T09:00:00.000Z','out','2026-12-12T17:00:00.000Z'))))
  on conflict (company_id,id) do update set data = excluded.data;
insert into settings(id,company_id,data) values ('payroll_2026-11','co_eatout','{"status":"draft","lines":{"usr_s_hr":{"bonus":5}}}') on conflict (company_id,id) do update set data = excluded.data;

create function pg_temp.as_user(p_uid text) returns void language plpgsql as $$ begin
  perform set_config('test.uid', p_uid, true);
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', p_uid)::text, true); end $$;
create function pg_temp.tc() returns jsonb language sql as $$ select data from settings where id = 'timeclock' and company_id = 'co_eatout' $$;

-- as HR (Employee Management)
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1');
set local role authenticated;
select skwyd_tc_edit('clockout', 'usr_s_cook', '2026-12-13T08:00:00.000Z', null, null, 'Hana');
reset role;
select 'clock out: open cleared, punch logged with store and name: ' || case when not (pg_temp.tc()->'open' ? 'usr_s_cook')
  and exists (select 1 from jsonb_array_elements(pg_temp.tc()->'log') v where v->>'userId' = 'usr_s_cook' and v->>'in' = '2026-12-13T08:00:00.000Z' and v->>'out' is not null
              and v->>'branchId' = 'br_hamra' and v->>'name' = 'Cook' and v->>'editedBy' = 'Hana') then 'ok' else 'FAIL ' || pg_temp.tc()::text end;
set local role authenticated;
select skwyd_tc_edit('edit', 'usr_s_hr', '2026-12-12T08:00:00.000Z', '2026-12-12T07:30:00.000Z', '2026-12-12T15:00:00.000Z', 'Hana');
reset role;
select 'edit a punch: ' || case when exists (select 1 from jsonb_array_elements(pg_temp.tc()->'log') v where v->>'userId' = 'usr_s_hr' and v->>'in' = '2026-12-12T07:30:00.000Z' and v->>'out' = '2026-12-12T15:00:00.000Z')
  and jsonb_array_length(pg_temp.tc()->'log') = 3 then 'ok' else 'FAIL' end;
set local role authenticated;
select skwyd_tc_edit('delete', 'usr_s_cook', '2026-12-12T09:00:00.000Z');
reset role;
select 'delete a punch: ' || case when jsonb_array_length(pg_temp.tc()->'log') = 2 and not exists (select 1 from jsonb_array_elements(pg_temp.tc()->'log') v where v->>'in' = '2026-12-12T09:00:00.000Z') then 'ok' else 'FAIL' end;
set local role authenticated;
do $$ begin perform skwyd_tc_edit('delete', 'usr_s_cook', '2026-12-12T09:00:00.000Z'); raise notice 'a punch already gone: FAIL'; exception when others then raise notice 'a punch already gone: refused ok (%)', sqlerrm; end $$;
do $$ begin perform skwyd_tc_edit('edit', 'usr_s_hr', '2026-12-12T07:30:00.000Z', '2026-12-12T15:00:00.000Z', '2026-12-12T07:00:00.000Z'); raise notice 'out before in: FAIL'; exception when others then raise notice 'out before in: refused ok (%)', sqlerrm; end $$;
-- one payroll line, and a merge, keep everything else
select skwyd_setting_set('payroll_2026-11', array['lines', 'usr_s_cook'], '{"bonus": 20}');
select skwyd_setting_merge('payroll_2026-11', '{"note": "checked"}');
reset role;
select 'payroll line set, the other line and the status kept: ' || case when (select data from settings where id = 'payroll_2026-11' and company_id = 'co_eatout')
  = '{"status":"draft","note":"checked","lines":{"usr_s_hr":{"bonus":5},"usr_s_cook":{"bonus":20}}}'::jsonb then 'ok' else 'FAIL ' || (select data::text from settings where id = 'payroll_2026-11' and company_id = 'co_eatout') end;
set local role authenticated;
select skwyd_setting_set('payroll_2026-11', array['lines', 'usr_s_cook'], null);
reset role;
select 'payroll line removed: ' || case when (select data->'lines' from settings where id = 'payroll_2026-11' and company_id = 'co_eatout') = '{"usr_s_hr":{"bonus":5}}'::jsonb then 'ok' else 'FAIL' end;
set local role authenticated;
select skwyd_setting_set('payroll_2026-12', array['lines', 'usr_s_cook', 'bonus'], '7');
reset role;
select 'a new document and its levels are made: ' || case when (select data from settings where id = 'payroll_2026-12' and company_id = 'co_eatout') = '{"lines":{"usr_s_cook":{"bonus":7}}}'::jsonb then 'ok' else 'FAIL' end;
set local role authenticated;
do $$ begin perform skwyd_setting_merge('company', '{"name":"x"}'); raise notice 'HR changes business details: FAIL'; exception when others then raise notice 'HR changes business details: refused ok'; end $$;
do $$ begin perform skwyd_setting_set('company', array['name'], '"x"'); raise notice 'HR changes business details one key: FAIL'; exception when others then raise notice 'HR changes business details one key: refused ok'; end $$;
reset role;

-- as Reports only
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e4');
set local role authenticated;
do $$ begin perform skwyd_tc_edit('delete', 'usr_s_hr', '2026-12-12T07:30:00.000Z'); raise notice 'reports-only edits the time clock: FAIL'; exception when others then raise notice 'reports-only edits the time clock: refused ok'; end $$;
do $$ begin perform skwyd_setting_set('payroll_2026-11', array['lines', 'usr_s_rep'], '{"bonus": 999}'); raise notice 'reports-only gives a bonus: FAIL'; exception when others then raise notice 'reports-only gives a bonus: refused ok'; end $$;
reset role;
select 'nothing changed by reports-only: ' || case when jsonb_array_length(pg_temp.tc()->'log') = 2 and not ((select data->'lines' from settings where id = 'payroll_2026-11' and company_id = 'co_eatout') ? 'usr_s_rep') then 'ok' else 'FAIL' end;
-- signed out
set local role anon;
select 'signed out may not call them: ' || case when not has_function_privilege('anon', (select oid from pg_proc where proname = 'skwyd_tc_edit'), 'execute')
  and not has_function_privilege('anon', 'skwyd_setting_set(text,text[],jsonb)', 'execute') and not has_function_privilege('anon', 'skwyd_setting_merge(text,jsonb)', 'execute') then 'ok' else 'FAIL' end;
reset role;
rollback;
