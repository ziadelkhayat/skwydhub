-- Roles in the database (2026-12-13-role-permissions.sql): run after seed.sql and the migration. Rolled back.
-- Every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on
\set QUIET on
begin;
-- sample data (as the database owner): at Eat Out, Hana has a role with Employee Management, Maya a role with Marketing,
-- Rami a role with Sales Reports only, Max a second role with Manage Settings; Ada is an admin
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000e1','hr@eatout.test'), ('00000000-0000-0000-0000-0000000000e3','mk@eatout.test'),
  ('00000000-0000-0000-0000-0000000000e4','rep@eatout.test'), ('00000000-0000-0000-0000-0000000000e5','mgr@eatout.test'), ('00000000-0000-0000-0000-0000000000e6','admin@eatout.test') on conflict do nothing;
insert into roles(id,name,company_id,permissions) values ('role_t_hr','HR','co_eatout',array['bo_staff']), ('role_t_mk','Marketing','co_eatout',array['bo_marketing']),
  ('role_t_rep','Reports','co_eatout',array['bo_reports']), ('role_t_mgr','Settings','co_eatout',array['bo_manage']) on conflict do nothing;
insert into staff(company_id,user_id,name,role) values ('co_eatout','00000000-0000-0000-0000-0000000000e1','Hana','agent'), ('co_eatout','00000000-0000-0000-0000-0000000000e3','Maya','agent'),
  ('co_eatout','00000000-0000-0000-0000-0000000000e4','Rami','agent'), ('co_eatout','00000000-0000-0000-0000-0000000000e5','Max','agent'), ('co_eatout','00000000-0000-0000-0000-0000000000e6','Ada','admin') on conflict do nothing;
insert into staff_users(id,name,company_id,user_id,role_ids,role_id) values
  ('usr_t_hr','Hana','co_eatout','00000000-0000-0000-0000-0000000000e1','["role_t_hr"]','role_t_hr'), ('usr_t_mk','Maya','co_eatout','00000000-0000-0000-0000-0000000000e3','["role_t_mk"]','role_t_mk'),
  ('usr_t_rep','Rami','co_eatout','00000000-0000-0000-0000-0000000000e4','["role_t_rep"]','role_t_rep'), ('usr_t_mgr','Max','co_eatout','00000000-0000-0000-0000-0000000000e5','["role_t_rep","role_t_mgr"]','role_t_rep'),
  ('usr_t_adm','Ada','co_eatout','00000000-0000-0000-0000-0000000000e6','[]',null), ('usr_t_cook','Cook','co_eatout',null,'[]',null);
update staff_users set role = 'owner' where user_id = '00000000-0000-0000-0000-00000000000a';
insert into staff_shifts(id,employee_id,day,start_time,end_time,published,company_id) values ('shf_t_draft','usr_t_cook','2026-12-20','09:00','17:00',false,'co_eatout');
insert into settings(id,company_id,data) values ('payroll_2026-11','co_eatout','{"status":"draft"}'), ('timeclock','co_eatout','{"log":[]}') on conflict do nothing;

-- try(who, what, sql, should it work?)
create function pg_temp.try(p_uid text, p_label text, p_sql text, p_ok boolean) returns text language plpgsql as $$
declare n int := 0; worked boolean := false; why text := '';
begin
  perform set_config('test.uid', p_uid, true);
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', p_uid)::text, true);
  begin
    set local role authenticated;
    execute p_sql; get diagnostics n = row_count; worked := n > 0;
    raise exception 'undo';            -- every try is undone, so the next one starts from the same data
  exception when others then
    if sqlerrm <> 'undo' then worked := false; why := sqlerrm; end if;
  end;
  reset role;
  return p_label || ': ' || case when worked = p_ok then 'ok' else 'FAIL (' || case when worked then 'allowed' else 'blocked' || coalesce(nullif(': ' || why, ': '), '') end || ')' end;
end $$;
do $$ begin execute format('grant usage on schema %I to authenticated', pg_my_temp_schema()::regnamespace); end $$;
\set hr   '''00000000-0000-0000-0000-0000000000e1'''
\set mk   '''00000000-0000-0000-0000-0000000000e3'''
\set rep  '''00000000-0000-0000-0000-0000000000e4'''
\set mgr  '''00000000-0000-0000-0000-0000000000e5'''
\set adm  '''00000000-0000-0000-0000-0000000000e6'''
\set own  '''00000000-0000-0000-0000-00000000000a'''

-- Employee Management
select pg_temp.try(:hr,  'HR adds a shift', $q$insert into staff_shifts(id,employee_id,day,start_time,end_time,company_id) values ('shf_t_new','usr_t_cook','2026-12-21','09:00','17:00','co_eatout')$q$, true);
select pg_temp.try(:rep, 'reports-only adds a shift', $q$insert into staff_shifts(id,employee_id,day,start_time,end_time,company_id) values ('shf_t_new2','usr_t_cook','2026-12-21','09:00','17:00','co_eatout')$q$, false);
select pg_temp.try(:hr,  'HR sees an unpublished shift', $q$select 1 from staff_shifts where id = 'shf_t_draft'$q$, true);
select pg_temp.try(:rep, 'reports-only sees an unpublished shift', $q$select 1 from staff_shifts where id = 'shf_t_draft'$q$, false);
select pg_temp.try(:hr,  'HR edits the time clock', $q$update settings set data = '{"log":[]}' where id = 'timeclock' and company_id = 'co_eatout'$q$, true);
select pg_temp.try(:hr,  'HR reads payroll', $q$select 1 from settings where id = 'payroll_2026-11'$q$, true);
select pg_temp.try(:rep, 'reports-only reads payroll', $q$select 1 from settings where id = 'payroll_2026-11'$q$, false);
select pg_temp.try(:hr,  'HR closes a payroll month', $q$update settings set data = '{"status":"closed"}' where id = 'payroll_2026-11'$q$, true);
select pg_temp.try(:hr,  'HR saves payroll settings', $q$insert into settings(id,company_id,data) values ('payroll_settings','co_eatout','{}') on conflict (id, company_id) do update set data = excluded.data$q$, true);
select pg_temp.try(:hr,  'HR edits business details', $q$update settings set data = data where id = 'company'$q$, false);
select pg_temp.try(:hr,  'HR edits an employee', $q$update staff_users set job_title = 'Chef' where id = 'usr_t_cook'$q$, true);
select pg_temp.try(:hr,  'HR adds an employee', $q$insert into staff_users(id,name,company_id) values ('usr_t_new','New','co_eatout')$q$, true);
select pg_temp.try(:hr,  'HR adds an employee with a role', $q$insert into staff_users(id,name,company_id,role_ids) values ('usr_t_new3','New','co_eatout','["role_t_mgr"]')$q$, false);
select pg_temp.try(:hr,  'HR gives herself another role', $q$update staff_users set role_ids = '["role_t_hr","role_t_mgr"]', role_id = 'role_t_mgr' where id = 'usr_t_hr'$q$, false);
select pg_temp.try(:hr,  'HR gives the cook a role', $q$update staff_users set role_id = 'role_t_hr' where id = 'usr_t_cook'$q$, false);
select pg_temp.try(:hr,  'HR changes the owner''s PIN', $q$update staff_users set pin_hash = 'x' where role = 'owner'$q$, false);
select pg_temp.try(:hr,  'HR changes an admin''s details', $q$update staff_users set name = 'x' where id = 'usr_t_adm'$q$, false);
select pg_temp.try(:hr,  'HR deletes the owner''s employee row', $q$delete from staff_users where role = 'owner'$q$, false);
select pg_temp.try(:hr,  'HR sees pay', $q$select 1 from skwyd_staff_private() where id = 'usr_t_cook'$q$, true);
select pg_temp.try(:mgr, 'Manage Settings alone sees pay', $q$select 1 from skwyd_staff_private() where id = 'usr_t_cook'$q$, false);
select pg_temp.try(:hr,  'HR edits roles', $q$update roles set permissions = array['bo_manage'] where id = 'role_t_hr'$q$, false);
select pg_temp.try(:hr,  'HR adds a store', $q$insert into branches(id,name,company_id) values ('br_t_new','New','co_eatout')$q$, false);
-- Manage Settings (as a second role)
select pg_temp.try(:mgr, 'Manage Settings adds a tax', $q$insert into taxes(id,name,rate,company_id) values ('tax_t_new','VAT',11,'co_eatout')$q$, true);
select pg_temp.try(:mgr, 'Manage Settings edits Web Ordering', $q$insert into settings(id,company_id,data) values ('online_t','co_eatout','{}')$q$, true);
select pg_temp.try(:mgr, 'Manage Settings adds a shift', $q$insert into staff_shifts(id,employee_id,day,start_time,end_time,company_id) values ('shf_t_new4','usr_t_cook','2026-12-21','09:00','17:00','co_eatout')$q$, false);
select pg_temp.try(:rep, 'reports-only adds a tax', $q$insert into taxes(id,name,rate,company_id) values ('tax_t_new2','VAT',11,'co_eatout')$q$, false);
-- Marketing
select pg_temp.try(:mk,  'Marketing saves loyalty', $q$insert into settings(id,company_id,data) values ('loyalty','co_eatout','{}') on conflict (id, company_id) do update set data = excluded.data$q$, true);
select pg_temp.try(:mk,  'Marketing edits the time clock', $q$update settings set data = '{}' where id = 'timeclock' and company_id = 'co_eatout'$q$, false);
-- owners and admins as before
select pg_temp.try(:own, 'owner edits business details', $q$update settings set data = data where id = 'company' and company_id = 'co_eatout'$q$, true);
select pg_temp.try(:own, 'owner gives the cook a role', $q$update staff_users set role_id = 'role_t_hr' where id = 'usr_t_cook'$q$, true);
select pg_temp.try(:adm, 'admin adds a shift', $q$insert into staff_shifts(id,employee_id,day,start_time,end_time,company_id) values ('shf_t_new5','usr_t_cook','2026-12-21','09:00','17:00','co_eatout')$q$, true);
select pg_temp.try(:adm, 'admin adds a store', $q$insert into branches(id,name,company_id) values ('br_t_new2','New','co_eatout')$q$, true);
rollback;
